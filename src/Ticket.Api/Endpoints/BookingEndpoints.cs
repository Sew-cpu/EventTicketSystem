using BuildingBlocks.Contracts;
using BuildingBlocks.Messaging;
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

            // Nếu người dùng đã đăng nhập tài khoản thật, gắn chặt booking vào đúng tài khoản đăng nhập
            var claims = tokenService.ValidateToken(httpContext.Request.Headers.Authorization.FirstOrDefault());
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

            // 1. Kiểm tra nhanh Idempotency-Key nếu đã tồn tại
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

            // 2. Kiểm tra sự kiện tồn tại và chưa qua thời gian diễn ra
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

            // 3. Lưu & Commit đơn Pending vào PostgreSQL trước khi publish để Worker luôn đọc thấy dữ liệu đã commit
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
                CustomerEmail = string.IsNullOrWhiteSpace(request.CustomerEmail) ? null : request.CustomerEmail.Trim(),
                CustomerPhone = string.IsNullOrWhiteSpace(request.CustomerPhone) ? null : request.CustomerPhone.Trim(),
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

        app.MapGet("/bookings/{idOrCode}", async (string idOrCode, TicketDbContext db, CancellationToken ct) =>
        {
            var trimmed = idOrCode?.Trim() ?? string.Empty;
            BookingEntity? booking;

            if (Guid.TryParse(trimmed, out var guidId))
            {
                booking = await db.Bookings
                    .AsNoTracking()
                    .Include(b => b.Event)
                    .FirstOrDefaultAsync(b => b.Id == guidId, ct);
            }
            else
            {
                // Hỗ trợ tra cứu trực tiếp bằng mã đơn hiển thị (ví dụ VV-2612-9235CF) hoặc mã vé con (VV-2612-9235CF-01)
                var normalizedCode = trimmed.ToUpperInvariant();
                var parts = normalizedCode.Split('-');
                if (parts.Length == 4 && parts[0] == "VV" && int.TryParse(parts[3], out _))
                {
                    normalizedCode = $"{parts[0]}-{parts[1]}-{parts[2]}";
                }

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
                    title: "Không tìm thấy đơn đặt vé",
                    detail: $"Không tìm thấy đơn đặt vé khớp với mã '{trimmed}'.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(BookingDetailDto.FromEntity(booking));
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu trạng thái xử lý của một đơn đặt vé theo GUID hoặc Mã đơn (VV-...)")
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

            // Kiểm tra quyền truy cập dữ liệu vé cá nhân
            var targetUserRecord = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == targetUserId, ct);
            var isRealAccount = targetUserRecord is { IsDemoAccount: false } || targetUserId.StartsWith("usr-", StringComparison.OrdinalIgnoreCase);

            if (claims is not null && !string.Equals(claims.UserId, targetUserId, StringComparison.Ordinal))
            {
                return Results.Problem(
                    title: "Không có quyền truy cập",
                    detail: "Bạn chỉ có thể xem danh sách vé thuộc về tài khoản đang đăng nhập.",
                    statusCode: StatusCodes.Status403Forbidden);
            }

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

        // P1-5: Hủy vé phía người dùng (hoàn lại số vé nguyên tử & đồng bộ qua sự kiện miền / SignalR)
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
            var claims = tokenService.ValidateToken(authHeader);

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

            var isRealOwner = booking.UserId.StartsWith("usr-", StringComparison.OrdinalIgnoreCase);
            if ((claims is not null && claims.UserId != booking.UserId) || (isRealOwner && claims is null))
            {
                await transaction.RollbackAsync(ct);
                return Results.Problem(
                    title: "Không có quyền hủy vé",
                    detail: "Bạn chỉ có thể hủy đơn vé thuộc về tài khoản của mình.",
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
                    title: "Đã quá thời hạn hủy vé",
                    detail: "Theo chính sách hoàn hủy, vé chỉ được phép hủy tối thiểu 24 giờ trước thời điểm sự kiện diễn ra.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            var previousStatus = booking.Status;
            booking.Status = BookingStatuses.Cancelled;
            booking.FailureReason = "Đã hủy theo yêu cầu của người đặt vé";
            booking.UpdatedAt = DateTimeOffset.UtcNow;

            // Nếu đơn đã được xác nhận trừ vé trước đó -> hoàn lại số vé nguyên tử bằng SQL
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
        .WithSummary("Hủy đơn đặt vé (hoàn lại số vé nguyên tử nếu đã xác nhận, tuân thủ thời hạn trước 24 giờ)");

        return app;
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
