using BuildingBlocks.Contracts;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;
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
                        ["Idempotency-Key"] = ["Mã chống trùng lặp (Idempotency-Key) không được vượt quá 150 ký tự."]
                    },
                    title: "Header không hợp lệ",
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
                    logger.LogInformation(
                        "Idempotent replay hit for Idempotency-Key {IdempotencyKey}. Returning existing Booking {BookingId}.",
                        idempotencyKey,
                        existing.Id);

                    return Results.Accepted(
                        $"/bookings/{existing.Id}",
                        ToAcceptedDto(existing, isReplay: true));
                }
            }

            // 2. Kiểm tra sự kiện tồn tại
            var targetEvent = await db.Events
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.Id == request.EventId, ct);

            if (targetEvent is null)
            {
                return Results.Problem(
                    title: "Không tìm thấy sự kiện",
                    detail: $"Sự kiện với mã '{request.EventId}' không tồn tại.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            // 3. Lưu & Commit đơn Pending vào PostgreSQL trước khi publish để Worker luôn đọc thấy dữ liệu đã commit
            var booking = new BookingEntity
            {
                Id = Guid.NewGuid(),
                EventId = targetEvent.Id,
                UserId = request.UserId.Trim(),
                Quantity = request.Quantity,
                UnitPriceVnd = targetEvent.PriceVnd,
                TotalAmountVnd = targetEvent.PriceVnd * request.Quantity,
                Status = BookingStatuses.Pending,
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
                    logger.LogInformation(
                        "Concurrent idempotent replay caught via unique index for key {IdempotencyKey}, returning Booking {BookingId}.",
                        idempotencyKey,
                        concurrentExisting.Id);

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
                // Bù trừ (compensate) xóa đơn Pending chưa đẩy được vào queue để đảm bảo nhất quán dữ liệu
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
        .WithSummary("Gửi yêu cầu đặt vé bất đồng bộ (hỗ trợ Idempotency-Key chống gửi trùng)")
        .Produces<CreateBookingAcceptedDto>(StatusCodes.Status202Accepted)
        .ProducesValidationProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        app.MapGet("/bookings/{id:guid}", async (Guid id, TicketDbContext db, CancellationToken ct) =>
        {
            var booking = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Event)
                .FirstOrDefaultAsync(b => b.Id == id, ct);

            if (booking is null)
            {
                return Results.Problem(
                    title: "Không tìm thấy đơn đặt vé",
                    detail: $"Không tìm thấy đơn đặt vé với mã '{id}'.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(BookingDetailDto.FromEntity(booking));
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu trạng thái xử lý của một đơn đặt vé")
        .Produces<BookingDetailDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);

        app.MapGet("/users/{userId}/bookings", async (string userId, TicketDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(userId))
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]>
                    {
                        ["userId"] = ["Mã người dùng không hợp lệ."]
                    });
            }

            var bookings = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Event)
                .Where(b => b.UserId == userId.Trim())
                .OrderByDescending(b => b.CreatedAt)
                .ToListAsync(ct);

            return Results.Ok(bookings.Select(BookingDetailDto.FromEntity).ToList());
        })
        .WithTags("Đặt vé (Bookings)")
        .WithSummary("Tra cứu danh sách vé của một người dùng (sắp xếp đơn mới nhất lên đầu)")
        .Produces<List<BookingDetailDto>>(StatusCodes.Status200OK);

        return app;
    }

    private static CreateBookingAcceptedDto ToAcceptedDto(BookingEntity booking, bool isReplay) => new()
    {
        BookingId = booking.Id,
        EventId = booking.EventId,
        EventTitle = booking.Event?.Title ?? string.Empty,
        UserId = booking.UserId,
        Quantity = booking.Quantity,
        TotalAmountVnd = booking.TotalAmountVnd,
        Status = booking.Status,
        FailureReason = booking.FailureReason,
        CorrelationId = booking.CorrelationId,
        IsIdempotentReplay = isReplay,
        CreatedAt = booking.CreatedAt
    };
}
