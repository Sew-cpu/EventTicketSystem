using System.Text;
using System.Text.Json;
using BuildingBlocks.Contracts;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using Serilog.Context;

namespace Audit.Worker.Services;

public sealed class AuditEventsConsumerService(
    IServiceScopeFactory scopeFactory,
    RabbitMqConnectionProvider connectionProvider,
    ILogger<AuditEventsConsumerService> logger) : BackgroundService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using (var initScope = scopeFactory.CreateScope())
        {
            var db = initScope.ServiceProvider.GetRequiredService<TicketDbContext>();
            await SeedData.InitializeAndSeedAsync(db, logger, stoppingToken);
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            IChannel? channel = null;
            try
            {
                var connection = await connectionProvider.ConnectWithRetryAsync(stoppingToken);
                channel = await connection.CreateChannelAsync(cancellationToken: stoppingToken);

                // Queue riêng biệt cho Audit.Worker: q.audit.logs (bind booking.#)
                await RabbitMqTopology.DeclareSubscriberQueueAsync(
                    channel,
                    RabbitMqTopology.AuditLogsQueue,
                    RabbitMqTopology.AuditBindingKey,
                    stoppingToken);

                await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 10, global: false, cancellationToken: stoppingToken);

                var channelClosedTcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                channel.ChannelShutdownAsync += (_, args) =>
                {
                    logger.LogWarning("Audit.Worker channel shutdown: {ReplyText}", args.ReplyText);
                    channelClosedTcs.TrySetResult();
                    return Task.CompletedTask;
                };

                var consumer = new AsyncEventingBasicConsumer(channel);
                consumer.ReceivedAsync += async (_, ea) =>
                {
                    await HandleAuditDeliveryAsync(channel, ea, stoppingToken);
                };

                await channel.BasicConsumeAsync(
                    queue: RabbitMqTopology.AuditLogsQueue,
                    autoAck: false,
                    consumer: consumer,
                    cancellationToken: stoppingToken);

                logger.LogInformation(
                    "Audit.Worker subscribed to {Exchange} via dedicated queue {Queue} (binding={BindingKey})",
                    RabbitMqTopology.BookingEventsExchange,
                    RabbitMqTopology.AuditLogsQueue,
                    RabbitMqTopology.AuditBindingKey);

                using var reg = stoppingToken.Register(() => channelClosedTcs.TrySetResult());
                await channelClosedTcs.Task;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Audit.Worker loop failed. Retrying in 3s...");
                await Task.Delay(TimeSpan.FromSeconds(3), stoppingToken);
            }
            finally
            {
                if (channel is not null)
                {
                    try { await channel.DisposeAsync(); } catch { /* ignore */ }
                }
            }
        }
    }

    private async Task HandleAuditDeliveryAsync(IChannel channel, BasicDeliverEventArgs ea, CancellationToken ct)
    {
        var headerCorr = RabbitMqTopology.ReadHeaderString(ea.BasicProperties.Headers, CorrelationConstants.HeaderName);
        var fallbackCorr = ea.BasicProperties.CorrelationId ?? headerCorr ?? $"corr-{Guid.NewGuid():N}"[..21];

        string rawJson;
        DomainEventEnvelope<BookingOutcomePayload>? envelope;
        try
        {
            rawJson = Encoding.UTF8.GetString(ea.Body.Span);
            envelope = JsonSerializer.Deserialize<DomainEventEnvelope<BookingOutcomePayload>>(rawJson, JsonOptions);

            if (envelope?.Payload is null || envelope.EventId == Guid.Empty)
            {
                throw new JsonException("DomainEventEnvelope thiếu thông tin bắt buộc.");
            }
        }
        catch (JsonException jsonEx)
        {
            logger.LogError(jsonEx, "Malformed domain event in {Queue}. Rejecting without requeue.", RabbitMqTopology.AuditLogsQueue);
            await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, cancellationToken: ct);
            return;
        }

        var correlationId = !string.IsNullOrWhiteSpace(envelope.CorrelationId)
            ? envelope.CorrelationId
            : fallbackCorr;

        using (LogContext.PushProperty(CorrelationConstants.LogPropertyName, correlationId))
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<TicketDbContext>();

                var exists = await db.AuditLogs
                    .AsNoTracking()
                    .AnyAsync(a => a.MessageEventId == envelope.EventId, ct);

                if (!exists)
                {
                    var p = envelope.Payload;
                    db.AuditLogs.Add(new AuditLogEntity
                    {
                        Id = Guid.NewGuid(),
                        MessageEventId = envelope.EventId,
                        EventType = envelope.EventType,
                        BookingId = p.BookingId,
                        TicketCode = p.TicketCode,
                        EventId = p.EventId,
                        EventTitle = p.EventTitle,
                        UserId = p.UserId,
                        Quantity = p.Quantity,
                        TotalAmountVnd = p.TotalAmountVnd,
                        Status = p.Status,
                        FailureReason = p.FailureReason,
                        CorrelationId = correlationId,
                        RawPayload = rawJson,
                        OccurredAt = envelope.OccurredAt,
                        LoggedAt = DateTimeOffset.UtcNow
                    });

                    try
                    {
                        await db.SaveChangesAsync(ct);
                    }
                    catch (DbUpdateException dbEx) when (
                        dbEx.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
                    {
                        logger.LogInformation("Duplicate audit event {EventId} ignored via unique constraint.", envelope.EventId);
                    }
                }

                await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, cancellationToken: ct);
                logger.LogInformation(
                    "Recorded audit log for {EventType} (BookingId={BookingId}, User={UserId})",
                    envelope.EventType,
                    envelope.Payload.BookingId,
                    envelope.Payload.UserId);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                logger.LogError(ex, "Transient DB error in Audit.Worker for EventId={EventId}. Requeuing after short delay.", envelope.EventId);
                await Task.Delay(1000, ct);
                await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: true, cancellationToken: ct);
            }
        }
    }
}
