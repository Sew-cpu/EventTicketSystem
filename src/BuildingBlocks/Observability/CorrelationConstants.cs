namespace BuildingBlocks.Observability;

public static class CorrelationConstants
{
    public const string HeaderName = "X-Correlation-Id";
    public const string GrpcMetadataKey = "x-correlation-id";
    public const string LogPropertyName = "CorrelationId";
}
