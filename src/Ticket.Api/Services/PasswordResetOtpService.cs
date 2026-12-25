using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Ticket.Api.Services;

public sealed class PasswordResetOtpService
{
    private const int MaxFailedAttempts = 5;
    private static readonly TimeSpan OtpLifetime = TimeSpan.FromMinutes(5);

    private sealed class OtpRecord
    {
        public required byte[] OtpHash { get; init; }
        public required DateTimeOffset ExpiresAt { get; init; }
        public int FailedAttempts { get; set; }
    }

    private readonly ConcurrentDictionary<string, OtpRecord> _store = new(StringComparer.OrdinalIgnoreCase);

    public string IssueOtp(string normalizedEmail)
    {
        var otp = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString();
        var record = new OtpRecord
        {
            OtpHash = HashOtp(normalizedEmail, otp),
            ExpiresAt = DateTimeOffset.UtcNow.Add(OtpLifetime),
            FailedAttempts = 0
        };

        _store[normalizedEmail] = record;
        return otp;
    }

    public bool VerifyAndConsume(string normalizedEmail, string? otpCode)
    {
        if (string.IsNullOrWhiteSpace(otpCode))
            return false;

        if (!_store.TryGetValue(normalizedEmail, out var record))
            return false;

        lock (record)
        {
            if (DateTimeOffset.UtcNow > record.ExpiresAt || record.FailedAttempts >= MaxFailedAttempts)
            {
                _store.TryRemove(normalizedEmail, out _);
                return false;
            }

            var candidateHash = HashOtp(normalizedEmail, otpCode.Trim());
            if (!CryptographicOperations.FixedTimeEquals(candidateHash, record.OtpHash))
            {
                record.FailedAttempts++;
                if (record.FailedAttempts >= MaxFailedAttempts)
                {
                    _store.TryRemove(normalizedEmail, out _);
                }
                return false;
            }

            _store.TryRemove(normalizedEmail, out _);
            return true;
        }
    }

    private static byte[] HashOtp(string email, string otp)
    {
        return SHA256.HashData(Encoding.UTF8.GetBytes($"{email.ToLowerInvariant()}:{otp}"));
    }
}
