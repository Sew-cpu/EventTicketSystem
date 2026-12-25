import React, { useMemo, useState } from 'react';
import {
  RefreshCw,
  Calendar,
  MapPin,
  Copy,
  Check,
  Ticket,
  AlertCircle,
  Compass,
  Ban,
  Loader2,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { BookingDetail, UserAccount } from '../types';
import { StatusBadge } from './StatusBadge';
import { TicketQrBlock } from './TicketQrBlock';
import { fetchBookingById } from '../services/api';
import {
  ORDER_SERVICE_FEE_VND,
  buildChildTicketCodes,
  formatCurrencyVnd,
  formatEventTimeRange,
  formatFullTimestamp,
  getUnifiedOrderCode,
} from '../utils/formatters';

interface MyTicketsViewProps {
  currentUser: UserAccount;
  isRealAuthenticated: boolean;
  demoMode: boolean;
  bookings: BookingDetail[];
  isLoading: boolean;
  onRefresh: () => void;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onExploreEvents: () => void;
  onOpenEventDetail: (eventId: string) => void;
}

type TimeFilterTab = 'all' | 'upcoming' | 'past';

export const MyTicketsView: React.FC<MyTicketsViewProps> = ({
  currentUser,
  isRealAuthenticated,
  demoMode,
  bookings,
  isLoading,
  onRefresh,
  onCancelBooking,
  onExploreEvents,
  onOpenEventDetail,
}) => {
  const [timeFilter, setTimeFilter] = useState<TimeFilterTab>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmCancelBooking, setConfirmCancelBooking] =
    useState<BookingDetail | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Điểm 6: Hỗ trợ tra cứu trực tiếp theo Mã đơn (VV-...)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState<BookingDetail | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const filteredBookings = useMemo(() => {
    const nowMs = Date.now();
    return bookings.filter((b) => {
      const eventMs = new Date(b.eventDate).getTime();
      if (timeFilter === 'upcoming') return eventMs >= nowMs;
      if (timeFilter === 'past') return eventMs < nowMs;
      return true;
    });
  }, [bookings, timeFilter]);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setIsLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const found = await fetchBookingById(lookupCode.trim());
      setLookupResult(found);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Không tìm thấy đơn đặt vé khớp với mã đã nhập.'
      );
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleCopyTrace = async (bookingId: string, correlationId: string) => {
    try {
      await navigator.clipboard.writeText(correlationId);
      setCopiedId(bookingId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Bỏ qua nếu không được phép
    }
  };

  const handleConfirmCancel = async () => {
    if (!confirmCancelBooking) return;
    setIsCancelling(true);
    try {
      await onCancelBooking(confirmCancelBooking.bookingId);
      if (lookupResult?.bookingId === confirmCancelBooking.bookingId) {
        const refreshed = await fetchBookingById(confirmCancelBooking.bookingId);
        setLookupResult(refreshed);
      }
      setConfirmCancelBooking(null);
    } finally {
      setIsCancelling(false);
    }
  };

  const renderTicketCard = (b: BookingDetail, highlightLookup = false) => {
    const orderCode = getUnifiedOrderCode(b);
    const childCodes = buildChildTicketCodes(orderCode, b.quantity);
    const holderDisplay =
      b.customerName ||
      (isRealAuthenticated ? currentUser.fullName : 'Khách mua vé');
    const recordedFee =
      b.serviceFeeVnd > 0 ? b.serviceFeeVnd : ORDER_SERVICE_FEE_VND;

    return (
      <article
        key={`${highlightLookup ? 'lookup-' : ''}${b.bookingId}`}
        className={`bg-white rounded-3xl border shadow-sm hover:shadow-md transition-shadow overflow-hidden ${
          highlightLookup
            ? 'border-emerald-400 ring-2 ring-emerald-500/15'
            : 'border-slate-200'
        }`}
      >
        <div className="flex flex-col lg:flex-row">
          {/* Phần thân trái của vé */}
          <div className="flex-1 p-6 space-y-4">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-mono">
                    Mã đơn: {orderCode}
                  </span>
                  {b.category && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800">
                      {b.category}
                    </span>
                  )}
                  {b.paymentMethod && (
                    <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      {b.paymentMethod} (Mô phỏng)
                    </span>
                  )}
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 pt-0.5">
                  <a
                    href={`/events/${b.eventId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenEventDetail(b.eventId);
                    }}
                    className="hover:text-emerald-700 inline-flex items-center gap-1.5 break-words"
                  >
                    {b.eventTitle || 'Sự kiện trên VéViệt'}
                    <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
                  </a>
                </h3>
              </div>

              <StatusBadge status={b.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{formatEventTimeRange(b.eventDate, b.endDate)}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="break-words">{b.venue}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs sm:text-sm">
              <div>
                <p className="text-xs text-slate-600">Người nhận vé</p>
                <p className="font-bold text-slate-900 break-words">{holderDisplay}</p>
                {(b.customerEmail || b.customerPhone) && (
                  <p className="text-xs text-slate-600 break-all mt-0.5">
                    {[b.customerEmail, b.customerPhone].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-600">Số lượng</p>
                <p className="font-bold text-slate-900">{b.quantity} vé</p>
                {b.quantity > 1 && (
                  <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                    {childCodes[0]} → {childCodes[childCodes.length - 1]}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-600">
                  Tổng đơn mô phỏng (gồm {formatCurrencyVnd(recordedFee)} phí đơn)
                </p>
                <p
                  className={`text-base font-extrabold ${
                    b.status === 'Rejected' || b.status === 'Cancelled'
                      ? 'text-slate-400 line-through'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatCurrencyVnd(b.totalAmountVnd)}
                </p>
              </div>
            </div>

            {b.status === 'Pending' && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-950 font-medium">
                Đã nhận yêu cầu đặt vé — đang xử lý. Hệ thống sẽ xác nhận trong ít phút, bạn không cần tải lại trang.
              </div>
            )}

            {b.status === 'Rejected' && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <span className="font-bold text-rose-900">Lý do từ chối: </span>
                  <span className="text-rose-700 font-medium">
                    {b.failureReason || 'Sự kiện không đủ số lượng vé còn lại.'}
                  </span>
                </div>
              </div>
            )}

            {b.status === 'Cancelled' && (
              <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3 text-xs text-slate-700 font-medium">
                Đơn đặt vé mô phỏng đã được hủy và hoàn trả lại số lượng vé về sự kiện.
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-600">
              <span>Đặt lúc: {formatFullTimestamp(b.createdAt)}</span>

              <div className="flex items-center gap-2 flex-wrap">
                {demoMode && (
                  <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg text-amber-950">
                    <span className="font-mono text-[11px]">
                      Correlation ID: {b.correlationId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyTrace(b.bookingId, b.correlationId)}
                      aria-label="Sao chép Correlation ID"
                      className="font-bold hover:text-emerald-700 inline-flex items-center gap-0.5"
                    >
                      {copiedId === b.bookingId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {b.canCancel && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancelBooking(b)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Hủy đơn vé
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Cuống vé bên phải: Hiện Mã QR thật cho vé Đã xác nhận */}
          <div className="lg:w-64 bg-slate-50/90 border-t lg:border-t-0 lg:border-l border-dashed border-slate-300 p-6 flex flex-col items-center justify-center">
            {b.status === 'Confirmed' ? (
              <TicketQrBlock booking={b} holderName={holderDisplay} />
            ) : (
              <div className="text-center space-y-1.5 py-4">
                <p className="text-xs text-slate-600 font-medium">Mã đơn</p>
                <p className="text-base font-mono font-extrabold text-slate-800">
                  {orderCode}
                </p>
                <p className="text-xs text-slate-600 max-w-[190px]">
                  {b.status === 'Pending'
                    ? 'Mã QR sẽ hiển thị tự động ngay khi đơn được xác nhận.'
                    : 'Đơn vé này không có mã QR hiệu lực.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Đầu trang Vé của tôi + Ô tra cứu mã đơn */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <Ticket className="w-3.5 h-3.5" />
              Quản lý vé điện tử
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
              {isRealAuthenticated
                ? `Vé của ${currentUser.fullName}`
                : demoMode
                ? `Vé của ${currentUser.fullName} (Tài khoản demo)`
                : 'Vé của tôi'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Xuất trình mã QR tại cổng sự kiện, tải ảnh vé PNG hoặc tra cứu nhanh bất kỳ đơn nào bằng mã đơn.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'upcoming', label: 'Sắp tới' },
                  { id: 'past', label: 'Đã qua' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTimeFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    timeFilter === tab.id
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-600' : ''}`}
              />
              Làm mới
            </button>
          </div>
        </div>

        {/* Điểm 6: Ô tra cứu đơn theo Mã đơn hiển thị (VV-YYMM-XXXXXX) */}
        <form
          onSubmit={handleLookupSubmit}
          className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <label htmlFor="ticket-code-lookup" className="sr-only">
              Nhập mã đơn đặt vé để tra cứu
            </label>
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="ticket-code-lookup"
              type="text"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder="Tra cứu theo mã đơn (ví dụ: VV-2612-XXXXXX)…"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {lookupCode && (
              <button
                type="button"
                onClick={() => {
                  setLookupCode('');
                  setLookupResult(null);
                  setLookupError(null);
                }}
                aria-label="Xóa mã tra cứu"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isLookingUp || !lookupCode.trim()}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {isLookingUp && <Loader2 className="w-4 h-4 animate-spin" />}
            Tra cứu mã đơn
          </button>
        </form>

        {lookupError && (
          <p className="text-xs font-semibold text-rose-600">{lookupError}</p>
        )}
      </div>

      {/* Kết quả tra cứu mã đơn trực tiếp */}
      {lookupResult && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              Kết quả tra cứu mã đơn {getUnifiedOrderCode(lookupResult)}
            </p>
            <button
              type="button"
              onClick={() => setLookupResult(null)}
              className="text-xs font-bold text-slate-600 hover:text-slate-900"
            >
              Đóng kết quả tra cứu
            </button>
          </div>
          {renderTicketCard(lookupResult, true)}
        </div>
      )}

      {/* Danh sách thẻ vé của người dùng hiện tại */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Ticket className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              {bookings.length === 0
                ? 'Bạn chưa có vé sự kiện nào trong phiên này'
                : 'Không có vé nào trong mục lọc này'}
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Hãy chọn một sự kiện yêu thích và đặt vé ngay để nhận vé điện tử kèm mã QR chính thức.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreEvents}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md shadow-emerald-600/20 transition-all"
          >
            <Compass className="w-4 h-4" />
            Khám phá sự kiện
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredBookings.map((b) => renderTicketCard(b))}
        </div>
      )}

      {/* Điểm 4: Hộp thoại xác nhận hủy vé khớp Hướng A (Đơn thanh toán mô phỏng — không thu tiền thật) */}
      {confirmCancelBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => {
            if (!isCancelling) setConfirmCancelBooking(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-ticket-dialog-title"
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="cancel-ticket-dialog-title"
              className="text-lg font-extrabold text-slate-900"
            >
              Xác nhận hủy đơn đặt vé mô phỏng?
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              Bạn sắp hủy đơn mã{' '}
              <strong className="font-mono">
                {getUnifiedOrderCode(confirmCancelBooking)}
              </strong>{' '}
              ({confirmCancelBooking.quantity} vé) của sự kiện{' '}
              <strong>{confirmCancelBooking.eventTitle}</strong>.
            </p>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 font-medium leading-relaxed">
              Đơn đặt vé mô phỏng (không phát sinh thu tiền thật) sẽ được hủy và hoàn trả lại đúng{' '}
              <strong>{confirmCancelBooking.quantity} vé</strong> vào quỹ vé sự kiện ngay lập tức.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setConfirmCancelBooking(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
              >
                Giữ lại vé
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2"
              >
                {isCancelling && <Loader2 className="w-4 h-4 animate-spin" />}
                Xác nhận hủy đơn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
