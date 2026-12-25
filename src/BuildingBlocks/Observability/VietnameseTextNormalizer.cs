using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace BuildingBlocks.Observability;

public static partial class VietnameseTextNormalizer
{
    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
            return string.Empty;

        var decomposed = input.Trim().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);

        foreach (var ch in decomposed)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category == UnicodeCategory.NonSpacingMark)
                continue;

            var mapped = ch switch
            {
                'đ' => 'd',
                'Đ' => 'd',
                _ => char.ToLowerInvariant(ch)
            };

            sb.Append(mapped);
        }

        var raw = sb.ToString().Normalize(NormalizationForm.FormC);
        return string.Join(' ', raw.Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }

    /// <summary>
    /// MUST-FIX 5: Chuẩn hóa SĐT Việt Nam trước khi kiểm tra: bỏ khoảng trắng/chấm/gạch ngang/ngoặc,
    /// chuyển +84 hoặc 84 đầu sang 0. Không cắt ngắn âm thầm.
    /// </summary>
    public static string NormalizeVietnamPhone(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return string.Empty;

        var cleaned = raw.Trim()
            .Replace(" ", string.Empty)
            .Replace(".", string.Empty)
            .Replace("-", string.Empty)
            .Replace("(", string.Empty)
            .Replace(")", string.Empty);

        if (cleaned.StartsWith("+84", StringComparison.Ordinal))
        {
            cleaned = "0" + cleaned[3..];
        }
        else if (cleaned.StartsWith("84", StringComparison.Ordinal) && cleaned.Length == 11)
        {
            cleaned = "0" + cleaned[2..];
        }

        return cleaned;
    }

    [GeneratedRegex(@"^0\d{9}$", RegexOptions.CultureInvariant)]
    private static partial Regex ValidVnPhoneRegex();

    public static bool TryNormalizeVietnamPhone(string? raw, out string normalized)
    {
        normalized = NormalizeVietnamPhone(raw);
        return ValidVnPhoneRegex().IsMatch(normalized);
    }
}
