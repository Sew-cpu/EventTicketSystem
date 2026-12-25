using System.Text.RegularExpressions;
using BuildingBlocks.Contracts;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;

namespace Ticket.Api.Models;

public static class BookingFeePolicy
{
    public const decimal OrderServiceFeeVnd = 15_000m;
}

public sealed record EventDto
{
    public required Guid Id { get; init; }
    public required string Title { get; init; }
    public required string Category { get; init; }
    public required string Description { get; init; }
    public required string City { get; init; }
    public required string Venue { get; init; }
    public required string AddressDetail { get; init; }
    public required string Organizer { get; init; }
    public required string ScheduleSummary { get; init; }
    public required string ImageUrl { get; init; }
    public required DateTimeOffset EventDate { get; init; }
    public DateTimeOffset? EndDate { get; init; }
    public required decimal PriceVnd { get; init; }
    public required int TotalTickets { get; init; }
    public required int RemainingTickets { get; init; }
    public required string AccentTheme { get; init; }
    public required bool IsAlmostSoldOut { get; init; }
    public required bool IsSoldOut { get; init; }
    public required bool IsPastEvent { get; init; }

    public static EventDto FromEntity(EventEntity entity)
    {
        var now = DateTimeOffset.UtcNow;
        return new EventDto
        {
            Id = entity.Id,
            Title = entity.Title,
            Category = entity.Category,
            Description = entity.Description,
            City = string.IsNullOrWhiteSpace(entity.City) ? "Hà Nội" : entity.City,
            Venue = entity.Venue,
            AddressDetail = string.IsNullOrWhiteSpace(entity.AddressDetail) ? entity.Venue : entity.AddressDetail,
            Organizer = string.IsNullOrWhiteSpace(entity.Organizer) ? "VéViệt Live" : entity.Organizer,
            ScheduleSummary = entity.ScheduleSummary,
            ImageUrl = entity.ImageUrl,
            EventDate = entity.EventDate,
            EndDate = entity.EndDate,
            PriceVnd = entity.PriceVnd,
            TotalTickets = entity.TotalTickets,
            RemainingTickets = Math.Max(0, entity.RemainingTickets),
            AccentTheme = entity.AccentTheme,
            IsAlmostSoldOut = entity.RemainingTickets > 0 && entity.RemainingTickets <= 5,
            IsSoldOut = entity.RemainingTickets <= 0,
            IsPastEvent = entity.EventDate <= now
        };
    }
}

public sealed record PagedResponse<T>
{
    public required IReadOnlyList<T> Items { get; init; }
    public required int Page { get; init; }
    public required int PageSize { get; init; }
    public required int TotalItems { get; init; }
    public required int TotalPages { get; init; }
}

public static partial class InputValidators
{
    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.CultureInvariant)]
    public static partial Regex EmailRegex();

    public static bool IsStrongPassword(string? password)
    {
        if (string.IsNullOrWhiteSpace(password) || password.Length < 8)
            return false;

        var hasLetter = password.Any(char.IsLetter);
        var hasDigit = password.Any(char.IsDigit);
        return hasLetter && hasDigit;
    }
}

public sealed record CreateBookingRequest
{
    public Guid EventId { get; init; }
    public string UserId { get; init; } = string.Empty;
    public int Quantity { get; init; }
    public string? CustomerName { get; init; }
    public string? CustomerEmail { get; init; }
    public string? CustomerPhone { get; init; }
    public string? PaymentMethod { get; init; }

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();

        if (EventId == Guid.Empty)
            errors["eventId"] = ["Mã sự kiện không hợp lệ."];

        if (string.IsNullOrWhiteSpace(UserId))
            errors["userId"] = ["Thông tin tài khoản đặt vé không được để trống."];
        else if (UserId.Trim().Length > 100)
            errors["userId"] = ["Mã người dùng không được vượt quá 100 ký tự."];

        if (Quantity <= 0)
            errors["quantity"] = ["Số lượng vé đặt phải lớn hơn 0."];
        else if (Quantity > 500)
            errors["quantity"] = ["Số lượng vé trong một yêu cầu không được vượt quá 500."];

        if (!string.IsNullOrWhiteSpace(CustomerEmail) &&
            !InputValidators.EmailRegex().IsMatch(CustomerEmail.Trim()))
        {
            errors["customerEmail"] = ["Địa chỉ email không đúng định dạng."];
        }

        if (!string.IsNullOrWhiteSpace(CustomerPhone) &&
            !VietnameseTextNormalizer.TryNormalizeVietnamPhone(CustomerPhone, out _))
        {
            errors["customerPhone"] = ["Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ định dạng +84 hoặc 09xx xxx xxx)."];
        }

        return errors;
    }
}

public sealed record CreateBookingAcceptedDto
{
    public required Guid BookingId { get; init; }
    public required string TicketCode { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal ServiceFeeVnd { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public string? PaymentMethod { get; init; }
    public required string CorrelationId { get; init; }
    public required bool IsIdempotentReplay { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
}

public sealed record BookingDetailDto
{
    public required Guid BookingId { get; init; }
    public required string TicketCode { get; init; }
    public required Guid EventId { get; init; }
    public required string EventTitle { get; init; }
    public required string Category { get; init; }
    public required string City { get; init; }
    public required string Venue { get; init; }
    public required string AddressDetail { get; init; }
    public required DateTimeOffset EventDate { get; init; }
    public DateTimeOffset? EndDate { get; init; }
    public required string AccentTheme { get; init; }
    public required string ImageUrl { get; init; }
    public required string UserId { get; init; }
    public required int Quantity { get; init; }
    public required decimal UnitPriceVnd { get; init; }
    public required decimal ServiceFeeVnd { get; init; }
    public required decimal TotalAmountVnd { get; init; }
    public required string Status { get; init; }
    public string? FailureReason { get; init; }
    public string? CustomerName { get; init; }
    public string? CustomerEmail { get; init; }
    public string? CustomerPhone { get; init; }
    public string? PaymentMethod { get; init; }
    public required bool CanCancel { get; init; }
    public string? CancelDisabledReason { get; init; }
    public required string CorrelationId { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? UpdatedAt { get; init; }

    public static BookingDetailDto FromEntity(BookingEntity entity)
    {
        var now = DateTimeOffset.UtcNow;
        var evDate = entity.Event?.EventDate ?? entity.CreatedAt;
        var canCancel = (entity.Status == BookingStatuses.Pending || entity.Status == BookingStatuses.Confirmed)
                        && evDate > now.AddHours(24);

        string? cancelReason = null;
        if (!canCancel)
        {
            if (entity.Status == BookingStatuses.Cancelled)
                cancelReason = "Đơn này đã được hủy trước đó.";
            else if (entity.Status == BookingStatuses.Rejected)
                cancelReason = "Đơn bị từ chối nên không áp dụng thao tác hủy.";
            else if (evDate <= now)
                cancelReason = "Sự kiện đã diễn ra nên đơn này không thể hủy trực tuyến.";
            else
                cancelReason = "Đơn này không hủy trực tuyến được vì sự kiện diễn ra trong vòng 24 giờ tới. Liên hệ hỗ trợ 1900 6868 nếu cần thay đổi.";
        }

        var fallbackCode = $"VV-{entity.Id.ToString("N")[..8].ToUpperInvariant()}";

        return new BookingDetailDto
        {
            BookingId = entity.Id,
            TicketCode = string.IsNullOrWhiteSpace(entity.TicketCode) ? fallbackCode : entity.TicketCode!,
            EventId = entity.EventId,
            EventTitle = entity.Event?.Title ?? string.Empty,
            Category = entity.Event?.Category ?? string.Empty,
            City = string.IsNullOrWhiteSpace(entity.Event?.City) ? "Hà Nội" : entity.Event!.City,
            Venue = entity.Event?.Venue ?? string.Empty,
            AddressDetail = string.IsNullOrWhiteSpace(entity.Event?.AddressDetail)
                ? (entity.Event?.Venue ?? string.Empty)
                : entity.Event!.AddressDetail,
            EventDate = evDate,
            EndDate = entity.Event?.EndDate,
            AccentTheme = entity.Event?.AccentTheme ?? "amber-acoustic",
            ImageUrl = entity.Event?.ImageUrl ?? string.Empty,
            UserId = entity.UserId,
            Quantity = entity.Quantity,
            UnitPriceVnd = entity.UnitPriceVnd,
            ServiceFeeVnd = entity.ServiceFeeVnd,
            TotalAmountVnd = entity.TotalAmountVnd,
            Status = entity.Status,
            FailureReason = entity.FailureReason,
            CustomerName = entity.CustomerName,
            CustomerEmail = entity.CustomerEmail,
            CustomerPhone = entity.CustomerPhone,
            PaymentMethod = entity.PaymentMethod,
            CanCancel = canCancel,
            CancelDisabledReason = cancelReason,
            CorrelationId = entity.CorrelationId,
            CreatedAt = entity.CreatedAt,
            UpdatedAt = entity.UpdatedAt
        };
    }
}

public sealed record BookingLookupRequest
{
    public string OrderCode { get; init; } = string.Empty;
    public string Contact { get; init; } = string.Empty;
}

public sealed record BookingLookupResponseDto
{
    public required BookingDetailDto Booking { get; init; }
    public required string LookupToken { get; init; }
}

public sealed record UserProfileDto
{
    public required string Id { get; init; }
    public required string FullName { get; init; }
    public required string Email { get; init; }
    public required string Phone { get; init; }
    public required bool IsDemoAccount { get; init; }

    public static UserProfileDto FromEntity(UserEntity entity) => new()
    {
        Id = entity.Id,
        FullName = entity.FullName,
        Email = entity.Email,
        Phone = entity.Phone,
        IsDemoAccount = entity.IsDemoAccount
    };
}

public sealed record AuthResponseDto
{
    public required string AccessToken { get; init; }
    public required UserProfileDto User { get; init; }
}

public sealed record RegisterUserRequest
{
    public string FullName { get; init; } = string.Empty;
    public string Email { get; init; } = string.Empty;
    public string Phone { get; init; } = string.Empty;
    public string Password { get; init; } = string.Empty;

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(FullName) || FullName.Trim().Length < 2)
            errors["fullName"] = ["Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự)."];

        if (string.IsNullOrWhiteSpace(Email) || !InputValidators.EmailRegex().IsMatch(Email.Trim()))
            errors["email"] = ["Vui lòng nhập địa chỉ email hợp lệ."];

        if (string.IsNullOrWhiteSpace(Phone) || !VietnameseTextNormalizer.TryNormalizeVietnamPhone(Phone, out _))
            errors["phone"] = ["Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ định dạng +84 hoặc 09xx xxx xxx)."];

        if (!InputValidators.IsStrongPassword(Password))
            errors["password"] = ["Mật khẩu phải có tối thiểu 8 ký tự, bao gồm cả chữ cái và chữ số."];

        return errors;
    }
}

public sealed record LoginUserRequest
{
    public string Email { get; init; } = string.Empty;
    public string Password { get; init; } = string.Empty;
}

public sealed record RequestPasswordOtpRequest
{
    public string Email { get; init; } = string.Empty;
    public string Phone { get; init; } = string.Empty;

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(Email) || !InputValidators.EmailRegex().IsMatch(Email.Trim()))
            errors["email"] = ["Vui lòng nhập địa chỉ email hợp lệ."];

        if (string.IsNullOrWhiteSpace(Phone) || !VietnameseTextNormalizer.TryNormalizeVietnamPhone(Phone, out _))
            errors["phone"] = ["Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ định dạng +84 hoặc 09xx xxx xxx)."];

        return errors;
    }
}

public sealed record ResetPasswordRequest
{
    public string Email { get; init; } = string.Empty;
    public string Phone { get; init; } = string.Empty;
    public string OtpCode { get; init; } = string.Empty;
    public string NewPassword { get; init; } = string.Empty;

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(Email) || !InputValidators.EmailRegex().IsMatch(Email.Trim()))
            errors["email"] = ["Vui lòng nhập địa chỉ email đã đăng ký."];

        if (string.IsNullOrWhiteSpace(Phone) || !VietnameseTextNormalizer.TryNormalizeVietnamPhone(Phone, out _))
            errors["phone"] = ["Số điện thoại xác nhận không hợp lệ."];

        if (string.IsNullOrWhiteSpace(OtpCode) || OtpCode.Trim().Length != 6 || !OtpCode.Trim().All(char.IsDigit))
            errors["otpCode"] = ["Vui lòng nhập đúng mã xác thực OTP gồm 6 chữ số."];

        if (!InputValidators.IsStrongPassword(NewPassword))
            errors["newPassword"] = ["Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ cái và chữ số."];

        return errors;
    }
}

public sealed record AuditLogDto
{
    public required Guid Id { get; init; }
    public required Guid MessageEventId { get; init; }
    public required string EventType { get; init; }
    public required Guid BookingId { get; init; }
    public required string TicketCode { get; init; }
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
        TicketCode = string.IsNullOrWhiteSpace(entity.TicketCode)
            ? $"VV-{entity.OccurredAt:yyMM}-{entity.BookingId.ToString("N")[..6].ToUpperInvariant()}"
            : entity.TicketCode!,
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
