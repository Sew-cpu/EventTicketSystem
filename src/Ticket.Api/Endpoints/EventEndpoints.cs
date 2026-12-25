using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Ticket.Api.Models;

namespace Ticket.Api.Endpoints;

public static class EventEndpoints
{
    public static IEndpointRouteBuilder MapEventEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/events").WithTags("Sự kiện (Events)");

        group.MapGet("/", async (
            TicketDbContext db,
            string? search,
            string? category,
            string? city,
            DateTimeOffset? dateFrom,
            DateTimeOffset? dateTo,
            decimal? minPrice,
            decimal? maxPrice,
            string? sortBy,
            int page = 1,
            int pageSize = 12,
            CancellationToken ct = default) =>
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 50);

            var query = db.Events.AsNoTracking().AsQueryable();

            if (!string.IsNullOrWhiteSpace(category) &&
                !string.Equals(category.Trim(), "Tất cả", StringComparison.OrdinalIgnoreCase))
            {
                var cat = category.Trim();
                query = query.Where(e => e.Category == cat);
            }

            if (!string.IsNullOrWhiteSpace(city) &&
                !string.Equals(city.Trim(), "Tất cả", StringComparison.OrdinalIgnoreCase))
            {
                var c = city.Trim();
                query = query.Where(e => e.City == c);
            }

            if (dateFrom.HasValue)
            {
                var fromUtc = dateFrom.Value.ToUniversalTime();
                query = query.Where(e => e.EventDate >= fromUtc);
            }

            if (dateTo.HasValue)
            {
                var toUtc = dateTo.Value.ToUniversalTime();
                query = query.Where(e => e.EventDate <= toUtc);
            }

            if (minPrice.HasValue)
            {
                query = query.Where(e => e.PriceVnd >= minPrice.Value);
            }

            if (maxPrice.HasValue)
            {
                query = query.Where(e => e.PriceVnd <= maxPrice.Value);
            }

            var candidates = await query.ToListAsync(ct);

            // Tìm kiếm tiếng Việt không dấu (chuẩn hóa cả từ khóa lẫn dữ liệu, xử lý đ/Đ, không phân biệt hoa thường)
            if (!string.IsNullOrWhiteSpace(search))
            {
                var normalizedKeyword = VietnameseTextNormalizer.Normalize(search);
                if (!string.IsNullOrEmpty(normalizedKeyword))
                {
                    candidates = candidates
                        .Where(e =>
                            VietnameseTextNormalizer.Normalize(e.Title).Contains(normalizedKeyword) ||
                            VietnameseTextNormalizer.Normalize(e.Venue).Contains(normalizedKeyword) ||
                            VietnameseTextNormalizer.Normalize(e.City).Contains(normalizedKeyword) ||
                            VietnameseTextNormalizer.Normalize(e.AddressDetail).Contains(normalizedKeyword) ||
                            VietnameseTextNormalizer.Normalize(e.Description).Contains(normalizedKeyword))
                        .ToList();
                }
            }

            IEnumerable<EventEntity> sorted = sortBy?.ToLowerInvariant() switch
            {
                "price_asc" => candidates.OrderBy(e => e.PriceVnd),
                "price_desc" => candidates.OrderByDescending(e => e.PriceVnd),
                "remaining_asc" => candidates
                    .OrderBy(e => e.RemainingTickets <= 0 ? 1 : 0)
                    .ThenBy(e => e.RemainingTickets)
                    .ThenBy(e => e.EventDate),
                "date_desc" => candidates.OrderByDescending(e => e.EventDate),
                _ => candidates.OrderBy(e => e.EventDate)
            };

            var sortedList = sorted.ToList();
            var totalItems = sortedList.Count;
            var pagedItems = sortedList
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(EventDto.FromEntity)
                .ToList();

            var totalPages = (int)Math.Ceiling(totalItems / (double)pageSize);

            return Results.Ok(new PagedResponse<EventDto>
            {
                Items = pagedItems,
                Page = page,
                PageSize = pageSize,
                TotalItems = totalItems,
                TotalPages = Math.Max(1, totalPages)
            });
        })
        .WithSummary("Tra cứu danh sách sự kiện (tìm kiếm có dấu/không dấu, lọc danh mục/thành phố/ngày/giá, sắp xếp, phân trang)")
        .Produces<PagedResponse<EventDto>>(StatusCodes.Status200OK);

        group.MapGet("/{id:guid}", async (Guid id, TicketDbContext db, CancellationToken ct) =>
        {
            var entity = await db.Events.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, ct);
            if (entity is null)
            {
                return Results.Problem(
                    title: "Không tìm thấy sự kiện",
                    detail: "Sự kiện bạn đang tìm không tồn tại hoặc đã bị gỡ khỏi hệ thống.",
                    statusCode: StatusCodes.Status404NotFound);
            }

            return Results.Ok(EventDto.FromEntity(entity));
        })
        .WithSummary("Xem chi tiết một sự kiện theo mã định danh")
        .Produces<EventDto>(StatusCodes.Status200OK)
        .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
