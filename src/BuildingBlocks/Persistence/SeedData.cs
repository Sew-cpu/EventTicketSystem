using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace BuildingBlocks.Persistence;

public static class SeedData
{
    public static readonly Guid AcousticEventId = Guid.Parse("11111111-1111-1111-1111-111111111101");
    public static readonly Guid AiSummitEventId = Guid.Parse("11111111-1111-1111-1111-111111111102");
    public static readonly Guid StadiumShowEventId = Guid.Parse("11111111-1111-1111-1111-111111111103");
    public static readonly Guid EsportsFinalEventId = Guid.Parse("11111111-1111-1111-1111-111111111104");

    public static List<EventEntity> CreateDefaultEvents() =>
    [
        new EventEntity
        {
            Id = AcousticEventId,
            Title = "Đêm Nhạc Acoustic: Mùa Thu Hà Nội",
            Category = "Âm nhạc",
            Description = "Không gian âm nhạc mộc mạc, sâu lắng giữa lòng thủ đô với những bản tình ca mùa thu bất hủ được phối khí acoustic tinh tế cùng dàn dây giao hưởng thính phòng.",
            Venue = "Nhà Hát Lớn Hà Nội",
            EventDate = new DateTimeOffset(2027, 1, 15, 20, 0, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            PriceVnd = 450_000m,
            TotalTickets = 50,
            RemainingTickets = 3,
            AccentTheme = "amber-acoustic",
            CreatedAt = DateTimeOffset.UtcNow
        },
        new EventEntity
        {
            Id = AiSummitEventId,
            Title = "Hội Thảo Công Nghệ & Trí Tuệ Nhân Tạo Việt Nam 2026",
            Category = "Hội thảo",
            Description = "Diễn đàn công nghệ quy tụ hơn 30 chuyên gia kiến trúc hệ thống phân tán, điện toán đám mây và trí tuệ nhân tạo ứng dụng thực tiễn cho doanh nghiệp Việt Nam.",
            Venue = "Trung Tâm Hội Nghị Quốc Gia, Hà Nội",
            EventDate = new DateTimeOffset(2027, 2, 20, 8, 30, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            PriceVnd = 250_000m,
            TotalTickets = 100,
            RemainingTickets = 68,
            AccentTheme = "indigo-tech",
            CreatedAt = DateTimeOffset.UtcNow
        },
        new EventEntity
        {
            Id = StadiumShowEventId,
            Title = "Liveshow Sân Vận Động: Thanh Xuân Rực Rỡ",
            Category = "Âm nhạc",
            Description = "Đại nhạc hội ngoài trời quy mô lớn với hệ thống âm thanh ánh sáng chuẩn quốc tế, quy tụ dàn nghệ sĩ trẻ hàng đầu Việt Nam trong đêm diễn bùng nổ cảm xúc.",
            Venue = "Sân Vận Động Mỹ Đình, Hà Nội",
            EventDate = new DateTimeOffset(2027, 3, 12, 19, 30, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            PriceVnd = 690_000m,
            TotalTickets = 200,
            RemainingTickets = 125,
            AccentTheme = "rose-stadium",
            CreatedAt = DateTimeOffset.UtcNow
        },
        new EventEntity
        {
            Id = EsportsFinalEventId,
            Title = "Giải Đấu Thể Thao Điện Tử Sinh Viên Toàn Quốc",
            Category = "Thể thao & Giải trí",
            Description = "Vòng chung kết tổng giải thể thao điện tử sinh viên toàn quốc với màn tranh tài kịch tính của 8 đội tuyển xuất sắc nhất từ các trường đại học trên cả nước.",
            Venue = "Cung Thể Thao Quần Ngựa, Hà Nội",
            EventDate = new DateTimeOffset(2027, 4, 5, 13, 30, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            PriceVnd = 120_000m,
            TotalTickets = 80,
            RemainingTickets = 24,
            AccentTheme = "emerald-esports",
            CreatedAt = DateTimeOffset.UtcNow
        }
    ];

    public static async Task InitializeAndSeedAsync(
        TicketDbContext dbContext,
        ILogger logger,
        CancellationToken cancellationToken = default)
    {
        var attempt = 0;
        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();
            attempt++;
            try
            {
                await dbContext.Database.EnsureCreatedAsync(cancellationToken);

                if (!await dbContext.Events.AnyAsync(cancellationToken))
                {
                    var events = CreateDefaultEvents();
                    await dbContext.Events.AddRangeAsync(events, cancellationToken);
                    await dbContext.SaveChangesAsync(cancellationToken);
                    logger.LogInformation("Seeded {Count} default Vietnamese events into PostgreSQL.", events.Count);
                }
                else
                {
                    logger.LogInformation("PostgreSQL schema verified and existing events found.");
                }
                return;
            }
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
            {
                var delay = Math.Min(15, Math.Pow(2, Math.Min(attempt, 4)));
                logger.LogWarning(ex, "Database initialization attempt {Attempt} failed. Retrying in {Delay}s...", attempt, delay);
                await Task.Delay(TimeSpan.FromSeconds(delay), cancellationToken);
            }
        }
    }
}
