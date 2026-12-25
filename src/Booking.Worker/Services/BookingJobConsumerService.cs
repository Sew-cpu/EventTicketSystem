using System.Text;
using System.Text.Json;
using BuildingBlocks.Contracts;
using BuildingBlocks.Grpc.Payment;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Grpc.Core;
using Microsoft.EntityFrameworkCore;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using Serilog.Context;

namespace Booking.Worker.Services;

public sealed class TransientProcessingException(string message, Exception? inner = null)
    : Exception(message, inner);

public sealed class UnrecoverableMessageException(string message, Exception? inner = null)
    : Exception(message, inner);

public sealed class BookingJobConsumerService(
    IServiceScopeFactory scopeFactory,
    RabbitMqConnectionProvider connectionProvider,
    PaymentValidator.PaymentValidatorClient paymentClient,
    ILogger<BookingJobConsumerService> logger) : BackgroundService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private const int MaxRetryAttempts = 3;
    private readonly SemaphoreSlim _channelPublishLock = new(1, 1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Đảm bảo schema DB đã sẵn sàng khi khởi động đồng loạt cùng các container khác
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
                var channelOpts = new CreateChannelOptions(
                    publisherConfirmationsEnabled: true,
                    publisherConfirmationTrackingEnabled: true);

                channel = await connection.CreateChannelAsync(channelOpts, stoppingToken);

                await RabbitMqTopology.DeclareWorkQueueAndDlxAsync(channel, stoppingToken);
                await RabbitMqTopology.DeclareEventsExchangeAsync(channel, stoppingToken);
                await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 5, global: false, cancellationToken: stoppingToken);

                var channelClosedTcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                channel.ChannelShutdownAsync += (_, args) =>
                {
                    logger.LogWarning("Booking.Worker channel shutdown: {ReplyText}", args.ReplyText);
                    channelClosedTcs.TrySetResult();
                    return Task.CompletedTask;
                };

                var consumer = new AsyncEventingBasicConsumer(channel);
                consumer.ReceivedAsync += async (_, ea) =>
                {
                    await HandleDeliveryAsync(channel, ea, stoppingToken);
                };

                var consumerTag = await channel.BasicConsumeAsync(
                    queue: RabbitMqTopology.BookingJobsQueue,
                    autoAck: false,
                    consumer: consumer,
                    cancellationToken: stoppingToken);

                logger.LogInformation(
                    "Booking.Worker consuming from {Queue} (prefetch=5, autoAck=false, consumerTag={ConsumerTag})",
                    RabbitMqTopology.BookingJobsQueue,
                    consumerTag);

                using var reg = stoppingToken.Register(() => channelClosedTcs.TrySetResult());
                await channelClosedTcs.Task;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Booking.Worker consumer loop encountered an error. Reconnecting in 3s...");
                await Task.Delay(TimeSpan.FromSeconds(3), stoppingToken);
            }
            finally
            {
                if (channel is not null)
                {
                    try { await channel.DisposeAsync(); } catch { /* ignore on shutdown */ }
                }
            }
        }
    }

    private async Task HandleDeliveryAsync(IChannel channel, BasicDeliverEventArgs ea, CancellationToken ct)
    {
        var headerCorr = RabbitMqTopology.ReadHeaderString(ea.BasicProperties.Headers, CorrelationConstants.HeaderName);
        var correlationId = !string.IsNullOrWhiteSpace(ea.BasicProperties.CorrelationId)
            ? ea.BasicProperties.CorrelationId!
            : headerCorr ?? $"corr-{Guid.NewGuid():N}"[..21];

        using (LogContext.PushProperty(CorrelationConstants.LogPropertyName, correlationId))
        {
            BookingJobMessage? job;
            try
            {
                var rawJson = Encoding.UTF8.GetString(ea.Body.Span);
                job = JsonSerializer.Deserialize<BookingJobMessage>(rawJson, JsonOptions);

                if (job is null || job.BookingId == Guid.Empty || job.EventId == Guid.Empty || job.Quantity <= 0)
                {
                    throw new UnrecoverableMessageException("BookingJobMessage thiếu trường bắt buộc hoặc không hợp lệ.");
                }
            }
            catch (Exception ex) when (ex is JsonException or UnrecoverableMessageException)
            {
                logger.LogError(
                    ex,
                    "Poison message detected (MessageId={MessageId}). Sending directly to DLQ ({Dlq}) via BasicNack(requeue: false).",
                    ea.BasicProperties.MessageId ?? "unknown",
                    RabbitMqTopology.BookingDlqQueue);

                await SafeNackToDlqAsync(channel, ea.DeliveryTag, ct);
                return;
            }

            var messageId = Guid.TryParse(ea.BasicProperties.MessageId, out var propMsgId) && propMsgId != Guid.Empty
                ? propMsgId
                : (job.MessageId != Guid.Empty ? job.MessageId : Guid.NewGuid());

            try
            {
                var outcome = await ProcessBookingJobAsync(job, messageId, correlationId, ct);

                if (outcome is not null)
                {
                    await PublishDomainEventAsync(channel, outcome, correlationId, ct);
                }

                // CHỈ gọi BasicAckAsync SAU KHI DB transaction đã commit xong và phát sự kiện miền hoàn tất
                await _channelPublishLock.WaitAsync(ct);
                try
                {
                    await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, cancellationToken: ct);
                }
                finally
                {
                    _channelPublishLock.Release();
                }

                logger.LogInformation(
                    "Successfully acknowledged MessageId={MessageId} for BookingId={BookingId}.",
                    messageId,
                    job.BookingId);
            }
            catch (UnrecoverableMessageException unrecEx)
            {
                logger.LogError(
                    unrecEx,
                    "Unrecoverable error for BookingId={BookingId}. Routing to DLQ ({Dlq}).",
                    job.BookingId,
                    RabbitMqTopology.BookingDlqQueue);

                await SafeNackToDlqAsync(channel, ea.DeliveryTag, ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                var retryCount = RabbitMqTopology.ReadRetryCount(ea.BasicProperties.Headers);
                if (retryCount < MaxRetryAttempts)
                {
                    var nextRetry = retryCount + 1;
                    var backoffMs = (int)(500 * Math.Pow(2, retryCount)) + Random.Shared.Next(120, 380);

                    logger.LogWarning(
                        ex,
                        "Transient failure processing BookingId={BookingId}. Retry {Attempt}/{Max} after {DelayMs}ms (exponential backoff + jitter).",
                        job.BookingId,
                        nextRetry,
                        MaxRetryAttempts,
                        backoffMs);

                    await Task.Delay(backoffMs, ct);
                    await RepublishForRetryAndAckAsync(channel, ea, correlationId, messageId, nextRetry, ct);
                }
                else
                {
                    logger.LogError(
                        ex,
                        "Exhausted {Max} retries for BookingId={BookingId}. Sending message to DLQ ({Dlq}).",
                        MaxRetryAttempts,
                        job.BookingId,
                        RabbitMqTopology.BookingDlqQueue);

                    await SafeNackToDlqAsync(channel, ea.DeliveryTag, ct);
                }
            }
        }
    }

    private async Task<BookingOutcomePayload?> ProcessBookingJobAsync(
        BookingJobMessage job,
        Guid messageId,
        string correlationId,
        CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TicketDbContext>();

        // 1. Kiểm tra nhanh Idempotency trước khi gọi gRPC để tiết kiệm lời gọi mạng khi nhận message trùng
        var alreadyProcessed = await db.ProcessedMessages
            .AsNoTracking()
            .AnyAsync(p => p.MessageId == messageId, ct);

        if (alreadyProcessed)
        {
            logger.LogInformation(
                "Idempotency hit: MessageId={MessageId} for BookingId={BookingId} was already processed. Skipping.",
                messageId,
                job.BookingId);
            return null;
        }

        var bookingSnapshot = await db.Bookings
            .AsNoTracking()
            .Include(b => b.Event)
            .FirstOrDefaultAsync(b => b.Id == job.BookingId, ct);

        if (bookingSnapshot is null)
        {
            throw new TransientProcessingException($"Chưa đọc thấy BookingId={job.BookingId} trong cơ sở dữ liệu.");
        }

        if (bookingSnapshot.Status != BookingStatuses.Pending)
        {
            logger.LogInformation(
                "Idempotency hit: BookingId={BookingId} already in final state '{Status}'. Skipping duplicate delivery.",
                job.BookingId,
                bookingSnapshot.Status);
            return null;
        }

        // 2. Gọi gRPC nội bộ Payment.Grpc (Deadline = 3 giây, truyền x-correlation-id qua Metadata)
        var paymentApproved = false;
        string? paymentRejectionReason = null;

        var metadata = new Metadata
        {
            { CorrelationConstants.GrpcMetadataKey, correlationId }
        };

        try
        {
            var reply = await paymentClient.ValidatePaymentAsync(
                new ValidatePaymentRequest
                {
                    BookingId = job.BookingId.ToString(),
                    EventId = job.EventId.ToString(),
                    UserId = job.UserId,
                    Quantity = job.Quantity,
                    TotalAmountVnd = (long)bookingSnapshot.TotalAmountVnd
                },
                headers: metadata,
                deadline: DateTime.UtcNow.AddSeconds(3),
                cancellationToken: ct);

            paymentApproved = reply.Approved;
            if (!paymentApproved)
            {
                paymentRejectionReason = string.IsNullOrWhiteSpace(reply.Message)
                    ? "Thanh toán không được chấp thuận"
                    : reply.Message;
            }
        }
        catch (RpcException rpcEx) when (rpcEx.StatusCode == StatusCode.InvalidArgument)
        {
            // Lỗi nghiệp vụ thanh toán (ví dụ quantity >= 99) -> từ chối đơn ngay với đúng thông điệp tiếng Việt
            paymentApproved = false;
            paymentRejectionReason = string.IsNullOrWhiteSpace(rpcEx.Status.Detail)
                ? "Vượt quá hạn mức số lượng vé thanh toán cho phép"
                : rpcEx.Status.Detail;

            logger.LogWarning(
                "Payment.Grpc returned InvalidArgument for BookingId={BookingId}: {Reason}",
                job.BookingId,
                paymentRejectionReason);
        }
        catch (RpcException rpcEx) when (rpcEx.StatusCode is StatusCode.DeadlineExceeded or StatusCode.Unavailable)
        {
            throw new TransientProcessingException(
                $"Payment.Grpc tạm thời không phản hồi ({rpcEx.StatusCode}): {rpcEx.Status.Detail}",
                rpcEx);
        }

        // 3. Mở DB Transaction: Kiểm tra Idempotency + Khóa dòng Booking + Trừ vé nguyên tử bằng SQL
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        if (await db.ProcessedMessages.AnyAsync(p => p.MessageId == messageId, ct))
        {
            await transaction.RollbackAsync(ct);
            return null;
        }

        // Khóa dòng Booking trong transaction để chống 2 worker xử lý trùng cùng 1 đơn tại cùng thời điểm
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Bookings\" WHERE \"Id\" = {job.BookingId} FOR UPDATE;",
            ct);

        var booking = await db.Bookings.FirstOrDefaultAsync(b => b.Id == job.BookingId, ct);
        if (booking is null)
        {
            await transaction.RollbackAsync(ct);
            throw new UnrecoverableMessageException($"Booking {job.BookingId} không tồn tại.");
        }

        if (booking.Status != BookingStatuses.Pending)
        {
            db.ProcessedMessages.Add(new ProcessedMessageEntity
            {
                MessageId = messageId,
                BookingId = booking.Id,
                ConsumerName = "Booking.Worker",
                ProcessedAt = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return null;
        }

        if (!paymentApproved)
        {
            booking.Status = BookingStatuses.Rejected;
            booking.FailureReason = paymentRejectionReason;
            booking.UpdatedAt = DateTimeOffset.UtcNow;
        }
        else
        {
            // LUẬT CỨNG: Trừ vé nguyên tử bằng câu lệnh SQL trực tiếp, tuyệt đối không đọc ra C# rồi trừ
            var affectedRows = await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE "Events"
                SET "RemainingTickets" = "RemainingTickets" - {job.Quantity}
                WHERE "Id" = {job.EventId} AND "RemainingTickets" >= {job.Quantity};
                """, ct);

            if (affectedRows == 1)
            {
                booking.Status = BookingStatuses.Confirmed;
                booking.FailureReason = null;
                booking.UpdatedAt = DateTimeOffset.UtcNow;
            }
            else
            {
                var currentRemaining = await db.Events
                    .AsNoTracking()
                    .Where(e => e.Id == job.EventId)
                    .Select(e => e.RemainingTickets)
                    .FirstOrDefaultAsync(ct);

                booking.Status = BookingStatuses.Rejected;
                booking.FailureReason = currentRemaining <= 0
                    ? "Sự kiện đã hết vé"
                    : $"Số lượng đặt ({job.Quantity} vé) vượt quá số vé còn lại ({currentRemaining} vé)";
                booking.UpdatedAt = DateTimeOffset.UtcNow;
            }
        }

        db.ProcessedMessages.Add(new ProcessedMessageEntity
        {
            MessageId = messageId,
            BookingId = booking.Id,
            ConsumerName = "Booking.Worker",
            ProcessedAt = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(ct);

        var updatedEvent = await db.Events
            .AsNoTracking()
            .FirstAsync(e => e.Id == job.EventId, ct);

        await transaction.CommitAsync(ct);

        logger.LogInformation(
            "Booking {BookingId} committed as {Status}. Event '{EventTitle}' remaining tickets: {Remaining}/{Total}.",
            booking.Id,
            booking.Status,
            updatedEvent.Title,
            updatedEvent.RemainingTickets,
            updatedEvent.TotalTickets);

        return new BookingOutcomePayload
        {
            BookingId = booking.Id,
            TicketCode = booking.TicketCode,
            EventId = updatedEvent.Id,
            EventTitle = updatedEvent.Title,
            UserId = booking.UserId,
            Quantity = booking.Quantity,
            TotalAmountVnd = booking.TotalAmountVnd,
            Status = booking.Status,
            FailureReason = booking.FailureReason,
            RemainingTickets = updatedEvent.RemainingTickets,
            TotalTickets = updatedEvent.TotalTickets,
            ProcessedAt = booking.UpdatedAt ?? DateTimeOffset.UtcNow
        };
    }

    private async Task PublishDomainEventAsync(
        IChannel channel,
        BookingOutcomePayload payload,
        string correlationId,
        CancellationToken ct)
    {
        var routingKey = payload.Status == BookingStatuses.Confirmed
            ? RabbitMqTopology.RoutingKeyBookingConfirmed
            : RabbitMqTopology.RoutingKeyBookingRejected;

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

        await _channelPublishLock.WaitAsync(ct);
        try
        {
            await channel.BasicPublishAsync(
                exchange: RabbitMqTopology.BookingEventsExchange,
                routingKey: routingKey,
                mandatory: false,
                basicProperties: props,
                body: bodyBytes,
                cancellationToken: ct);
        }
        finally
        {
            _channelPublishLock.Release();
        }

        logger.LogInformation(
            "Published domain event {EventType} (EventId={DomainEventId}) to {Exchange} for Booking {BookingId}.",
            routingKey,
            envelope.EventId,
            RabbitMqTopology.BookingEventsExchange,
            payload.BookingId);
    }

    private async Task RepublishForRetryAndAckAsync(
        IChannel channel,
        BasicDeliverEventArgs ea,
        string correlationId,
        Guid messageId,
        int nextRetryCount,
        CancellationToken ct)
    {
        var props = new BasicProperties
        {
            Persistent = true,
            DeliveryMode = DeliveryModes.Persistent,
            MessageId = messageId.ToString(),
            CorrelationId = correlationId,
            ContentType = "application/json",
            Timestamp = new AmqpTimestamp(DateTimeOffset.UtcNow.ToUnixTimeSeconds()),
            Headers = new Dictionary<string, object?>
            {
                [CorrelationConstants.HeaderName] = correlationId,
                [RabbitMqTopology.RetryCountHeader] = nextRetryCount
            }
        };

        await _channelPublishLock.WaitAsync(ct);
        try
        {
            await channel.BasicPublishAsync(
                exchange: string.Empty,
                routingKey: RabbitMqTopology.BookingJobsQueue,
                mandatory: true,
                basicProperties: props,
                body: ea.Body,
                cancellationToken: ct);

            await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, cancellationToken: ct);
        }
        finally
        {
            _channelPublishLock.Release();
        }
    }

    private async Task SafeNackToDlqAsync(IChannel channel, ulong deliveryTag, CancellationToken ct)
    {
        await _channelPublishLock.WaitAsync(ct);
        try
        {
            await channel.BasicNackAsync(deliveryTag, multiple: false, requeue: false, cancellationToken: ct);
        }
        finally
        {
            _channelPublishLock.Release();
        }
    }
}
