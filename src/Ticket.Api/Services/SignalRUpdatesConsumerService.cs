using System.Text;
using System.Text.Json;
using BuildingBlocks.Contracts;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using Microsoft.AspNetCore.SignalR;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using Serilog.Context;
using Ticket.Api.Hubs;

namespace Ticket.Api.Services;

public sealed class SignalRUpdatesConsumerService(
    RabbitMqConnectionProvider connectionProvider,
    IHubContext<TicketHub> hubContext,
    ILogger<SignalRUpdatesConsumerService> logger) : BackgroundService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            IChannel? channel = null;
            try
            {
                var connection = await connectionProvider.ConnectWithRetryAsync(stoppingToken);
                channel = await connection.CreateChannelAsync(cancellationToken: stoppingToken);

                // Queue riêng biệt cho SignalR trong Ticket.Api: q.signalr.updates (bind booking.*)
                await RabbitMqTopology.DeclareSubscriberQueueAsync(
                    channel,
                    RabbitMqTopology.SignalRUpdatesQueue,
                    RabbitMqTopology.SignalRBindingKey,
                    stoppingToken);

                await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 10, global: false, cancellationToken: stoppingToken);

                var channelClosedTcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                channel.ChannelShutdownAsync += (_, args) =>
                {
                    logger.LogWarning("SignalR consumer channel shutdown: {ReplyText}", args.ReplyText);
                    channelClosedTcs.TrySetResult();
                    return Task.CompletedTask;
                };

                var consumer = new AsyncEventingBasicConsumer(channel);
                consumer.ReceivedAsync += async (_, ea) =>
                {
                    await HandleSignalRDeliveryAsync(channel, ea, stoppingToken);
                };

                await channel.BasicConsumeAsync(
                    queue: RabbitMqTopology.SignalRUpdatesQueue,
                    autoAck: false,
                    consumer: consumer,
                    cancellationToken: stoppingToken);

                logger.LogInformation(
                    "SignalRUpdatesConsumerService listening on dedicated queue {Queue} (binding={BindingKey})",
                    RabbitMqTopology.SignalRUpdatesQueue,
                    RabbitMqTopology.SignalRBindingKey);

                using var reg = stoppingToken.Register(() => channelClosedTcs.TrySetResult());
                await channelClosedTcs.Task;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "SignalRUpdatesConsumerService disconnected from RabbitMQ. Retrying in 3s...");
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

    private async Task HandleSignalRDeliveryAsync(IChannel channel, BasicDeliverEventArgs ea, CancellationToken ct)
    {
        DomainEventEnvelope<BookingOutcomePayload>? envelope;
        try
        {
            var rawJson = Encoding.UTF8.GetString(ea.Body.Span);
            envelope = JsonSerializer.Deserialize<DomainEventEnvelope<BookingOutcomePayload>>(rawJson, JsonOptions);

            if (envelope?.Payload is null)
            {
                throw new JsonException("Invalid domain event payload for SignalR.");
            }
        }
        catch (JsonException ex)
        {
            logger.LogError(ex, "Malformed message in {Queue}. Nacking without requeue.", RabbitMqTopology.SignalRUpdatesQueue);
            await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, cancellationToken: ct);
            return;
        }

        var correlationId = !string.IsNullOrWhiteSpace(envelope.CorrelationId)
            ? envelope.CorrelationId
            : ea.BasicProperties.CorrelationId ?? $"corr-{Guid.NewGuid():N}"[..21];

        using (LogContext.PushProperty(CorrelationConstants.LogPropertyName, correlationId))
        {
            var p = envelope.Payload;

            // 1. Broadcast cập nhật số vé toàn trang (EventTicketsUpdated)
            await hubContext.Clients.All.SendAsync(
                "EventTicketsUpdated",
                new
                {
                    eventId = p.EventId,
                    eventTitle = p.EventTitle,
                    remainingTickets = p.RemainingTickets,
                    totalTickets = p.TotalTickets,
                    eventType = envelope.EventType,
                    bookingId = p.BookingId,
                    correlationId,
                    occurredAt = envelope.OccurredAt
                },
                ct);

            // 2. Đẩy cập nhật trạng thái đơn tới đúng nhóm người dùng đặt vé (BookingStatusUpdated)
            var userGroup = TicketHub.GetUserGroupName(p.UserId);
            await hubContext.Clients.Group(userGroup).SendAsync(
                "BookingStatusUpdated",
                new
                {
                    bookingId = p.BookingId,
                    eventId = p.EventId,
                    eventTitle = p.EventTitle,
                    userId = p.UserId,
                    quantity = p.Quantity,
                    totalAmountVnd = p.TotalAmountVnd,
                    status = p.Status,
                    failureReason = p.FailureReason,
                    remainingTickets = p.RemainingTickets,
                    correlationId,
                    processedAt = p.ProcessedAt
                },
                ct);

            await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, cancellationToken: ct);

            logger.LogInformation(
                "Pushed SignalR notifications (EventTicketsUpdated & BookingStatusUpdated->{Group}) for Booking {BookingId} ({Status})",
                userGroup,
                p.BookingId,
                p.Status);
        }
    }
}
