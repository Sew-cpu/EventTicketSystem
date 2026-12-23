using BuildingBlocks.Observability;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Payment.Grpc.Services;
using Serilog;

Log.Logger = SerilogExtensions.CreateServiceLogger("Payment.Grpc").CreateLogger();

var builder = WebApplication.CreateBuilder(args);
builder.Host.UseSerilog();

// Cấu hình Kestrel chạy thuần HTTP/2 (h2c nội bộ trên cổng 5001) tránh lỗi SSL tự ký giữa các container Linux
builder.WebHost.ConfigureKestrel(options =>
{
    options.ConfigureEndpointDefaults(listenOptions =>
    {
        listenOptions.Protocols = HttpProtocols.Http2;
    });
});

builder.Services.AddGrpc();

var app = builder.Build();

app.MapGrpcService<PaymentValidatorGrpcService>();
app.MapGet("/", () => "Payment.Grpc internal service (HTTP/2 h2c) is running.");

app.Run();
