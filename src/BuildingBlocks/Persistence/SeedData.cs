using BuildingBlocks.Observability;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace BuildingBlocks.Persistence;

public static class SeedData
{
    public static readonly Guid AcousticEventId = Guid.Parse("11111111-1111-1111-1111-111111111101");
    public static readonly Guid AiSummitEventId = Guid.Parse("11111111-1111-1111-1111-111111111102");
    public static readonly Guid StadiumShowEventId = Guid.Parse("11111111-1111-1111-1111-111111111103");
    public static readonly Guid EsportsFinalEventId = Guid.Parse("11111111-1111-1111-1111-111111111104");
    public static readonly Guid SaigonIndieEventId = Guid.Parse("11111111-1111-1111-1111-111111111105");
    public static readonly Guid DanangArtExpoEventId = Guid.Parse("11111111-1111-1111-1111-111111111106");
    public static readonly Guid NearDayJazzEventId = Guid.Parse("11111111-1111-1111-1111-111111111107");
    public static readonly Guid TodayTalkshowEventId = Guid.Parse("11111111-1111-1111-1111-111111111108");

    public static List<EventEntity> CreateDefaultEvents()
    {
        var vnOffset = TimeSpan.FromHours(7);
        var nowVn = DateTimeOffset.UtcNow.ToOffset(vnOffset);

        // Sự kiện diễn ra ngay tối hôm nay (hoặc sau 4 tiếng nếu đã muộn) để kiểm chứng bộ lọc "Hôm nay"
        var todayCandidate = new DateTimeOffset(nowVn.Year, nowVn.Month, nowVn.Day, 20, 30, 0, vnOffset);
        if (todayCandidate <= nowVn.AddHours(1))
        {
            todayCandidate = nowVn.AddHours(3);
        }

        // Sự kiện diễn ra sau 3 ngày (nằm trong bộ lọc "Trong 7 ngày tới" và đủ điều kiện > 24h để kiểm chứng hủy vé)
        var inThreeDaysDate = nowVn.AddDays(3);
        var nearWeekStart = new DateTimeOffset(
            inThreeDaysDate.Year,
            inThreeDaysDate.Month,
            inThreeDaysDate.Day,
            19,
            30,
            0,
            vnOffset);

        return
        [
            new EventEntity
            {
                Id = TodayTalkshowEventId,
                Title = "Đêm nhạc Giao hưởng & Jazz đương đại cuối năm",
                Category = "Âm nhạc",
                City = "Hà Nội",
                Venue = "Phòng hòa nhạc Học viện Âm nhạc Quốc gia, Hà Nội",
                AddressDetail = "Số 77 Hào Nam, Phường Ô Chợ Dừa, Quận Đống Đa, Hà Nội",
                Organizer = "Câu lạc bộ Jazz & Giao hưởng Trẻ Việt Nam",
                ScheduleSummary = "19:45 Đón khách & soát vé QR | 20:30 Hòa tấu Jazz kinh điển | 21:30 Giao lưu cùng nghệ sĩ saxophone | 22:15 Kết thúc",
                ImageUrl = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
                Description = "Chương trình hòa nhạc ấm cúng kết hợp tinh hoa Jazz đương đại và dàn nhạc thính phòng, mang lại trải nghiệm thưởng thức nghệ thuật giàu cảm xúc ngay trong tối nay.",
                EventDate = todayCandidate.ToUniversalTime(),
                EndDate = todayCandidate.AddHours(2).ToUniversalTime(),
                PriceVnd = 280_000m,
                TotalTickets = 80,
                RemainingTickets = 18,
                AccentTheme = "amber-acoustic",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = NearDayJazzEventId,
                Title = "Tọa đàm Kiến trúc đám mây & Hệ thống phân tán thực chiến",
                Category = "Hội thảo",
                City = "TP. Hồ Chí Minh",
                Venue = "Trung tâm Hội nghị Gem Center, TP. Hồ Chí Minh",
                AddressDetail = "Số 8 Nguyễn Bỉnh Khiêm, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh",
                Organizer = "Cộng đồng Kỹ sư Phần mềm Việt Nam",
                ScheduleSummary = "19:00 Đón khách & giao lưu | 19:30 Phiên 1: Thiết kế hàng đợi chịu tải cao | 20:30 Phiên 2: Bài học vận hành thực tế | 21:30 Hỏi đáp mở",
                ImageUrl = "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80",
                Description = "Buổi chia sẻ chuyên sâu trong tuần này dành cho kỹ sư phần mềm và sinh viên công nghệ thông tin về cách thiết kế, giám sát và xử lý sự cố trên các hệ thống dịch vụ phân tán.",
                EventDate = nearWeekStart.ToUniversalTime(),
                EndDate = nearWeekStart.AddHours(2.5).ToUniversalTime(),
                PriceVnd = 190_000m,
                TotalTickets = 120,
                RemainingTickets = 46,
                AccentTheme = "indigo-tech",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = AcousticEventId,
                Title = "Đêm nhạc Acoustic: Mùa thu Hà Nội",
                Category = "Âm nhạc",
                City = "Hà Nội",
                Venue = "Nhà hát Lớn Hà Nội",
                AddressDetail = "Số 1 Tràng Tiền, Phường Phan Chu Trinh, Quận Hoàn Kiếm, Hà Nội",
                Organizer = "Dàn nhạc Thính phòng Thăng Long & Nghệ sĩ khách mời",
                ScheduleSummary = "19:30 Đón khách & check-in vé điện tử | 20:00 Phần 1: Khúc giao mùa Hà Nội | 21:00 Giải lao | 21:15 Phần 2: Tình ca thu xưa & Giao lưu nghệ sĩ | 22:30 Kết thúc chương trình",
                ImageUrl = "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
                Description = "Không gian âm nhạc mộc mạc, sâu lắng giữa lòng thủ đô với những bản tình ca mùa thu bất hủ được phối khí acoustic tinh tế cùng dàn dây giao hưởng thính phòng.",
                EventDate = new DateTimeOffset(2027, 1, 15, 20, 0, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 1, 15, 22, 30, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 450_000m,
                TotalTickets = 50,
                RemainingTickets = 3,
                AccentTheme = "amber-acoustic",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = SaigonIndieEventId,
                Title = "Đêm nhạc Indie Sài Gòn: Những thành phố mơ màng",
                Category = "Âm nhạc",
                City = "TP. Hồ Chí Minh",
                Venue = "Nhà thi đấu Nguyễn Du, TP. Hồ Chí Minh",
                AddressDetail = "Số 116 Nguyễn Du, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh",
                Organizer = "Sài Gòn Indie Collective",
                ScheduleSummary = "18:30 Check-in vòng tay & khu gian hàng nghệ sĩ | 19:30 Sân khấu ban nhạc trẻ | 21:00 Nghệ sĩ Indie tâm điểm | 22:30 Bế mạc",
                ImageUrl = "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80",
                Description = "Đêm hội ngộ của những ban nhạc Indie được yêu thích nhất với không gian âm nhạc giàu cảm xúc, kết nối hàng nghìn khán giả trẻ yêu nghệ thuật đương đại.",
                EventDate = new DateTimeOffset(2027, 1, 24, 19, 30, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 1, 24, 22, 30, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 520_000m,
                TotalTickets = 150,
                RemainingTickets = 42,
                AccentTheme = "rose-stadium",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = DanangArtExpoEventId,
                Title = "Triển lãm Nghệ thuật ánh sáng & Tương tác số sông Hàn",
                Category = "Nghệ thuật & Triển lãm",
                City = "Đà Nẵng",
                Venue = "Công viên Bờ Đông Cầu Rồng, Đà Nẵng",
                AddressDetail = "Đường Trần Hưng Đạo, Phường An Hải Tây, Quận Sơn Trà, Đà Nẵng",
                Organizer = "Trung tâm Văn hóa & Sáng tạo Số Đà Nẵng",
                ScheduleSummary = "18:00 Mở cửa không gian nghệ thuật số | 19:00 Trình diễn ánh sáng 3D Mapping | 20:30 Trải nghiệm tương tác đa giác quan | 21:30 Kết thúc",
                ImageUrl = "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80",
                Description = "Không gian triển lãm nghệ thuật thị giác kết hợp công nghệ trình chiếu ánh sáng tương tác bên bờ sông Hàn, mang đến trải nghiệm đa giác quan độc đáo.",
                EventDate = new DateTimeOffset(2027, 2, 14, 18, 0, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 2, 14, 21, 30, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 180_000m,
                TotalTickets = 60,
                RemainingTickets = 0,
                AccentTheme = "indigo-tech",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = AiSummitEventId,
                Title = "Hội thảo Công nghệ & Trí tuệ nhân tạo Việt Nam 2027",
                Category = "Hội thảo",
                City = "Hà Nội",
                Venue = "Trung tâm Hội nghị Quốc gia, Hà Nội",
                AddressDetail = "Cổng số 1 Đại lộ Thăng Long, Phường Mễ Trì, Quận Nam Từ Liêm, Hà Nội",
                Organizer = "Hiệp hội Phần mềm & Kiến trúc Hệ thống Phân tán Việt Nam",
                ScheduleSummary = "08:00 Đón đại biểu & nhận tài liệu | 08:30 Phiên toàn thể: Kiến trúc hệ phân tán chịu tải lớn | 10:15 Tọa đàm AI ứng dụng doanh nghiệp | 11:45 Kết nối chuyên gia",
                ImageUrl = "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
                Description = "Diễn đàn công nghệ quy tụ hơn 30 chuyên gia kiến trúc hệ thống phân tán, điện toán đám mây và trí tuệ nhân tạo ứng dụng thực tiễn cho doanh nghiệp Việt Nam.",
                EventDate = new DateTimeOffset(2027, 2, 20, 8, 30, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 2, 20, 12, 0, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 250_000m,
                TotalTickets = 100,
                RemainingTickets = 68,
                AccentTheme = "indigo-tech",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = StadiumShowEventId,
                Title = "Đại nhạc hội sân vận động: Thanh xuân rực rỡ",
                Category = "Âm nhạc",
                City = "Hà Nội",
                Venue = "Sân vận động Quốc gia Mỹ Đình, Hà Nội",
                AddressDetail = "Đường Lê Đức Thọ, Phường Mỹ Đình 1, Quận Nam Từ Liêm, Hà Nội",
                Organizer = "VéViệt Live Entertainment",
                ScheduleSummary = "17:30 Mở cổng soát vé QR | 19:30 Màn trình diễn ánh sáng mở màn | 20:00 Đại nhạc hội 3 chương Thanh Xuân | 22:45 Pháo hoa bế mạc",
                ImageUrl = "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80",
                Description = "Đại nhạc hội ngoài trời quy mô lớn với hệ thống âm thanh ánh sáng chuẩn quốc tế, quy tụ dàn nghệ sĩ trẻ hàng đầu Việt Nam trong đêm diễn bùng nổ cảm xúc.",
                EventDate = new DateTimeOffset(2027, 3, 12, 19, 30, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 3, 12, 23, 0, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 690_000m,
                TotalTickets = 200,
                RemainingTickets = 125,
                AccentTheme = "rose-stadium",
                CreatedAt = DateTimeOffset.UtcNow
            },
            new EventEntity
            {
                Id = EsportsFinalEventId,
                Title = "Chung kết Thể thao điện tử Sinh viên toàn quốc",
                Category = "Thể thao & Giải trí",
                City = "Hà Nội",
                Venue = "Cung Thể thao Quần Ngựa, Hà Nội",
                AddressDetail = "Số 30 Văn Cao, Phường Liễu Giai, Quận Ba Đình, Hà Nội",
                Organizer = "Liên đoàn Thể thao Điện tử & Hội Sinh viên",
                ScheduleSummary = "13:00 Mở cửa khu trải nghiệm & nhận quà cổ vũ | 13:30 Lễ khai mạc chung kết | 14:00 Loạt trận BO5 tranh ngôi vô địch | 18:00 Lễ trao cúp",
                ImageUrl = "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1200&q=80",
                Description = "Vòng chung kết tổng giải thể thao điện tử sinh viên toàn quốc với màn tranh tài kịch tính của các đội tuyển xuất sắc nhất từ các trường đại học trên cả nước.",
                EventDate = new DateTimeOffset(2027, 4, 5, 13, 30, 0, vnOffset).ToUniversalTime(),
                EndDate = new DateTimeOffset(2027, 4, 5, 18, 30, 0, vnOffset).ToUniversalTime(),
                PriceVnd = 120_000m,
                TotalTickets = 80,
                RemainingTickets = 24,
                AccentTheme = "emerald-esports",
                CreatedAt = DateTimeOffset.UtcNow
            }
        ];
    }

    public static List<UserEntity> CreateDefaultDemoUsers() =>
    [
        new UserEntity
        {
            Id = "user-01",
            FullName = "Nguyễn Văn An",
            Email = "an.nguyen@veviet.vn",
            Phone = "0912345678",
            PasswordHash = PasswordHasher.HashPassword("VeViet@123"),
            IsDemoAccount = true,
            CreatedAt = DateTimeOffset.UtcNow
        },
        new UserEntity
        {
            Id = "user-02",
            FullName = "Trần Thị Bình",
            Email = "binh.tran@veviet.vn",
            Phone = "0987654321",
            PasswordHash = PasswordHasher.HashPassword("VeViet@123"),
            IsDemoAccount = true,
            CreatedAt = DateTimeOffset.UtcNow
        },
        new UserEntity
        {
            Id = "user-03",
            FullName = "Lê Hoàng Nam",
            Email = "nam.le@veviet.vn",
            Phone = "0903456789",
            PasswordHash = PasswordHasher.HashPassword("VeViet@123"),
            IsDemoAccount = true,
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
                await EnsureSchemaUpgradedAsync(dbContext, cancellationToken);

                var defaultEvents = CreateDefaultEvents();
                var existingEvents = await dbContext.Events.ToListAsync(cancellationToken);

                if (existingEvents.Count == 0)
                {
                    await dbContext.Events.AddRangeAsync(defaultEvents, cancellationToken);
                    await dbContext.SaveChangesAsync(cancellationToken);
                    logger.LogInformation("Seeded {Count} Vietnamese events into PostgreSQL.", defaultEvents.Count);
                }
                else
                {
                    var changed = false;
                    var existingById = existingEvents.ToDictionary(e => e.Id);

                    foreach (var template in defaultEvents)
                    {
                        if (!existingById.TryGetValue(template.Id, out var current))
                        {
                            dbContext.Events.Add(template);
                            changed = true;
                        }
                        else
                        {
                            // Luôn làm mới mốc giờ cho 2 sự kiện gần ngày hiện tại để bộ lọc Hôm nay / 7 ngày luôn có kết quả tươi mới
                            var isDynamicNearEvent = template.Id == TodayTalkshowEventId || template.Id == NearDayJazzEventId;

                            if (isDynamicNearEvent ||
                                string.IsNullOrWhiteSpace(current.AddressDetail) ||
                                string.IsNullOrWhiteSpace(current.ImageUrl) ||
                                current.Title != template.Title)
                            {
                                current.Title = template.Title;
                                current.Category = template.Category;
                                current.City = template.City;
                                current.Venue = template.Venue;
                                current.AddressDetail = template.AddressDetail;
                                current.Organizer = template.Organizer;
                                current.ScheduleSummary = template.ScheduleSummary;
                                current.ImageUrl = template.ImageUrl;
                                current.EventDate = template.EventDate;
                                current.EndDate = template.EndDate;
                                current.Description = template.Description;
                                changed = true;
                            }
                        }
                    }

                    if (changed)
                    {
                        await dbContext.SaveChangesAsync(cancellationToken);
                    }
                }

                foreach (var demoUser in CreateDefaultDemoUsers())
                {
                    var exists = await dbContext.Users.AnyAsync(
                        u => u.Id == demoUser.Id || u.Email == demoUser.Email,
                        cancellationToken);

                    if (!exists)
                    {
                        dbContext.Users.Add(demoUser);
                    }
                }
                await dbContext.SaveChangesAsync(cancellationToken);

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

    private static async Task EnsureSchemaUpgradedAsync(TicketDbContext db, CancellationToken ct)
    {
        const string upgradeSql = """
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "City" character varying(100) NOT NULL DEFAULT 'Hà Nội';
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "AddressDetail" character varying(400) NOT NULL DEFAULT '';
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "Organizer" character varying(250) NOT NULL DEFAULT '';
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "ScheduleSummary" character varying(2000) NOT NULL DEFAULT '';
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "ImageUrl" character varying(600) NOT NULL DEFAULT '';
            ALTER TABLE "Events" ADD COLUMN IF NOT EXISTS "EndDate" timestamp with time zone NULL;

            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "ServiceFeeVnd" numeric(18,0) NOT NULL DEFAULT 0;
            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "CustomerName" character varying(150) NULL;
            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "CustomerEmail" character varying(200) NULL;
            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "CustomerPhone" character varying(30) NULL;
            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "PaymentMethod" character varying(80) NULL;
            ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "TicketCode" character varying(40) NULL;
            CREATE INDEX IF NOT EXISTS "IX_Bookings_TicketCode" ON "Bookings" ("TicketCode");

            CREATE TABLE IF NOT EXISTS "Users" (
                "Id" character varying(100) NOT NULL PRIMARY KEY,
                "FullName" character varying(150) NOT NULL,
                "Email" character varying(200) NOT NULL,
                "Phone" character varying(30) NOT NULL,
                "PasswordHash" character varying(300) NOT NULL,
                "TokenVersion" integer NOT NULL DEFAULT 0,
                "IsDemoAccount" boolean NOT NULL DEFAULT FALSE,
                "CreatedAt" timestamp with time zone NOT NULL DEFAULT NOW()
            );
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "TokenVersion" integer NOT NULL DEFAULT 0;
            ALTER TABLE "AuditLogs" ADD COLUMN IF NOT EXISTS "TicketCode" character varying(40) NULL;
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_Users_Email" ON "Users" ("Email");
            """;

        await db.Database.ExecuteSqlRawAsync(upgradeSql, ct);
    }
}
