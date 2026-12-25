import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  BookingDetail,
  EventItem,
  PaymentMethodLabel,
  PolicyDocType,
  UserAccount,
} from '../types';
import {
  ORDER_SERVICE_FEE_VND,
  buildChildTicketCodes,
  formatCurrencyVnd,
  formatEventTimeRange,
  getUnifiedOrderCode,
  isValidEmail,
  isValidVietnamPhone,
  normalizeVietnamPhone,
} from '../utils/formatters';
import { StatusBadge } from './StatusBadge';
import { TicketQrBlock } from './TicketQrBlock';

export interface CheckoutFormSubmission {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: PaymentMethodLabel;
}

interface CheckoutPanelProps {
  event: EventItem;
  quantity: number;
  defaultUser: UserAccount;
  isRealAuthenticated: boolean;
  demoMode: boolean;
  activeBooking: BookingDetail | null;
  isSubmitting: boolean;
  submitError: string | null;
  onBackToQuantity?: () => void;
  onConfirmCheckout: (form: CheckoutFormSubmission) => void;
  onOpenPolicy: (doc: PolicyDocType) => void;
  onGoToMyTickets: () => void;
  onNotify?: (tone: 'info' | 'success' | 'error', title: string, message: string) => void;
}

const PAYMENT_METHODS: {
  id: PaymentMethodLabel;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'Chuyển khoản QR',
    label: 'Chuyển khoản QR ngân hàng (Mô phỏng)',
    desc: 'Ghi nhận hình thức chuyển khoản QR trên đơn đặt vé mô phỏng',
    icon: <QrCode className="w-5 h-5 text-emerald-600" />,
  },
  {
    id: 'Thẻ ngân hàng',
    label: 'Thẻ ngân hàng nội địa / Quốc tế (Mô phỏng)',
    desc: 'Ghi nhận hình thức thẻ NAPAS / Visa / Mastercard mô phỏng',
    icon: <CreditCard className="w-5 h-5 text-indigo-600" />,
  },
  {
    id: 'Ví điện tử',
    label: 'Ví điện tử (Mô phỏng)',
    desc: 'Ghi nhận hình thức thanh toán qua ví điện tử mô phỏng',
    icon: <Wallet className="w-5 h-5 text-rose-600" />,
  },
];

export const CheckoutPanel: React.FC<CheckoutPanelProps> = ({
  event,
  quantity,
  defaultUser,
  isRealAuthenticated,
  demoMode,
  activeBooking,
  isSubmitting,
  submitError,
  onBackToQuantity,
  onConfirmCheckout,
  onOpenPolicy,
  onGoToMyTickets,
  onNotify,
}) => {
  const [customerName, setCustomerName] = useState(
    isRealAuthenticated ? defaultUser.fullName : ''
  );
  const [customerEmail, setCustomerEmail] = useState(
    isRealAuthenticated ? defaultUser.email : ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    isRealAuthenticated ? defaultUser.phone : ''
  );
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodLabel>('Chuyển khoản QR');
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [touched, setTouched] = useState<{
    name?: boolean;
    email?: boolean;
    phone?: boolean;
  }>({});

  useEffect(() => {
    if (isRealAuthenticated) {
      setCustomerName((prev) => prev || defaultUser.fullName);
      setCustomerEmail((prev) => prev || defaultUser.email);
      setCustomerPhone((prev) => prev || defaultUser.phone);
    }
  }, [defaultUser, isRealAuthenticated]);

  const ticketSubtotal = event.priceVnd * quantity;
  const serviceFee = ORDER_SERVICE_FEE_VND;
  const finalTotal = ticketSubtotal + serviceFee;

  // Điểm 7: Tính toán trực tiếp tính hợp lệ để vô hiệu hóa/kích hoạt nút xác nhận 2 chiều
  const nameError =
    !customerName.trim() || customerName.trim().length < 2
      ? 'Vui lòng nhập họ và tên người nhận vé (tối thiểu 2 ký tự).'
      : undefined;

  const emailError = !customerEmail.trim()
    ? 'Vui lòng nhập địa chỉ email nhận vé.'
    : !isValidEmail(customerEmail)
    ? 'Địa chỉ email không đúng định dạng (ví dụ: tenban@email.com).'
    : undefined;

  const phoneError = !customerPhone.trim()
    ? 'Vui lòng nhập số điện thoại liên hệ.'
    : !isValidVietnamPhone(customerPhone)
    ? 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ +84 901 234 499 hoặc 0901 234 499).'
    : undefined;

  const isBuyerInfoValid = !nameError && !emailError && !phoneError;
  const canSubmit = isBuyerInfoValid && agreedTerms && !isSubmitting;

  // Màn hình kết quả sau khi đã gửi POST /bookings
  if (activeBooking) {
    const orderCode = getUnifiedOrderCode(activeBooking);
    const childCodes = buildChildTicketCodes(orderCode, activeBooking.quantity);
    const holderDisplay =
      activeBooking.customerName ||
      (isRealAuthenticated ? defaultUser.fullName : 'Khách mua vé');
    const recordedFee =
      activeBooking.serviceFeeVnd > 0
        ? activeBooking.serviceFeeVnd
        : ORDER_SERVICE_FEE_VND;

    return (
      <div className="space-y-5">
        {activeBooking.status === 'Pending' && (
          <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/80 p-6 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 flex items-center justify-center">
              <Loader2 className="w-6 h-6 text-amber-600 animate-spin" />
            </div>
            <StatusBadge status="Pending" />
            <p className="text-sm sm:text-base text-amber-950 font-bold leading-relaxed max-w-md mx-auto">
              Đã nhận yêu cầu đặt vé — đang xử lý. Hệ thống sẽ xác nhận trong ít phút, bạn không cần tải lại trang.
            </p>
            <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-amber-950 bg-white px-4 py-2 rounded-xl border border-amber-200">
              <span>
                Mã đơn: <strong className="font-mono">{orderCode}</strong>
              </span>
              <span>·</span>
              <span>{activeBooking.quantity} vé</span>
            </div>
          </div>
        )}

        {/* Điểm 2 & Điểm 6: Panel thành công hiển thị ĐẦY ĐỦ không cắt chữ, co giãn mượt trên mobile 360px */}
        {activeBooking.status === 'Confirmed' && (
          <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/80 p-4 sm:p-6 space-y-5 shadow-sm">
            <div className="flex items-start justify-between flex-wrap gap-2 border-b border-dashed border-emerald-200 pb-3.5">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                  Đặt vé thành công · Thanh toán mô phỏng
                </p>
                <p className="text-base sm:text-lg font-extrabold text-slate-900 font-mono">
                  Mã đơn: {orderCode}
                </p>
              </div>
              <StatusBadge status="Confirmed" />
            </div>

            {/* Danh sách thông tin Nhãn – Giá trị đầy đủ, xuống dòng tự nhiên, 0% ellipsis/truncate */}
            <div className="bg-white/95 rounded-2xl border border-emerald-100 divide-y divide-slate-100 text-xs sm:text-sm">
              <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                <span className="text-slate-600 font-medium shrink-0">Sự kiện</span>
                <span className="font-bold text-slate-900 sm:text-right break-words">
                  {activeBooking.eventTitle}
                </span>
              </div>

              <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                <span className="text-slate-600 font-medium shrink-0">Thời gian & Địa điểm</span>
                <span className="font-semibold text-slate-800 sm:text-right break-words">
                  {formatEventTimeRange(activeBooking.eventDate, activeBooking.endDate)} ·{' '}
                  {activeBooking.venue}
                </span>
              </div>

              <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                <span className="text-slate-600 font-medium shrink-0">Người nhận vé</span>
                <span className="font-bold text-slate-900 sm:text-right break-words">
                  {holderDisplay}
                </span>
              </div>

              {activeBooking.customerEmail && (
                <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                  <span className="text-slate-600 font-medium shrink-0">Email nhận vé</span>
                  <span className="font-semibold text-slate-800 sm:text-right break-words">
                    {activeBooking.customerEmail}
                  </span>
                </div>
              )}

              {activeBooking.customerPhone && (
                <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                  <span className="text-slate-600 font-medium shrink-0">Số điện thoại</span>
                  <span className="font-semibold text-slate-800 sm:text-right font-mono">
                    {activeBooking.customerPhone}
                  </span>
                </div>
              )}

              <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                <span className="text-slate-600 font-medium shrink-0">
                  Phương thức thanh toán
                </span>
                <span className="font-bold text-slate-900 sm:text-right break-words">
                  {activeBooking.paymentMethod || 'Chuyển khoản QR'} (Mô phỏng — không thu tiền thật)
                </span>
              </div>

              {activeBooking.quantity > 1 && (
                <div className="p-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                  <span className="text-slate-600 font-medium shrink-0">Danh sách mã vé</span>
                  <span className="font-mono font-semibold text-slate-800 sm:text-right break-words">
                    {childCodes.join(', ')}
                  </span>
                </div>
              )}

              <div className="p-3.5 space-y-1.5 bg-emerald-50/40">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Tiền vé ({activeBooking.quantity} ×{' '}
                    {formatCurrencyVnd(activeBooking.unitPriceVnd)})
                  </span>
                  <span className="font-semibold text-slate-800 whitespace-nowrap">
                    {formatCurrencyVnd(
                      activeBooking.unitPriceVnd * activeBooking.quantity
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>Phí dịch vụ (theo đơn)</span>
                  <span className="font-semibold text-slate-800 whitespace-nowrap">
                    {formatCurrencyVnd(recordedFee)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-emerald-200/70 flex items-baseline justify-between gap-2">
                  <span className="font-extrabold text-slate-900">
                    Tổng cộng ({activeBooking.quantity} vé)
                  </span>
                  <span className="text-lg font-extrabold text-emerald-700 whitespace-nowrap">
                    {formatCurrencyVnd(activeBooking.totalAmountVnd)}
                  </span>
                </div>
              </div>
            </div>

            {/* Khu vực Mã QR riêng rộng rãi bên dưới để không chèn ép cột chữ */}
            <div className="bg-white rounded-2xl border border-emerald-100 p-4">
              <TicketQrBlock
                booking={activeBooking}
                holderName={holderDisplay}
                compact
                onNotify={onNotify}
              />
            </div>
          </div>
        )}

        {activeBooking.status === 'Rejected' && (
          <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/80 p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <StatusBadge status="Rejected" />
              <span className="text-xs font-mono text-rose-800 font-bold">
                Mã đơn: {orderCode}
              </span>
            </div>
            <div className="bg-white rounded-xl p-4 border border-rose-200 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-rose-900">Lý do từ chối yêu cầu:</p>
                <p className="text-sm font-bold text-rose-700 mt-0.5 break-words">
                  {activeBooking.failureReason ||
                    'Sự kiện không đủ số lượng vé còn lại để đáp ứng yêu cầu này.'}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onGoToMyTickets}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            Xem trong Vé của tôi
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, phone: true });
    if (!canSubmit) return;

    const normalizedPhone = normalizeVietnamPhone(customerPhone);
    setCustomerPhone(normalizedPhone);
    onConfirmCheckout({
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerPhone: normalizedPhone,
      paymentMethod,
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {onBackToQuantity && (
        <button
          type="button"
          onClick={onBackToQuantity}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-emerald-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg px-1 py-0.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại chỉnh số lượng vé
        </button>
      )}

      {/* 1. Tóm tắt đơn đặt vé (Điểm 8c: Ghi rõ Phí dịch vụ theo đơn: 15.000 ₫) */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">Tóm tắt đơn đặt vé</h3>
          {demoMode && !isRealAuthenticated && (
            <button
              type="button"
              onClick={() => {
                setCustomerName(defaultUser.fullName || 'Nguyễn Văn An');
                setCustomerEmail(defaultUser.email || 'an.nguyen@veviet.vn');
                setCustomerPhone(defaultUser.phone || '0912345678');
              }}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline"
            >
              Điền nhanh mẫu Demo
            </button>
          )}
        </div>

        <div className="space-y-1 text-xs sm:text-sm text-slate-700">
          <p className="font-bold text-slate-900 break-words">{event.title}</p>
          <p className="flex items-center gap-1.5 text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{formatEventTimeRange(event.eventDate, event.endDate)}</span>
          </p>
          <p className="flex items-center gap-1.5 text-slate-700">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="break-words">
              {event.venue} ({event.city})
            </span>
          </p>
        </div>

        <div className="pt-2.5 border-t border-slate-200/80 space-y-1.5 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-2 text-slate-700">
            <span>
              Tiền vé ({quantity} × {formatCurrencyVnd(event.priceVnd)})
            </span>
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              {formatCurrencyVnd(ticketSubtotal)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-slate-700">
            <span>Phí dịch vụ (theo đơn)</span>
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              {formatCurrencyVnd(serviceFee)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-slate-300">
            <span className="font-extrabold text-slate-900">Tổng tiền cuối cùng</span>
            <span className="text-lg font-extrabold text-emerald-700 whitespace-nowrap">
              {formatCurrencyVnd(finalTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Thông tin người nhận vé */}
      <div className="space-y-3.5">
        <h3 className="text-sm font-extrabold text-slate-900">Thông tin người nhận vé</h3>

        <div>
          <label
            htmlFor="checkout-fullname"
            className="block text-xs font-bold text-slate-700 mb-1"
          >
            Họ và tên <span className="text-rose-600">*</span>
          </label>
          <input
            id="checkout-fullname"
            type="text"
            value={customerName}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Ví dụ: Nguyễn Hoàng Phương Anh"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
              touched.name && nameError
                ? 'border-rose-400 focus:ring-rose-500/30 bg-rose-50/30'
                : 'border-slate-300 focus:ring-emerald-600/30 focus:border-emerald-600 bg-white'
            }`}
          />
          {touched.name && nameError && (
            <p className="mt-1 text-xs font-semibold text-rose-600">{nameError}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="checkout-email"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Email nhận vé <span className="text-rose-600">*</span>
            </label>
            <input
              id="checkout-email"
              type="email"
              value={customerEmail}
              onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="tenban@email.com"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                touched.email && emailError
                  ? 'border-rose-400 focus:ring-rose-500/30 bg-rose-50/30'
                  : 'border-slate-300 focus:ring-emerald-600/30 focus:border-emerald-600 bg-white'
              }`}
            />
            {touched.email && emailError && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{emailError}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="checkout-phone"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Số điện thoại <span className="text-rose-600">*</span>
            </label>
            <input
              id="checkout-phone"
              type="tel"
              value={customerPhone}
              onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0901 234 499 hoặc +84 901 234 499"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                touched.phone && phoneError
                  ? 'border-rose-400 focus:ring-rose-500/30 bg-rose-50/30'
                  : 'border-slate-300 focus:ring-emerald-600/30 focus:border-emerald-600 bg-white'
              }`}
            />
            {touched.phone && phoneError && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{phoneError}</p>
            )}
          </div>
        </div>
      </div>

      {/* 3. Phương thức thanh toán mô phỏng (Điểm 4 — Hướng A nhất quán toàn hệ thống) */}
      <fieldset className="space-y-2.5">
        <legend className="text-sm font-extrabold text-slate-900">
          Phương thức thanh toán
        </legend>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-950">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">Thanh toán mô phỏng — không thu tiền thật</p>
            <p className="text-amber-900 mt-0.5 leading-relaxed">
              Hệ thống chỉ ghi nhận hình thức thanh toán bạn chọn vào đơn đặt vé để mô phỏng quy trình xác nhận vé, hoàn toàn không kết nối ngân hàng hay trừ tiền thật.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {PAYMENT_METHODS.map((pm) => {
            const selected = paymentMethod === pm.id;
            return (
              <label
                key={pm.id}
                className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  selected
                    ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={pm.id}
                  checked={selected}
                  onChange={() => setPaymentMethod(pm.id)}
                  className="mt-1 text-emerald-600 focus:ring-emerald-600"
                />
                <div className="mt-0.5 shrink-0">{pm.icon}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 break-words">{pm.label}</p>
                  <p className="text-xs text-slate-600">{pm.desc}</p>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* 4. Checkbox điều khoản & chính sách hủy vé */}
      <div>
        <label
          htmlFor="checkout-terms"
          className="flex items-start gap-2.5 cursor-pointer select-none"
        >
          <input
            id="checkout-terms"
            type="checkbox"
            checked={agreedTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
            className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          <span className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            Tôi đã kiểm tra thông tin đơn vé và đồng ý với{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onOpenPolicy('terms');
              }}
              className="font-bold text-emerald-700 hover:underline"
            >
              Điều khoản sử dụng
            </button>{' '}
            cùng{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onOpenPolicy('refund');
              }}
              className="font-bold text-emerald-700 hover:underline"
            >
              Chính sách hủy vé
            </button>{' '}
            của VéViệt.
          </span>
        </label>
      </div>

      {submitError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 font-medium flex items-start gap-2">
          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {/* 5. Điểm 7: Nút xác nhận bị vô hiệu hóa khi chưa tích điều khoản hoặc form chưa hợp lệ + gợi ý ngay dưới nút */}
      <div className="space-y-2 pt-1">
        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:from-slate-200 disabled:to-slate-200 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed text-white font-extrabold text-base shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Đang gửi yêu cầu đặt vé…
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              Xác nhận đặt vé · {formatCurrencyVnd(finalTotal)}
            </>
          )}
        </button>

        {!canSubmit && !isSubmitting ? (
          <p className="text-xs font-semibold text-amber-800 text-center">
            {!isBuyerInfoValid
              ? 'Điền đầy đủ họ tên, email và số điện thoại 10 số hợp lệ để tiếp tục.'
              : 'Tích đồng ý điều khoản ở trên để tiếp tục xác nhận đặt vé.'}
          </p>
        ) : (
          <p className="text-xs text-slate-600 flex items-center justify-center gap-1.5 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Đơn đặt vé mô phỏng được bảo vệ chống tạo trùng đơn.
          </p>
        )}
      </div>
    </form>
  );
};
