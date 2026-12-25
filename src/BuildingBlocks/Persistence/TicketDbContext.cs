using Microsoft.EntityFrameworkCore;

namespace BuildingBlocks.Persistence;

public sealed class TicketDbContext(DbContextOptions<TicketDbContext> options) : DbContext(options)
{
    public DbSet<EventEntity> Events => Set<EventEntity>();
    public DbSet<BookingEntity> Bookings => Set<BookingEntity>();
    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<ProcessedMessageEntity> ProcessedMessages => Set<ProcessedMessageEntity>();
    public DbSet<AuditLogEntity> AuditLogs => Set<AuditLogEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<EventEntity>(entity =>
        {
            entity.ToTable("Events");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Title).HasMaxLength(250).IsRequired();
            entity.Property(e => e.Category).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Description).HasMaxLength(2500).IsRequired();
            entity.Property(e => e.City).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Venue).HasMaxLength(300).IsRequired();
            entity.Property(e => e.AddressDetail).HasMaxLength(400).IsRequired();
            entity.Property(e => e.Organizer).HasMaxLength(250).IsRequired();
            entity.Property(e => e.ScheduleSummary).HasMaxLength(2000).IsRequired();
            entity.Property(e => e.ImageUrl).HasMaxLength(600).IsRequired();
            entity.Property(e => e.PriceVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(e => e.TotalTickets).IsRequired();
            entity.Property(e => e.RemainingTickets).IsRequired();
            entity.Property(e => e.AccentTheme).HasMaxLength(60).IsRequired();
            entity.HasIndex(e => e.Category);
            entity.HasIndex(e => e.City);
            entity.HasIndex(e => e.EventDate);
        });

        modelBuilder.Entity<BookingEntity>(entity =>
        {
            entity.ToTable("Bookings");
            entity.HasKey(b => b.Id);
            entity.Property(b => b.UserId).HasMaxLength(100).IsRequired();
            entity.Property(b => b.Quantity).IsRequired();
            entity.Property(b => b.UnitPriceVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(b => b.ServiceFeeVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(b => b.TotalAmountVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(b => b.Status).HasMaxLength(30).IsRequired();
            entity.Property(b => b.FailureReason).HasMaxLength(500);
            entity.Property(b => b.CustomerName).HasMaxLength(150);
            entity.Property(b => b.CustomerEmail).HasMaxLength(200);
            entity.Property(b => b.CustomerPhone).HasMaxLength(30);
            entity.Property(b => b.PaymentMethod).HasMaxLength(80);
            entity.Property(b => b.TicketCode).HasMaxLength(40);
            entity.Property(b => b.IdempotencyKey).HasMaxLength(150);
            entity.Property(b => b.CorrelationId).HasMaxLength(100).IsRequired();

            entity.HasOne(b => b.Event)
                .WithMany(e => e.Bookings)
                .HasForeignKey(b => b.EventId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(b => b.UserId);
            entity.HasIndex(b => b.CreatedAt);
            entity.HasIndex(b => b.TicketCode);
            entity.HasIndex(b => b.IdempotencyKey)
                .IsUnique()
                .HasFilter("\"IdempotencyKey\" IS NOT NULL");
        });

        modelBuilder.Entity<UserEntity>(entity =>
        {
            entity.ToTable("Users");
            entity.HasKey(u => u.Id);
            entity.Property(u => u.Id).HasMaxLength(100);
            entity.Property(u => u.FullName).HasMaxLength(150).IsRequired();
            entity.Property(u => u.Email).HasMaxLength(200).IsRequired();
            entity.Property(u => u.Phone).HasMaxLength(30).IsRequired();
            entity.Property(u => u.PasswordHash).HasMaxLength(300).IsRequired();
            entity.HasIndex(u => u.Email).IsUnique();
        });

        modelBuilder.Entity<ProcessedMessageEntity>(entity =>
        {
            entity.ToTable("ProcessedMessages");
            entity.HasKey(p => p.MessageId);
            entity.Property(p => p.ConsumerName).HasMaxLength(100).IsRequired();
            entity.HasIndex(p => p.BookingId);
        });

        modelBuilder.Entity<AuditLogEntity>(entity =>
        {
            entity.ToTable("AuditLogs");
            entity.HasKey(a => a.Id);
            entity.Property(a => a.EventType).HasMaxLength(100).IsRequired();
            entity.Property(a => a.TicketCode).HasMaxLength(40);
            entity.Property(a => a.EventTitle).HasMaxLength(250).IsRequired();
            entity.Property(a => a.UserId).HasMaxLength(100).IsRequired();
            entity.Property(a => a.TotalAmountVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(a => a.Status).HasMaxLength(30).IsRequired();
            entity.Property(a => a.FailureReason).HasMaxLength(500);
            entity.Property(a => a.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(a => a.RawPayload).IsRequired();

            entity.HasIndex(a => a.MessageEventId).IsUnique();
            entity.HasIndex(a => a.LoggedAt);
            entity.HasIndex(a => a.BookingId);
        });
    }
}
