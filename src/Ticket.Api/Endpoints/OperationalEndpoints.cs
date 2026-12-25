using BuildingBlocks.Messaging;
using BuildingBlocks.Persistence;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Ticket.Api.Hubs;
using Ticket.Api.Middleware;
using Ticket.Api.Models;
using Ticket.Api.Services;

namespace Ticket.Api.Endpoints;

public static class OperationalEndpoints
{
    public static IEndpointRouteBuilder MapOperationalEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/audit-logs", async (
            TicketDbContext db,
            int limit = 50,
            CancellationToken ct = default) =>
        {
            limit = Math.Clamp(limit, 1, 200);
            var logs = await db.AuditLogs
                .AsNoTracking()
                .OrderByDescending(a => a.LoggedAt)
                .Take(limit)
                .ToListAsync(ct);

            return Results.Ok(logs.Select(AuditLogDto.FromEntity).ToList());
        })
        .WithTags("Giám sát & Vận hành (Operations)")
        .WithSummary("Lấy danh sách nhật ký kiểm toán do Audit.Worker thu thập độc lập")
        .Produces<List<AuditLogDto>>(StatusCodes.Status200OK);

        app.MapPost("/debug/poison-booking", async (
            HttpContext httpContext,
            IBookingJobPublisher jobPublisher,
            CancellationToken ct) =>
        {
            var correlationId = httpContext.GetCorrelationId();
            try
            {
                var messageId = await jobPublisher.PublishPoisonMessageAsync(correlationId, ct);
                return Results.Accepted(value: new
                {
                    messageId,
                    correlationId,
                    targetQueue = RabbitMqTopology.BookingJobsQueue,
                    deadLetterQueue = RabbitMqTopology.BookingDlqQueue,
                    message = "Đã gửi thông điệp sai định dạng vào hàng đợi xử lý. Dịch vụ xử lý sẽ từ chối và chuyển thẳng sang hàng đợi dự phòng (q.booking.dlq)."
                });
            }
            catch (MessageBrokerUnavailableException brokerEx)
            {
                return Results.Problem(
                    title: "Hàng đợi xử lý tạm ngừng hoạt động",
                    detail: brokerEx.Message,
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        })
        .WithTags("Giám sát & Vận hành (Operations)")
        .WithSummary("Đẩy 1 thông điệp JSON lỗi vào Work Queue để diễn tập Dead-Letter Queue (DLQ)");

        app.MapPost("/debug/reset-demo", async (
            TicketDbContext db,
            IHubContext<TicketHub> hubContext,
            CancellationToken ct) =>
        {
            var defaults = SeedData.CreateDefaultEvents().ToDictionary(e => e.Id);
            var existingEvents = await db.Events.ToListAsync(ct);

            foreach (var ev in existingEvents)
            {
                if (defaults.TryGetValue(ev.Id, out var template))
                {
                    ev.RemainingTickets = template.RemainingTickets;
                    ev.TotalTickets = template.TotalTickets;
                    ev.EventDate = template.EventDate;
                    ev.EndDate = template.EndDate;
                }
            }

            foreach (var template in defaults.Values)
            {
                if (existingEvents.All(e => e.Id != template.Id))
                {
                    db.Events.Add(template);
                    existingEvents.Add(template);
                }
            }

            await db.SaveChangesAsync(ct);

            foreach (var ev in existingEvents)
            {
                await hubContext.Clients.All.SendAsync(
                    "EventTicketsUpdated",
                    new
                    {
                        eventId = ev.Id,
                        eventTitle = ev.Title,
                        remainingTickets = ev.RemainingTickets,
                        totalTickets = ev.TotalTickets,
                        occurredAt = DateTimeOffset.UtcNow
                    },
                    ct);
            }

            return Results.Ok(new
            {
                message = "Đã khôi phục số lượng vé mẫu ban đầu (sự kiện Đêm Nhạc Acoustic trở về còn 3 vé).",
                acousticEventId = SeedData.AcousticEventId,
                acousticRemainingTickets = 3
            });
        })
        .WithTags("Giám sát & Vận hành (Operations)")
        .WithSummary("Khôi phục số vé mẫu ban đầu để diễn tập lại kịch bản tranh chấp vé");

        app.MapGet("/health/live", () => Results.Ok(new
        {
            status = "Healthy",
            service = "Ticket.Api",
            checkedAt = DateTimeOffset.UtcNow
        }))
        .WithTags("Sức khỏe hệ thống (Health)")
        .WithSummary("Kiểm tra tiến trình Ticket.Api còn sống (Liveness)");

        app.MapGet("/health/ready", async (
            TicketDbContext db,
            RabbitMqConnectionProvider rabbitProvider,
            CancellationToken ct) =>
        {
            var dbHealthy = false;
            string? dbError = null;

            try
            {
                using var dbCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                dbCts.CancelAfter(TimeSpan.FromSeconds(3));
                dbHealthy = await db.Database.CanConnectAsync(dbCts.Token);
            }
            catch (Exception ex)
            {
                dbError = ex.Message;
            }

            var brokerHealthy = false;
            string? brokerError = null;

            try
            {
                using var mqCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                mqCts.CancelAfter(TimeSpan.FromSeconds(3));
                var conn = await rabbitProvider.GetConnectionAsync(mqCts.Token);
                await using var ch = await conn.CreateChannelAsync(cancellationToken: mqCts.Token);
                brokerHealthy = conn.IsOpen && ch.IsOpen;
            }
            catch (Exception ex)
            {
                brokerError = ex.Message;
            }

            var isReady = dbHealthy && brokerHealthy;
            var payload = new
            {
                status = isReady ? "Healthy" : "Unhealthy",
                checkedAt = DateTimeOffset.UtcNow,
                components = new
                {
                    apiServer = new { status = "Healthy", label = "Máy chủ Đặt vé" },
                    database = new
                    {
                        status = dbHealthy ? "Healthy" : "Unhealthy",
                        label = "Cơ sở dữ liệu",
                        error = dbHealthy ? null : "Không thể kết nối cơ sở dữ liệu"
                    },
                    messageBroker = new
                    {
                        status = brokerHealthy ? "Healthy" : "Unhealthy",
                        label = "Hàng đợi xử lý",
                        error = brokerHealthy ? null : "Không thể kết nối hàng đợi tin nhắn"
                    }
                },
                diagnostics = isReady ? null : new { dbError, brokerError }
            };

            return isReady
                ? Results.Ok(payload)
                : Results.Json(payload, statusCode: StatusCodes.Status503ServiceUnavailable);
        })
        .WithTags("Sức khỏe hệ thống (Health)")
        .WithSummary("Kiểm tra kết nối thực tế tới PostgreSQL và RabbitMQ (Readiness)");

        return app;
    }
}
