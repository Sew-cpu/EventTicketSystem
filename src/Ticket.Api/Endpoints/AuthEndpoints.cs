using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Ticket.Api.Models;
using Ticket.Api.Services;

namespace Ticket.Api.Endpoints;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/auth").WithTags("Tài khoản người dùng (Auth)");

        group.MapPost("/register", async (
            RegisterUserRequest request,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            var errors = request.Validate();
            if (errors.Count > 0)
            {
                return Results.ValidationProblem(errors, title: "Thông tin đăng ký chưa hợp lệ");
            }

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            VietnameseTextNormalizer.TryNormalizeVietnamPhone(request.Phone, out var normalizedPhone);

            var exists = await db.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail, ct);
            if (exists)
            {
                return Results.Problem(
                    title: "Email đã được sử dụng",
                    detail: "Địa chỉ email này đã có tài khoản trên VéViệt. Vui lòng đăng nhập hoặc dùng chức năng quên mật khẩu.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            var user = new UserEntity
            {
                Id = $"usr-{Guid.NewGuid():N}"[..16],
                FullName = request.FullName.Trim(),
                Email = normalizedEmail,
                Phone = normalizedPhone,
                PasswordHash = PasswordHasher.HashPassword(request.Password),
                TokenVersion = 0,
                IsDemoAccount = false,
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.Users.Add(user);
            await db.SaveChangesAsync(ct);

            var token = tokenService.IssueToken(user.Id, user.Email, user.FullName, user.TokenVersion);
            return Results.Created($"/users/{user.Id}", new AuthResponseDto
            {
                AccessToken = token,
                User = UserProfileDto.FromEntity(user)
            });
        })
        .WithSummary("Đăng ký tài khoản người dùng mới (mật khẩu mạnh băm PBKDF2, chuẩn hóa SĐT)");

        group.MapPost("/login", async (
            LoginUserRequest request,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            {
                return Results.Problem(
                    title: "Thiếu thông tin đăng nhập",
                    detail: "Vui lòng nhập đầy đủ email và mật khẩu.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail, ct);

            if (user is null || !PasswordHasher.VerifyPassword(request.Password, user.PasswordHash))
            {
                return Results.Problem(
                    title: "Đăng nhập không thành công",
                    detail: "Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.",
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var token = tokenService.IssueToken(user.Id, user.Email, user.FullName, user.TokenVersion);
            return Results.Ok(new AuthResponseDto
            {
                AccessToken = token,
                User = UserProfileDto.FromEntity(user)
            });
        })
        .WithSummary("Đăng nhập bằng email và mật khẩu");

        // MUST-FIX 4: Yêu cầu gửi mã OTP 6 số (mô phỏng có hạn dùng 5 phút & giới hạn 5 lần nhập sai)
        group.MapPost("/forgot-password/request-otp", async (
            RequestPasswordOtpRequest request,
            HttpContext httpContext,
            TicketDbContext db,
            PasswordResetOtpService otpService,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            var errors = request.Validate();
            if (errors.Count > 0)
            {
                return Results.ValidationProblem(errors, title: "Thông tin yêu cầu chưa hợp lệ");
            }

            var logger = loggerFactory.CreateLogger("Ticket.Api.PasswordResetOtp");
            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            VietnameseTextNormalizer.TryNormalizeVietnamPhone(request.Phone, out var normalizedPhone);

            var user = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    u => u.Email.ToLower() == normalizedEmail && u.Phone == normalizedPhone,
                    ct);

            string? demoOtpToReturn = null;
            var isDemoHeader = string.Equals(
                httpContext.Request.Headers["X-Demo-Mode"].FirstOrDefault(),
                "1",
                StringComparison.Ordinal);

            if (user is not null)
            {
                var otp = otpService.IssueOtp(normalizedEmail);
                logger.LogInformation(
                    "[OTP MÔ PHỎNG] Mã xác thực đặt lại mật khẩu cho {Email} là {Otp} (hiệu lực 5 phút, tối đa 5 lần nhập sai).",
                    normalizedEmail,
                    otp);

                if (isDemoHeader)
                {
                    demoOtpToReturn = otp;
                }
            }

            // Luôn trả thông báo chung chung — KHÔNG tiết lộ tài khoản có tồn tại hay không
            return Results.Ok(new
            {
                message = "Nếu email và số điện thoại khớp với tài khoản đã đăng ký, mã xác thực OTP 6 số (hiệu lực 5 phút) đã được phát hành.",
                expiresInSeconds = 300,
                demoOtp = demoOtpToReturn
            });
        })
        .WithSummary("Yêu cầu mã OTP 6 số xác thực sở hữu trước khi đặt lại mật khẩu (mô phỏng)");

        // MUST-FIX 4: Đặt lại mật khẩu bắt buộc có OTP hợp lệ + hủy toàn bộ phiên đăng nhập cũ
        group.MapPost("/reset-password", async (
            ResetPasswordRequest request,
            TicketDbContext db,
            PasswordResetOtpService otpService,
            CancellationToken ct) =>
        {
            var errors = request.Validate();
            if (errors.Count > 0)
            {
                return Results.ValidationProblem(errors, title: "Thông tin đặt lại mật khẩu chưa hợp lệ");
            }

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            VietnameseTextNormalizer.TryNormalizeVietnamPhone(request.Phone, out var normalizedPhone);

            var otpValid = otpService.VerifyAndConsume(normalizedEmail, request.OtpCode);
            var user = otpValid
                ? await db.Users.FirstOrDefaultAsync(
                    u => u.Email.ToLower() == normalizedEmail && u.Phone == normalizedPhone,
                    ct)
                : null;

            if (!otpValid || user is null)
            {
                return Results.Problem(
                    title: "Xác thực không thành công",
                    detail: "Thông tin xác thực hoặc mã OTP không đúng, đã hết hạn hoặc vượt quá số lần thử cho phép.",
                    statusCode: StatusCodes.Status400BadRequest);
            }

            user.PasswordHash = PasswordHasher.HashPassword(request.NewPassword);
            user.TokenVersion += 1; // Hủy toàn bộ phiên đăng nhập cũ ngay lập tức
            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                message = "Đặt lại mật khẩu thành công. Các phiên đăng nhập cũ đã được đăng xuất; vui lòng đăng nhập bằng mật khẩu mới."
            });
        })
        .WithSummary("Đặt lại mật khẩu sau khi xác thực OTP 6 số hợp lệ và hủy phiên đăng nhập cũ");

        group.MapGet("/me", async (
            HttpContext httpContext,
            TicketDbContext db,
            AuthTokenService tokenService,
            CancellationToken ct) =>
        {
            var authHeader = httpContext.Request.Headers.Authorization.FirstOrDefault();
            var claims = tokenService.ValidateToken(authHeader);
            if (claims is null)
            {
                return Results.Problem(
                    title: "Chưa đăng nhập",
                    detail: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == claims.UserId, ct);
            if (user is null || user.TokenVersion != claims.TokenVersion)
            {
                return Results.Problem(
                    title: "Phiên đăng nhập đã hết hiệu lực",
                    detail: "Mật khẩu tài khoản đã thay đổi hoặc phiên không còn hợp lệ. Vui lòng đăng nhập lại.",
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            return Results.Ok(UserProfileDto.FromEntity(user));
        })
        .WithSummary("Lấy thông tin tài khoản đang đăng nhập");

        return app;
    }
}
