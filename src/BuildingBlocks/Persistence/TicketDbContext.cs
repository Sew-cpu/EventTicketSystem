using Microsoft.EntityFrameworkCore;

namespace BuildingBlocks.Persistence;

public sealed class TicketDbContext(DbContextOptions<TicketDbContext> options) : DbContext(options)
{
    public DbSet<EventEntity> Events => Set<EventEntity>();
    public DbSet<BookingEntity> Bookings => Set<BookingEntity>();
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
            entity.Property(e => e.Description).HasMaxLength(2000).IsRequired();
            entity.Property(e => e.Venue).HasMaxLength(300).IsRequired();
            entity.Property(e => e.PriceVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(e => e.TotalTickets).IsRequired();
            entity.Property(e => e.RemainingTickets).IsRequired();
            entity.Property(e => e.AccentTheme).HasMaxLength(60).IsRequired();
            entity.HasIndex(e => e.Category);
            entity.HasIndex(e => e.EventDate);
        });

        modelBuilder.Entity<BookingEntity>(entity =>
        {
            entity.ToTable("Bookings");
            entity.HasKey(b => b.Id);
            entity.Property(b => b.UserId).HasMaxLength(100).IsRequired();
            entity.Property(b => b.Quantity).IsRequired();
            entity.Property(b => b.UnitPriceVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(b => b.TotalAmountVnd).HasPrecision(18, 0).IsRequired();
            entity.Property(b => b.Status).HasMaxLength(30).IsRequired();
            entity.Property(b => b.FailureReason).HasMaxLength(500);
            entity.Property(b => b.IdempotencyKey).HasMaxLength(150);
            entity.Property(b => b.CorrelationId).HasMaxLength(100).IsRequired();

            entity.HasOne(b => b.Event)
                .WithMany(e => e.Bookings)
                .HasForeignKey(b => b.EventId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(b => b.UserId);
            entity.HasIndex(b => b.CreatedAt);
            entity.HasIndex(b => b.IdempotencyKey)
                .IsUnique()
                .HasFilter("\"IdempotencyKey\" IS NOT NULL");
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
