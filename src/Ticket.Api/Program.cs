using BuildingBlocks.Messaging;
using BuildingBlocks.Observability;
using BuildingBlocks.Persistence;
using Microsoft.EntityFrameworkCore;
using Serilog;
using Ticket.Api.Endpoints;
using Ticket.Api.Hubs;
using Ticket.Api.Middleware;
using Ticket.Api.Services;

Log.Logger = SerilogExtensions.CreateServiceLogger("Ticket.Api").CreateLogger();

var builder = WebApplication.CreateBuilder(args);
builder.Host.UseSerilog();

// 1. Database (PostgreSQL + EF Core)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Missing ConnectionStrings:DefaultConnection");

builder.Services.AddDbContext<TicketDbContext>(options =>
    options.UseNpgsql(connectionString));

// 2. RabbitMQ v7 Async Connection, Publisher & SignalR Subscriber
var rabbitOptions = new RabbitMqOptions();
builder.Configuration.GetSection(RabbitMqOptions.SectionName).Bind(rabbitOptions);
builder.Services.AddSingleton(rabbitOptions);
builder.Services.AddSingleton<RabbitMqConnectionProvider>();
builder.Services.AddSingleton<IBookingJobPublisher, BookingJobPublisher>();
builder.Services.AddSingleton<AuthTokenService>();
builder.Services.AddSingleton<PasswordResetOtpService>();
builder.Services.AddSignalR();
builder.Services.AddHostedService<SignalRUpdatesConsumerService>();

// 3. ProblemDetails, OpenAPI / Swagger & CORS chuẩn cho SignalR
builder.Services.AddProblemDetails();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new()
    {
        Title = "VéViệt — Hệ thống Đặt vé Sự kiện Phân tán (Ticket.Api)",
        Version = "v1",
        Description = "Đề tài 03: REST API đặt vé bất đồng bộ tích hợp RabbitMQ, gRPC, SignalR và PostgreSQL."
    });
});

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:3000", "http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("TicketWebCors", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders(CorrelationConstants.HeaderName);
    });
});

var app = builder.Build();

// Khởi tạo schema PostgreSQL & seed 4 sự kiện mẫu tiếng Việt (có retry chống lỗi khởi động sớm)
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<TicketDbContext>();
    var startupLogger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    await SeedData.InitializeAndSeedAsync(db, startupLogger);
}

app.UseMiddleware<CorrelationIdMiddleware>();
app.UseExceptionHandler(exceptionApp =>
{
    exceptionApp.Run(async context =>
    {
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await Results.Problem(
            title: "Lỗi hệ thống nội bộ",
            detail: "Đã xảy ra lỗi không mong muốn trong quá trình xử lý yêu cầu.",
            statusCode: StatusCodes.Status500InternalServerError).ExecuteAsync(context);
    });
});

app.UseCors("TicketWebCors");

app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "Ticket.Api v1");
    c.DocumentTitle = "VéViệt API — Swagger";
});

app.MapAuthEndpoints();
app.MapEventEndpoints();
app.MapBookingEndpoints();
app.MapOperationalEndpoints();
app.MapHub<TicketHub>("/hubs/tickets");

app.Run();
