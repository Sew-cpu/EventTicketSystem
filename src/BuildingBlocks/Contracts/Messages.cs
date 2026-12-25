namespace BuildingBlocks.Contracts;

public static class BookingStatuses
{
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string Rejected = "Rejected";
    public const string Cancelled = "Cancelled";
}

public sealed record BookingJobMessage
{
    public required Guid MessageId { get; init; }
    public required Guid BookingId { get; init; }
    public required Guid EventId { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required string CorrelationId { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record DomainEventEnvelope<TPayload>
{
    public Guid EventId { get; init; } = Guid.NewGuid();
    public string SchemaVersion { get; init; } = "1.0";
    public required string EventType { get; init; }
    public required string CorrelationId { get; init; }
    public DateTimeOffset OccurredAt { get; init; } = DateTimeOffset.UtcNow;
    public required TPayload Payload { get; init; }
}

public sealed record BookingOutcomePayload
{
    public required Guid BookingId { get; init; }
    public string? TicketCode { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public required int RemainingTickets { get; init; }
    public required int TotalTickets { get; init; }
    public DateTimeOffset ProcessedAt { get; init; } = DateTimeOffset.UtcNow;
}
