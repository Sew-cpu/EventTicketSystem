using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ticket.Api.Services;

public sealed record AuthTokenClaims(
    string UserId,
    string Email,
    string FullName,
    int TokenVersion,
    long ExpiresUnixSeconds);

public sealed record LookupTokenClaims(
    Guid BookingId,
    long ExpiresUnixSeconds);

public sealed class AuthTokenService
{
    private readonly byte[] _secretKey;

    public AuthTokenService(IConfiguration configuration)
    {
        var secret = configuration["Auth:SigningKey"]
            ?? "VeViet-Distributed-Event-Ticket-System-HMAC-Key-2027!";
        _secretKey = Encoding.UTF8.GetBytes(secret);
    }

    public string IssueToken(
        string userId,
        string email,
        string fullName,
        int tokenVersion = 0,
        TimeSpan? lifetime = null)
    {
        var exp = DateTimeOffset.UtcNow.Add(lifetime ?? TimeSpan.FromDays(7)).ToUnixTimeSeconds();
        var claims = new AuthTokenClaims(userId, email, fullName, tokenVersion, exp);
        return SignPayload(claims);
    }

    public AuthTokenClaims? ValidateToken(string? bearerHeaderOrToken)
    {
        if (string.IsNullOrWhiteSpace(bearerHeaderOrToken))
            return null;

        var raw = bearerHeaderOrToken.Trim();
        if (raw.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            raw = raw["Bearer ".Length..].Trim();
        }

        var claims = VerifyAndDeserialize<AuthTokenClaims>(raw);
        if (claims is null || claims.ExpiresUnixSeconds < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            return null;

        return claims;
    }

    public string IssueLookupToken(Guid bookingId, TimeSpan? lifetime = null)
    {
        var exp = DateTimeOffset.UtcNow.Add(lifetime ?? TimeSpan.FromMinutes(15)).ToUnixTimeSeconds();
        var claims = new LookupTokenClaims(bookingId, exp);
        return SignPayload(claims);
    }

    public bool ValidateLookupToken(string? token, Guid expectedBookingId)
    {
        if (string.IsNullOrWhiteSpace(token))
            return false;

        var claims = VerifyAndDeserialize<LookupTokenClaims>(token.Trim());
        if (claims is null || claims.ExpiresUnixSeconds < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            return false;

        return claims.BookingId == expectedBookingId;
    }

    private string SignPayload<T>(T claims)
    {
        var payloadBytes = JsonSerializer.SerializeToUtf8Bytes(claims);
        var payloadB64 = Base64UrlEncode(payloadBytes);
        var signatureB64 = ComputeSignature(payloadB64);
        return $"{payloadB64}.{signatureB64}";
    }

    private T? VerifyAndDeserialize<T>(string raw)
    {
        var parts = raw.Split('.');
        if (parts.Length != 2)
            return default;

        var expectedSig = ComputeSignature(parts[0]);
        var actualBytes = Encoding.UTF8.GetBytes(parts[1]);
        var expectedBytes = Encoding.UTF8.GetBytes(expectedSig);

        if (!CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes))
            return default;

        try
        {
            var payloadBytes = Base64UrlDecode(parts[0]);
            return JsonSerializer.Deserialize<T>(payloadBytes);
        }
        catch
        {
            return default;
        }
    }

    private string ComputeSignature(string payloadB64)
    {
        using var hmac = new HMACSHA256(_secretKey);
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
        return Base64UrlEncode(hash);
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}
