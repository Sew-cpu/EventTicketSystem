using BuildingBlocks.Grpc.Payment;
using BuildingBlocks.Observability;
using Grpc.Core;
using Serilog.Context;

namespace Payment.Grpc.Services;

public sealed class PaymentValidatorGrpcService(ILogger<PaymentValidatorGrpcService> logger)
    : PaymentValidator.PaymentValidatorBase
{
    public override async Task<ValidatePaymentReply> ValidatePayment(
        ValidatePaymentRequest request,
        ServerCallContext context)
    {
        var correlationId = context.RequestHeaders
            .FirstOrDefault(h => string.Equals(h.Key, CorrelationConstants.GrpcMetadataKey, StringComparison.OrdinalIgnoreCase))
            ?.Value ?? $"corr-{Guid.NewGuid():N}"[..21];

        using (LogContext.PushProperty(CorrelationConstants.LogPropertyName, correlationId))
        {
            logger.LogInformation(
                "Validating payment for Booking {BookingId}, User {UserId}, Qty {Quantity}, Amount {AmountVnd} VND",
                request.BookingId,
                request.UserId,
                request.Quantity,
                request.TotalAmountVnd);

            if (string.IsNullOrWhiteSpace(request.BookingId) || request.Quantity <= 0)
            {
                logger.LogWarning("Rejected invalid payment payload for Booking {BookingId}", request.BookingId);
                throw new RpcException(new Status(
                    StatusCode.InvalidArgument,
                    "Dữ liệu yêu cầu xác thực thanh toán không hợp lệ"));
            }

            // Quy ước kiểm thử lỗi nghiệp vụ gRPC: quantity >= 99 -> trả InvalidArgument
            if (request.Quantity >= 99)
            {
                logger.LogWarning(
                    "Payment rejected due to quantity limit exceeded (Qty={Quantity}) for Booking {BookingId}",
                    request.Quantity,
                    request.BookingId);

                throw new RpcException(new Status(
                    StatusCode.InvalidArgument,
                    "Vượt quá hạn mức số lượng vé thanh toán cho phép"));
            }

            // Mô phỏng độ trễ kiểm tra hạn mức thanh toán nội bộ
            await Task.Delay(80, context.CancellationToken);

            var txRef = $"PAY-{Guid.NewGuid():N}"[..16].ToUpperInvariant();
            logger.LogInformation(
                "Payment approved for Booking {BookingId} with reference {TxRef}",
                request.BookingId,
                txRef);

            return new ValidatePaymentReply
            {
                Approved = true,
                TransactionReference = txRef,
                Message = "Xác thực thanh toán thành công"
            };
        }
    }
}
