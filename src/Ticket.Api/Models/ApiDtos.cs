using BuildingBlocks.Persistence;

namespace Ticket.Api.Models;

public sealed record EventDto
{
    public required Guid Id { get; init; }
    public required string Title { get; init; }
    public required string Category { get; init; }
    public required string Description { get; init; }
    public required string Venue { get; init; }
    public required DateTimeOffset EventDate { get; init; }
    public required decimal PriceVnd { get; init; }
    public required int TotalTickets { get; init; }
    public required int RemainingTickets { get; init; }
    public required string AccentTheme { get; init; }
    public required bool IsAlmostSoldOut { get; init; }
    public required bool IsSoldOut { get; init; }

    public static EventDto FromEntity(EventEntity entity) => new()
    {
        Id = entity.Id,
        Title = entity.Title,
        Category = entity.Category,
        Description = entity.Description,
        Venue = entity.Venue,
        EventDate = entity.EventDate,
        PriceVnd = entity.PriceVnd,
        TotalTickets = entity.TotalTickets,
        RemainingTickets = entity.RemainingTickets,
        AccentTheme = entity.AccentTheme,
        IsAlmostSoldOut = entity.RemainingTickets > 0 && entity.RemainingTickets <= 5,
        IsSoldOut = entity.RemainingTickets <= 0
    };
}

public sealed record PagedResponse<T>
{
    public required IReadOnlyList<T> Items { get; init; }
    public required int Page { get; init; }
    public required int PageSize { get; init; }
    public required int TotalItems { get; init; }
    public required int TotalPages { get; init; }
}

public sealed record CreateBookingRequest
{
    public Guid EventId { get; init; }
    public string UserId { get; init; } = string.Empty;
    public int Quantity { get; init; }

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();

        if (EventId == Guid.Empty)
        {
            errors["eventId"] = ["Mã sự kiện không hợp lệ."];
        }

        if (string.IsNullOrWhiteSpace(UserId))
        {
            errors["userId"] = ["Mã người dùng không được để trống."];
        }
        else if (UserId.Trim().Length > 100)
        {
            errors["userId"] = ["Mã người dùng không được vượt quá 100 ký tự."];
        }

        if (Quantity <= 0)
        {
            errors["quantity"] = ["Số lượng vé đặt phải lớn hơn 0."];
        }
        else if (Quantity > 500)
        {
            errors["quantity"] = ["Số lượng vé trong một yêu cầu không được vượt quá 500."];
        }

        return errors;
    }
}

public sealed record CreateBookingAcceptedDto
{
    public required Guid BookingId { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public required string CorrelationId { get; init; }
    public required bool IsIdempotentReplay { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
}

public sealed record BookingDetailDto
{
    public required Guid BookingId { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string Category { get; init; }
    public required string Venue { get; init; }
    public required DateTimeOffset EventDate { get; init; }
    public required string AccentTheme { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal UnitPriceVnd { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public required string CorrelationId { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? UpdatedAt { get; init; }

    public static BookingDetailDto FromEntity(BookingEntity entity) => new()
    {
        BookingId = entity.Id,
        EventId = entity.EventId,
        EventTitle = entity.Event?.Title ?? string.Empty,
        Category = entity.Event?.Category ?? string.Empty,
        Venue = entity.Event?.Venue ?? string.Empty,
        EventDate = entity.Event?.EventDate ?? entity.CreatedAt,
        AccentTheme = entity.Event?.AccentTheme ?? "amber-acoustic",
        UserId = entity.UserId,
        Quantity = entity.Quantity,
        UnitPriceVnd = entity.UnitPriceVnd,
        TotalAmountVnd = entity.TotalAmountVnd,
        Status = entity.Status,
        FailureReason = entity.FailureReason,
        CorrelationId = entity.CorrelationId,
        CreatedAt = entity.CreatedAt,
        UpdatedAt = entity.UpdatedAt
    };
}

public sealed record AuditLogDto
{
    public required Guid Id { get; init; }
    public required Guid MessageEventId { get; init; }
    public required string EventType { get; init; }
    public required Guid BookingId { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public required string CorrelationId { get; init; }
    public required DateTimeOffset OccurredAt { get; init; }
    public required DateTimeOffset LoggedAt { get; init; }

    public static AuditLogDto FromEntity(AuditLogEntity entity) => new()
    {
        Id = entity.Id,
        MessageEventId = entity.MessageEventId,
        EventType = entity.EventType,
        BookingId = entity.BookingId,
        EventId = entity.EventId,
        EventTitle = entity.EventTitle,
        UserId = entity.UserId,
        Quantity = entity.Quantity,
        TotalAmountVnd = entity.TotalAmountVnd,
        Status = entity.Status,
        FailureReason = entity.FailureReason,
        CorrelationId = entity.CorrelationId,
        OccurredAt = entity.OccurredAt,
        LoggedAt = entity.LoggedAt
    };
}
