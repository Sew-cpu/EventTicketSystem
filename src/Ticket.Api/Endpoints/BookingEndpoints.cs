using BuildingBlocks.Contracts;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Ticket.Api.Hubs;
using Ticket.Api.Middleware;
using Ticket.Api.Models;
using Ticket.Api.Services;

namespace Ticket.Api.Endpoints;

public static class BookingEndpoints
{
    public static IEndpointRouteBuilder MapBookingEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/bookings", async (
            CreateBookingRequest request,
            HttpContext httpContext,
            TicketDbContext db,
            IBookingJobPublisher jobPublisher,
            AuthTokenService tokenService,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            var logger = loggerFactory.CreateLogger("Ticket.Api.Bookings");
            var validationErrors = request.Validate();
            if (validationErrors.Count > 0)
            {
                return Results.ValidationProblem(
                    validationErrors,
                    title: "Dữ liệu yêu cầu đặt vé không hợp lệ",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var authHeader = httpContext.Request.Headers.Authorization.FirstOrDefault();
            var claims = tokenService.ValidateToken(authHeader);
            if (!string.IsNullOrWhiteSpace(authHeader))
            {
                var activeUser = claims is not null
                    ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == claims.UserId, ct)
                    : null;

                if (claims is null || activeUser is null || activeUser.TokenVersion != claims.TokenVersion)
                {
                    return Results.Problem(
                        title: "Phiên đăng nhập đã hết hạn",
                        detail: "Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.",
                        statusCode: StatusCodes.Status401Unauthorized);
                }
            }

            var effectiveUserId = claims is not null ? claims.UserId : request.UserId.Trim();

            var correlationId = httpContext.GetCorrelationId();
            var rawIdempotencyKey = httpContext.Request.Headers["Idempotency-Key"].FirstOrDefault();
            var idempotencyKey = string.IsNullOrWhiteSpace(rawIdempotencyKey)
                ? null
                : rawIdempotencyKey.Trim();

            if (idempotencyKey is not null && idempotencyKey.Length > 150)
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]>
                    {
                        ["Idempotency-Key"] = ["Mã chống trùng lặp không được vượt quá 150 ký tự."]
                    },
                    title: "Thông tin định danh giao dịch không hợp lệ",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            if (idempotencyKey is not null)
            {
                var existing = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(b => b.IdempotencyKey == idempotencyKey, ct);

                if (existing is not null)
                {
                    return Results.Accepted(
                        $"/bookings/{existing.Id}",
                        ToAcceptedDto(existing, isReplay: true));
                }
            }

            var targetEvent = await db.Events
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.Id == request.EventId, ct);

            if (targetEvent is null)
            {
                return Results.Problem(
                    title: "Không tìm thấy sự kiện",
                    detail: "Sự kiện bạn chọn không tồn tại trong hệ thống.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            if (targetEvent.EventDate <= DateTimeOffset.UtcNow)
            {
                return Results.Problem(
                    title: "Sự kiện đã diễn ra",
                    detail: "Sự kiện này đã diễn ra nên hệ thống đã ngừng nhận đặt vé mới.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            string? normalizedPhone = null;
            if (!string.IsNullOrWhiteSpace(request.CustomerPhone) &&
                VietnameseTextNormalizer.TryNormalizeVietnamPhone(request.CustomerPhone, out var cleanPhone))
            {
                normalizedPhone = cleanPhone;
            }

            var bookingId = Guid.NewGuid();
            var ticketCode = $"VV-{DateTimeOffset.UtcNow:yyMM}-{bookingId.ToString("N")[..6].ToUpperInvariant()}";
            var serviceFeeVnd = BookingFeePolicy.OrderServiceFeeVnd;
            var totalAmountVnd = (targetEvent.PriceVnd * request.Quantity) + serviceFeeVnd;

            var booking = new BookingEntity
            {
                Id = bookingId,
                TicketCode = ticketCode,
                EventId = targetEvent.Id,
                UserId = effectiveUserId,
                Quantity = request.Quantity,
                UnitPriceVnd = targetEvent.PriceVnd,
                ServiceFeeVnd = serviceFeeVnd,
                TotalAmountVnd = totalAmountVnd,
                Status = BookingStatuses.Pending,
                CustomerName = string.IsNullOrWhiteSpace(request.CustomerName) ? null : request.CustomerName.Trim(),
                CustomerEmail = string.IsNullOrWhiteSpace(request.CustomerEmail) ? null : request.CustomerEmail.Trim().ToLowerInvariant(),
                CustomerPhone = normalizedPhone,
                PaymentMethod = string.IsNullOrWhiteSpace(request.PaymentMethod) ? "Chuyển khoản QR" : request.PaymentMethod.Trim(),
                IdempotencyKey = idempotencyKey,
                CorrelationId = correlationId,
                CreatedAt = DateTimeOffset.UtcNow
            };

            try
            {
                db.Bookings.Add(booking);
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException dbEx) when (
                idempotencyKey is not null &&
                dbEx.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                db.ChangeTracker.Clear();

                var concurrentExisting = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(b => b.IdempotencyKey == idempotencyKey, ct);

                if (concurrentExisting is not null)
                {
                    return Results.Accepted(
                        $"/bookings/{concurrentExisting.Id}",
                        ToAcceptedDto(concurrentExisting, isReplay: true));
                }

                throw;
            }

            try
            {
                var jobMessage = new BookingJobMessage
                {
                    MessageId = Guid.NewGuid(),
                    BookingId = booking.Id,
                    EventId = booking.EventId,
                    UserId = booking.UserId,
                    Quantity = booking.Quantity,
                    CorrelationId = correlationId,
                    CreatedAt = booking.CreatedAt
                };

                await jobPublisher.PublishBookingJobAsync(jobMessage, ct);

                booking.Event = targetEvent;
                return Results.Accepted(
                    $"/bookings/{booking.Id}",
                    ToAcceptedDto(booking, isReplay: false));
            }
            catch (MessageBrokerUnavailableException brokerEx)
            {
                try
                {
                    await db.Bookings
                        .Where(b => b.Id == booking.Id && b.Status == BookingStatuses.Pending)
                        .ExecuteDeleteAsync(CancellationToken.None);
                }
                catch (Exception cleanupEx)
                {
                    logger.LogWarning(cleanupEx, "Failed to compensate pending booking {BookingId} after broker failure.", booking.Id);
                }

                return Results.Problem(
                    title: "Dịch vụ đặt vé tạm thời gián đoạn",
                    detail: brokerEx.Message,
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Gửi yêu cầu đặt vé bất đồng bộ (hỗ trợ thông tin Checkout & chống gửi trùng)")
        .Produces<CreateBookingAcceptedDto>(StatusCodes.Status202Accepted)
        .ProducesValidationProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        // MUST-FIX 2: Tra cứu đơn vé yêu cầu Mã đơn + 1 yếu tố xác thực (Email hoặc SĐT đặt vé)
        app.MapPost("/bookings/lookup", async (
            BookingLookupRequest request,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            const string genericNotFoundMsg =
                "Không tìm thấy đơn đặt vé khớp với mã đơn và email/số điện thoại đã nhập. Vui lòng kiểm tra lại.";

            var rawCode = request.OrderCode?.Trim() ?? string.Empty;
            var rawContact = request.Contact?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(rawCode) || string.IsNullOrWhiteSpace(rawContact))
            {
                return Results.Problem(
                    title: "Thiếu thông tin tra cứu",
                    detail: "Vui lòng nhập đầy đủ mã đơn và email hoặc số điện thoại đã dùng khi đặt vé.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            BookingEntity? booking = null;
            if (Guid.TryParse(rawCode, out var guidId))
            {
                booking = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(b => b.Id == guidId, ct);
            }
            else
            {
                var normalizedCode = NormalizeOrderCode(rawCode);
                booking = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(
                        b => b.TicketCode != null && b.TicketCode.ToUpper() == normalizedCode,
                        ct);
            }

            if (booking is null)
            {
                return Results.Problem(
                    title: "Không thể tra cứu đơn vé",
                    detail: genericNotFoundMsg,
                    statusCode: StatusCodes.Status404NotFound);
            }

            // Kiểm tra yếu tố xác thực thứ hai (Email hoặc SĐT của đơn hoặc của tài khoản đã đặt đơn)
            var ownerUser = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == booking.UserId, ct);

            var contactEmail = rawContact.ToLowerInvariant();
            var isContactPhone = VietnameseTextNormalizer.TryNormalizeVietnamPhone(rawContact, out var contactPhone);

            var emailMatched =
                (!string.IsNullOrWhiteSpace(booking.CustomerEmail) &&
                 string.Equals(booking.CustomerEmail.Trim(), contactEmail, StringComparison.OrdinalIgnoreCase)) ||
                (ownerUser is not null &&
                 string.Equals(ownerUser.Email.Trim(), contactEmail, StringComparison.OrdinalIgnoreCase));

            var phoneMatched = false;
            if (isContactPhone)
            {
                if (!string.IsNullOrWhiteSpace(booking.CustomerPhone) &&
                    VietnameseTextNormalizer.TryNormalizeVietnamPhone(booking.CustomerPhone, out var bookingPhone) &&
                    bookingPhone == contactPhone)
                {
                    phoneMatched = true;
                }
                else if (ownerUser is not null &&
                         VietnameseTextNormalizer.TryNormalizeVietnamPhone(ownerUser.Phone, out var ownerPhone) &&
                         ownerPhone == contactPhone)
                {
                    phoneMatched = true;
                }
            }

            if (!emailMatched && !phoneMatched)
            {
                // Báo lỗi chung chung — không tiết lộ mã đơn có tồn tại hay không
                return Results.Problem(
                    title: "Không thể tra cứu đơn vé",
                    detail: genericNotFoundMsg,
                    statusCode: StatusCodes.Status404NotFound);
            }

            var lookupToken = tokenService.IssueLookupToken(booking.Id);
            return Results.Ok(new BookingLookupResponseDto
            {
                Booking = BookingDetailDto.FromEntity(booking),
                LookupToken = lookupToken
            });
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu đơn vé an toàn bằng Mã đơn + Email hoặc Số điện thoại đặt vé")
        .Produces<BookingLookupResponseDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);

        // Giữ nguyên hợp đồng 5 API tối thiểu cho GET /bookings/{id} (GUID); chặn tra cứu ẩn danh không xác thực bằng mã VV-...
        app.MapGet("/bookings/{idOrCode}", async (
            string idOrCode,
            HttpContext httpContext,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            var trimmed = idOrCode?.Trim() ?? string.Empty;

            if (Guid.TryParse(trimmed, out var guidId))
            {
                var booking = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(b => b.Id == guidId, ct);

                if (booking is null)
                {
                    return Results.Problem(
                        title: "Không tìm thấy đơn đặt vé",
                        detail: "Không tìm thấy thông tin đơn đặt vé theo mã yêu cầu.",
                        statusCode: StatusCodes.Status404NotFound);
                }

                return Results.Ok(BookingDetailDto.FromEntity(booking));
            }

            // Khi truy vấn bằng mã đơn công khai VV-... -> bắt buộc có Bearer của chính chủ đơn hoặc X-Lookup-Token hợp lệ
            var normalizedCode = NormalizeOrderCode(trimmed);
            var bookingByCode = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Event)
                .FirstOrDefaultAsync(
                    b => b.TicketCode != null && b.TicketCode.ToUpper() == normalizedCode,
                    ct);

            var lookupToken = httpContext.Request.Headers["X-Lookup-Token"].FirstOrDefault();
            var claims = tokenService.ValidateToken(httpContext.Request.Headers.Authorization.FirstOrDefault());

            var authorizedByOwner = false;
            if (bookingByCode is not null && claims is not null && claims.UserId == bookingByCode.UserId)
            {
                var u = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == claims.UserId, ct);
                authorizedByOwner = u is not null && u.TokenVersion == claims.TokenVersion;
            }

            var authorizedByLookup = bookingByCode is not null &&
                                     tokenService.ValidateLookupToken(lookupToken, bookingByCode.Id);

            if (bookingByCode is null || (!authorizedByOwner && !authorizedByLookup))
            {
                return Results.Problem(
                    title: "Yêu cầu xác thực thông tin tra cứu",
                    detail: "Để bảo vệ thông tin cá nhân, vui lòng tra cứu mã đơn kèm email hoặc số điện thoại đã dùng khi đặt vé.",
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            return Results.Ok(BookingDetailDto.FromEntity(bookingByCode));
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu trạng thái xử lý của một đơn đặt vé")
        .Produces<BookingDetailDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);

        app.MapGet("/users/{userId}/bookings", async (
            string userId,
            HttpContext httpContext,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(userId))
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]>
                    {
                        ["userId"] = ["Mã người dùng không hợp lệ."]
                    });
            }

            var targetUserId = userId.Trim();
            var authHeader = httpContext.Request.Headers.Authorization.FirstOrDefault();
            var claims = tokenService.ValidateToken(authHeader);

            if (!string.IsNullOrWhiteSpace(authHeader))
            {
                var tokenUser = claims is not null
                    ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == claims.UserId, ct)
                    : null;

                if (claims is null || tokenUser is null || tokenUser.TokenVersion != claims.TokenVersion)
                {
                    return Results.Problem(
                        title: "Phiên đăng nhập đã hết hiệu lực",
                        detail: "Phiên đăng nhập cũ đã bị hủy hoặc hết hạn. Vui lòng đăng nhập lại.",
                        statusCode: StatusCodes.Status401Unauthorized);
                }

                if (!string.Equals(claims.UserId, targetUserId, StringComparison.Ordinal))
                {
                    return Results.Problem(
                        title: "Không có quyền truy cập",
                        detail: "Bạn chỉ có thể xem danh sách vé thuộc về tài khoản đang đăng nhập.",
                        statusCode: StatusCodes.Status403Forbidden);
                }
            }

            var targetUserRecord = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == targetUserId, ct);
            var isRealAccount = targetUserRecord is { IsDemoAccount: false } ||
                                targetUserId.StartsWith("usr-", StringComparison.OrdinalIgnoreCase);

            if (isRealAccount && claims is null)
            {
                return Results.Problem(
                    title: "Yêu cầu đăng nhập",
                    detail: "Vui lòng đăng nhập để xem danh sách vé của tài khoản này.",
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var bookings = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Event)
                .Where(b => b.UserId == targetUserId)
                .OrderByDescending(b => b.CreatedAt)
                .ToListAsync(ct);

            return Results.Ok(bookings.Select(BookingDetailDto.FromEntity).ToList());
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu danh sách vé của một người dùng (sắp xếp đơn mới nhất lên đầu)")
        .Produces<List<BookingDetailDto>>(StatusCodes.Status200OK);

        // Hủy vé phía người dùng: kiểm tra quyền thực sự ở API (Bearer chủ đơn HOẶC X-Lookup-Token hợp lệ HOẶC đúng phiên khách/demo)
        app.MapPost("/bookings/{id:guid}/cancel", async (
            Guid id,
            HttpContext httpContext,
            TicketDbContext db,
            AuthTokenService tokenService,
            IBookingJobPublisher publisher,
            IHubContext<TicketHub> hubContext,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            var logger = loggerFactory.CreateLogger("Ticket.Api.CancelBooking");
            var correlationId = httpContext.GetCorrelationId();

            var authHeader = httpContext.Request.Headers.Authorization.FirstOrDefault();
            var lookupToken = httpContext.Request.Headers["X-Lookup-Token"].FirstOrDefault();
            var sessionUserId = httpContext.Request.Headers["X-Session-User-Id"].FirstOrDefault()?.Trim();

            var claims = tokenService.ValidateToken(authHeader);
            if (!string.IsNullOrWhiteSpace(authHeader))
            {
                var tokenUser = claims is not null
                    ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == claims.UserId, ct)
                    : null;

                if (claims is null || tokenUser is null || tokenUser.TokenVersion != claims.TokenVersion)
                {
                    return Results.Problem(
                        title: "Phiên đăng nhập đã hết hiệu lực",
                        detail: "Vui lòng đăng nhập lại để thực hiện thao tác này.",
                        statusCode: StatusCodes.Status401Unauthorized);
                }
            }

            await using var transaction = await db.Database.BeginTransactionAsync(ct);

            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Bookings\" WHERE \"Id\" = {id} FOR UPDATE;",
                ct);

            var booking = await db.Bookings
                .Include(b => b.Event)
                .FirstOrDefaultAsync(b => b.Id == id, ct);

            if (booking is null)
            {
                await transaction.RollbackAsync(ct);
                return Results.Problem(
                    title: "Không tìm thấy đơn vé",
                    detail: "Đơn đặt vé không tồn tại trong hệ thống.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            var hasValidLookupToken = tokenService.ValidateLookupToken(lookupToken, booking.Id);
            var isAuthenticatedOwner = claims is not null &&
                                       string.Equals(claims.UserId, booking.UserId, StringComparison.Ordinal);
            var isRealAccountOwnerBooking = booking.UserId.StartsWith("usr-", StringComparison.OrdinalIgnoreCase);

            var isAllowed = false;
            if (hasValidLookupToken || isAuthenticatedOwner)
            {
                isAllowed = true;
            }
            else if (!isRealAccountOwnerBooking && claims is null)
            {
                // Đơn của khách vãng lai/demo: bắt buộc gửi đúng X-Session-User-Id khớp chủ đơn
                isAllowed = !string.IsNullOrWhiteSpace(sessionUserId) &&
                            string.Equals(sessionUserId, booking.UserId, StringComparison.Ordinal);
            }

            if (!isAllowed)
            {
                await transaction.RollbackAsync(ct);
                return Results.Problem(
                    title: "Không có quyền hủy đơn vé",
                    detail: "Bạn cần đăng nhập đúng tài khoản đặt vé hoặc xác thực mã đơn kèm email/số điện thoại để hủy đơn này.",
                    statusCode: StatusCodes.Status403Forbidden);
            }

            if (booking.Status != BookingStatuses.Pending && booking.Status != BookingStatuses.Confirmed)
            {
                await transaction.RollbackAsync(ct);
                return Results.Problem(
                    title: "Không thể hủy đơn vé này",
                    detail: booking.Status == BookingStatuses.Cancelled
                        ? "Đơn đặt vé này đã được hủy trước đó."
                        : "Chỉ có thể hủy các đơn đang xử lý hoặc đã xác nhận.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            var eventDate = booking.Event?.EventDate ?? DateTimeOffset.UtcNow;
            if (eventDate <= DateTimeOffset.UtcNow.AddHours(24))
            {
                await transaction.RollbackAsync(ct);
                return Results.Problem(
                    title: "Đã quá thời hạn hủy trực tuyến",
                    detail: "Đơn này không hủy trực tuyến được vì sự kiện diễn ra trong vòng 24 giờ tới. Liên hệ hỗ trợ 1900 6868 nếu cần thay đổi.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            var previousStatus = booking.Status;
            booking.Status = BookingStatuses.Cancelled;
            booking.FailureReason = "Đã hủy theo yêu cầu của người đặt vé";
            booking.UpdatedAt = DateTimeOffset.UtcNow;

            if (previousStatus == BookingStatuses.Confirmed)
            {
                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE "Events"
                    SET "RemainingTickets" = LEAST("TotalTickets", "RemainingTickets" + {booking.Quantity})
                    WHERE "Id" = {booking.EventId};
                    """, ct);
            }

            await db.SaveChangesAsync(ct);

            var updatedEvent = await db.Events
                .AsNoTracking()
                .FirstAsync(e => e.Id == booking.EventId, ct);

            await transaction.CommitAsync(ct);

            var outcome = new BookingOutcomePayload
            {
                BookingId = booking.Id,
                TicketCode = booking.TicketCode,
                EventId = updatedEvent.Id,
                EventTitle = updatedEvent.Title,
                UserId = booking.UserId,
                Quantity = booking.Quantity,
                TotalAmountVnd = booking.TotalAmountVnd,
                Status = BookingStatuses.Cancelled,
                FailureReason = booking.FailureReason,
                RemainingTickets = updatedEvent.RemainingTickets,
                TotalTickets = updatedEvent.TotalTickets,
                ProcessedAt = booking.UpdatedAt.Value
            };

            try
            {
                await publisher.PublishDomainEventAsync(
                    RabbitMqTopology.RoutingKeyBookingCancelled,
                    outcome,
                    correlationId,
                    ct);
            }
            catch (Exception pubEx)
            {
                logger.LogWarning(pubEx, "Broker unavailable during cancel event publish; pushing SignalR fallback directly.");
                await hubContext.Clients.All.SendAsync("EventTicketsUpdated", new
                {
                    eventId = outcome.EventId,
                    eventTitle = outcome.EventTitle,
                    remainingTickets = outcome.RemainingTickets,
                    totalTickets = outcome.TotalTickets,
                    eventType = RabbitMqTopology.RoutingKeyBookingCancelled,
                    bookingId = outcome.BookingId,
                    correlationId,
                    occurredAt = DateTimeOffset.UtcNow
                }, ct);
            }

            booking.Event = updatedEvent;
            return Results.Ok(BookingDetailDto.FromEntity(booking));
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Hủy đơn đặt vé (có kiểm tra quyền thực sự ở API, hoàn vé nguyên tử trước 24 giờ)");

        return app;
    }

    private static string NormalizeOrderCode(string raw)
    {
        var normalizedCode = raw.Trim().ToUpperInvariant();
        var parts = normalizedCode.Split('-');
        if (parts.Length == 4 && parts[0] == "VV" && int.TryParse(parts[3], out _))
        {
            return $"{parts[0]}-{parts[1]}-{parts[2]}";
        }
        return normalizedCode;
    }

    private static CreateBookingAcceptedDto ToAcceptedDto(BookingEntity booking, bool isReplay) => new()
    {
        BookingId = booking.Id,
        TicketCode = string.IsNullOrWhiteSpace(booking.TicketCode)
            ? $"VV-{booking.Id.ToString("N")[..8].ToUpperInvariant()}"
            : booking.TicketCode!,
        EventId = booking.EventId,
        EventTitle = booking.Event?.Title ?? string.Empty,
        UserId = booking.UserId,
        Quantity = booking.Quantity,
        ServiceFeeVnd = booking.ServiceFeeVnd,
        TotalAmountVnd = booking.TotalAmountVnd,
        Status = booking.Status,
        FailureReason = booking.FailureReason,
        PaymentMethod = booking.PaymentMethod,
        CorrelationId = booking.CorrelationId,
        IsIdempotentReplay = isReplay,
        CreatedAt = booking.CreatedAt
    };
}
