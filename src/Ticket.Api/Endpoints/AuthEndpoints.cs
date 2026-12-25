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
                Phone = request.Phone.Trim(),
                PasswordHash = PasswordHasher.HashPassword(request.Password),
                IsDemoAccount = false,
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.Users.Add(user);
            await db.SaveChangesAsync(ct);

            var token = tokenService.IssueToken(user.Id, user.Email, user.FullName);
            return Results.Created($"/users/{user.Id}", new AuthResponseDto
            {
                AccessToken = token,
                User = UserProfileDto.FromEntity(user)
            });
        })
        .WithSummary("Đăng ký tài khoản người dùng mới (mật khẩu lưu dạng băm PBKDF2)");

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

            var token = tokenService.IssueToken(user.Id, user.Email, user.FullName);
            return Results.Ok(new AuthResponseDto
            {
                AccessToken = token,
                User = UserProfileDto.FromEntity(user)
            });
        })
        .WithSummary("Đăng nhập bằng email và mật khẩu");

        group.MapPost("/reset-password", async (
            ResetPasswordRequest request,
            TicketDbContext db,
            CancellationToken ct) =>
        {
            var errors = request.Validate();
            if (errors.Count > 0)
            {
                return Results.ValidationProblem(errors, title: "Thông tin đặt lại mật khẩu chưa hợp lệ");
            }

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var trimmedPhone = request.Phone.Trim();

            var user = await db.Users.FirstOrDefaultAsync(
                u => u.Email.ToLower() == normalizedEmail && u.Phone == trimmedPhone,
                ct);

            if (user is null)
            {
                return Results.Problem(
                    title: "Không thể xác minh tài khoản",
                    detail: "Không tìm thấy tài khoản khớp với cặp email và số điện thoại bạn đã nhập.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            user.PasswordHash = PasswordHasher.HashPassword(request.NewPassword);
            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                message = "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay bằng mật khẩu mới."
            });
        })
        .WithSummary("Đặt lại mật khẩu khi quên bằng xác minh email & số điện thoại đăng ký");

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
            if (user is null)
            {
                return Results.Problem(
                    title: "Tài khoản không tồn tại",
                    detail: "Không tìm thấy thông tin người dùng tương ứng.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(UserProfileDto.FromEntity(user));
        })
        .WithSummary("Lấy thông tin tài khoản đang đăng nhập");

        return app;
    }
}
