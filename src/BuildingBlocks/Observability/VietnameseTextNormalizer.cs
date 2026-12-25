using System.Globalization;
using System.Text;

namespace BuildingBlocks.Observability;

public static class VietnameseTextNormalizer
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

        // Gộp khoảng trắng liên tiếp
        var raw = sb.ToString().Normalize(NormalizationForm.FormC);
        return string.Join(' ', raw.Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }
}
