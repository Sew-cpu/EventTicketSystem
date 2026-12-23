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

            if (!string.IsNullOrWhiteSpace(search))
            {
                var keyword = search.Trim().ToLower();
                query = query.Where(e =>
                    e.Title.ToLower().Contains(keyword) ||
                    e.Venue.ToLower().Contains(keyword) ||
                    e.Description.ToLower().Contains(keyword));
            }

            query = sortBy?.ToLowerInvariant() switch
            {
                "price_asc" => query.OrderBy(e => e.PriceVnd),
                "price_desc" => query.OrderByDescending(e => e.PriceVnd),
                "remaining_asc" => query.OrderBy(e => e.RemainingTickets).ThenBy(e => e.EventDate),
                "date_desc" => query.OrderByDescending(e => e.EventDate),
                _ => query.OrderBy(e => e.EventDate)
            };

            var totalItems = await query.CountAsync(ct);
            var entities = await query
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync(ct);

            var items = entities.Select(EventDto.FromEntity).ToList();
            var totalPages = (int)Math.Ceiling(totalItems / (double)pageSize);

            return Results.Ok(new PagedResponse<EventDto>
            {
                Items = items,
                Page = page,
                PageSize = pageSize,
                TotalItems = totalItems,
                TotalPages = Math.Max(1, totalPages)
            });
        })
        .WithSummary("Tra cứu danh sách sự kiện và số vé còn lại (hỗ trợ tìm kiếm, lọc danh mục, sắp xếp, phân trang)")
        .Produces<PagedResponse<EventDto>>(StatusCodes.Status200OK);

        group.MapGet("/{id:guid}", async (Guid id, TicketDbContext db, CancellationToken ct) =>
        {
            var entity = await db.Events.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, ct);
            if (entity is null)
            {
                return Results.Problem(
                    title: "Không tìm thấy sự kiện",
                    detail: $"Sự kiện với mã '{id}' không tồn tại trong hệ thống.",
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
