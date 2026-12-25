using System.Text;
using System.Text.Json;
using BuildingBlocks.Contracts;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using RabbitMQ.Client;

namespace Ticket.Api.Services;

public sealed class MessageBrokerUnavailableException(string message, Exception? inner = null)
    : Exception(message, inner);

public interface IBookingJobPublisher
{
    Task PublishBookingJobAsync(BookingJobMessage job, CancellationToken cancellationToken = default);
    Task PublishDomainEventAsync(string routingKey, BookingOutcomePayload payload, string correlationId, CancellationToken cancellationToken = default);
    Task<Guid> PublishPoisonMessageAsync(string correlationId, CancellationToken cancellationToken = default);
}

public sealed class BookingJobPublisher(
    RabbitMqConnectionProvider connectionProvider,
    ILogger<BookingJobPublisher> logger) : IBookingJobPublisher
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task PublishBookingJobAsync(BookingJobMessage job, CancellationToken cancellationToken = default)
    {
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(4));

        try
        {
            var connection = await connectionProvider.GetConnectionAsync(timeoutCts.Token);
            var channelOptions = new CreateChannelOptions(
                publisherConfirmationsEnabled: true,
                publisherConfirmationTrackingEnabled: true);

            await using var channel = await connection.CreateChannelAsync(channelOptions, timeoutCts.Token);
            await RabbitMqTopology.DeclareWorkQueueAndDlxAsync(channel, timeoutCts.Token);

            var payloadBytes = JsonSerializer.SerializeToUtf8Bytes(job, JsonOptions);
            var properties = new BasicProperties
            {
                Persistent = true,
                DeliveryMode = DeliveryModes.Persistent,
                MessageId = job.MessageId.ToString(),
                CorrelationId = job.CorrelationId,
                ContentType = "application/json",
                Timestamp = new AmqpTimestamp(DateTimeOffset.UtcNow.ToUnixTimeSeconds()),
                Headers = new Dictionary<string, object?>
                {
                    [CorrelationConstants.HeaderName] = job.CorrelationId
                }
            };

            await channel.BasicPublishAsync(
                exchange: string.Empty,
                routingKey: RabbitMqTopology.BookingJobsQueue,
                mandatory: true,
                basicProperties: properties,
                body: payloadBytes,
                cancellationToken: timeoutCts.Token);

            logger.LogInformation(
                "Published booking job {MessageId} for Booking {BookingId} to {Queue}",
                job.MessageId,
                job.BookingId,
                RabbitMqTopology.BookingJobsQueue);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            logger.LogError(ex, "Failed to publish booking job for Booking {BookingId} within fail-fast timeout.", job.BookingId);
            throw new MessageBrokerUnavailableException(
                "Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút",
                ex);
        }
    }

    public async Task PublishDomainEventAsync(
        string routingKey,
        BookingOutcomePayload payload,
        string correlationId,
        CancellationToken cancellationToken = default)
    {
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(4));

        var connection = await connectionProvider.GetConnectionAsync(timeoutCts.Token);
        await using var channel = await connection.CreateChannelAsync(cancellationToken: timeoutCts.Token);
        await RabbitMqTopology.DeclareEventsExchangeAsync(channel, timeoutCts.Token);

        var envelope = new DomainEventEnvelope<BookingOutcomePayload>
        {
            EventId = Guid.NewGuid(),
            SchemaVersion = "1.0",
            EventType = routingKey,
            CorrelationId = correlationId,
            OccurredAt = DateTimeOffset.UtcNow,
            Payload = payload
        };

        var bodyBytes = JsonSerializer.SerializeToUtf8Bytes(envelope, JsonOptions);
        var props = new BasicProperties
        {
            Persistent = true,
            DeliveryMode = DeliveryModes.Persistent,
            MessageId = envelope.EventId.ToString(),
            CorrelationId = correlationId,
            ContentType = "application/json",
            Timestamp = new AmqpTimestamp(envelope.OccurredAt.ToUnixTimeSeconds()),
            Headers = new Dictionary<string, object?>
            {
                [CorrelationConstants.HeaderName] = correlationId
            }
        };

        await channel.BasicPublishAsync(
            exchange: RabbitMqTopology.BookingEventsExchange,
            routingKey: routingKey,
            mandatory: false,
            basicProperties: props,
            body: bodyBytes,
            cancellationToken: timeoutCts.Token);
    }

    public async Task<Guid> PublishPoisonMessageAsync(string correlationId, CancellationToken cancellationToken = default)
    {
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(4));

        try
        {
            var messageId = Guid.NewGuid();
            var connection = await connectionProvider.GetConnectionAsync(timeoutCts.Token);
            var channelOptions = new CreateChannelOptions(
                publisherConfirmationsEnabled: true,
                publisherConfirmationTrackingEnabled: true);

            await using var channel = await connection.CreateChannelAsync(channelOptions, timeoutCts.Token);
            await RabbitMqTopology.DeclareWorkQueueAndDlxAsync(channel, timeoutCts.Token);

            var malformedJson = $$"""{"broken_json": true, "messageId": "{{messageId}}", "bookingId": INVALID_JSON_PAYLOAD""";
            var payloadBytes = Encoding.UTF8.GetBytes(malformedJson);

            var properties = new BasicProperties
            {
                Persistent = true,
                DeliveryMode = DeliveryModes.Persistent,
                MessageId = messageId.ToString(),
                CorrelationId = correlationId,
                ContentType = "application/json",
                Timestamp = new AmqpTimestamp(DateTimeOffset.UtcNow.ToUnixTimeSeconds()),
                Headers = new Dictionary<string, object?>
                {
                    [CorrelationConstants.HeaderName] = correlationId
                }
            };

            await channel.BasicPublishAsync(
                exchange: string.Empty,
                routingKey: RabbitMqTopology.BookingJobsQueue,
                mandatory: true,
                basicProperties: properties,
                body: payloadBytes,
                cancellationToken: timeoutCts.Token);

            logger.LogWarning(
                "Published simulated poison message {MessageId} to {Queue} for DLQ verification.",
                messageId,
                RabbitMqTopology.BookingJobsQueue);

            return messageId;
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            logger.LogError(ex, "Failed to publish poison message.");
            throw new MessageBrokerUnavailableException(
                "Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút",
                ex);
        }
    }
}
