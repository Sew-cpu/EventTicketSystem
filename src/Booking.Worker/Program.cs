using Booking.Worker.Services;
using BuildingBlocks.Grpc.Payment;
using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Serilog;

Log.Logger = SerilogExtensions.CreateServiceLogger("Booking.Worker").CreateLogger();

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

var paymentGrpcAddress = builder.Configuration["PaymentGrpc:Address"] ?? "http://localhost:5001";
builder.Services.AddGrpcClient<PaymentValidator.PaymentValidatorClient>(options =>
{
    options.Address = new Uri(paymentGrpcAddress);
});

builder.Services.AddHostedService<BookingJobConsumerService>();

var host = builder.Build();
await host.RunAsync();
