using BuildingBlocks.Contracts;

namespace BuildingBlocks.Persistence;

public sealed class EventEntity
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string City { get; set; } = "Hà Nội";
    public string Venue { get; set; } = string.Empty;
    public string AddressDetail { get; set; } = string.Empty;
    public string Organizer { get; set; } = string.Empty;
    public string ScheduleSummary { get; set; } = string.Empty;
    public string ImageUrl { get; set; } = string.Empty;
    public DateTimeOffset EventDate { get; set; }
    public DateTimeOffset? EndDate { get; set; }
    public decimal PriceVnd { get; set; }
    public int TotalTickets { get; set; }
    public int RemainingTickets { get; set; }
    public string AccentTheme { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public List<BookingEntity> Bookings { get; set; } = [];
}

public sealed class BookingEntity
{
    public Guid Id { get; set; }
    public Guid EventId { get; set; }
    public EventEntity? Event { get; set; }
    public string UserId { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPriceVnd { get; set; }
    public decimal ServiceFeeVnd { get; set; }
    public decimal TotalAmountVnd { get; set; }
    public string Status { get; set; } = BookingStatuses.Pending;
    public string? FailureReason { get; set; }
    public string? CustomerName { get; set; }
    public string? CustomerEmail { get; set; }
    public string? CustomerPhone { get; set; }
    public string? PaymentMethod { get; set; }
    public string? TicketCode { get; set; }
    public string? IdempotencyKey { get; set; }
    public string CorrelationId { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? UpdatedAt { get; set; }
}

public sealed class UserEntity
{
    public string Id { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public int TokenVersion { get; set; }
    public bool IsDemoAccount { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ProcessedMessageEntity
{
    public Guid MessageId { get; set; }
    public Guid BookingId { get; set; }
    public string ConsumerName { get; set; } = string.Empty;
    public DateTimeOffset ProcessedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class AuditLogEntity
{
    public Guid Id { get; set; }
    public Guid MessageEventId { get; set; }
    public string EventType { get; set; } = string.Empty;
    public Guid BookingId { get; set; }
    public string? TicketCode { get; set; }
    public Guid EventId { get; set; }
    public string EventTitle { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal TotalAmountVnd { get; set; }
    public string Status { get; set; } = string.Empty;
    public string? FailureReason { get; set; }
    public string CorrelationId { get; set; } = string.Empty;
    public string RawPayload { get; set; } = string.Empty;
    public DateTimeOffset OccurredAt { get; set; }
    public DateTimeOffset LoggedAt { get; set; } = DateTimeOffset.UtcNow;
}
