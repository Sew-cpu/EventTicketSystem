using BuildingBlocks.Observability;
using Serilog.Context;

namespace Ticket.Api.Middleware;

public sealed class CorrelationIdMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var correlationId = context.Request.Headers[CorrelationConstants.HeaderName].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(correlationId))
        {
            correlationId = $"corr-{Guid.NewGuid():N}"[..21];
        }

        context.Items[CorrelationConstants.HeaderName] = correlationId;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[CorrelationConstants.HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        using (LogContext.PushProperty(CorrelationConstants.LogPropertyName, correlationId))
        {
            await next(context);
        }
    }
}

public static class HttpContextCorrelationExtensions
{
    public static string GetCorrelationId(this HttpContext context)
    {
        if (context.Items.TryGetValue(CorrelationConstants.HeaderName, out var value) &&
            value is string s &&
            !string.IsNullOrWhiteSpace(s))
        {
            return s;
        }

        return $"corr-{Guid.NewGuid():N}"[..21];
    }
}
