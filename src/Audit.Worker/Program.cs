using Audit.Worker.Services;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Serilog;

Log.Logger = SerilogExtensions.CreateServiceLogger("Audit.Worker").CreateLogger();

var builder = Host.CreateApplicationBuilder(args);
builder.Services.AddSerilog();

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Missing ConnectionStrings:DefaultConnection");

builder.Services.AddDbContext<TicketDbContext>(options =>
    options.UseNpgsql(connectionString));

var rabbitOptions = new RabbitMqOptions();
builder.Configuration.GetSection(RabbitMqOptions.SectionName).Bind(rabbitOptions);
builder.Services.AddSingleton(rabbitOptions);
builder.Services.AddSingleton<RabbitMqConnectionProvider>();

builder.Services.AddHostedService<AuditEventsConsumerService>();

var host = builder.Build();
await host.RunAsync();
