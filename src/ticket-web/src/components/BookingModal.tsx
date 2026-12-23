import React, { useEffect, useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Copy,
  Check,
  ArrowRight,
  Ticket,
} from 'lucide-react';
import { BookingDetail, EventItem, UserAccount } from '../types';
import { EventCoverArt } from './EventCoverArt';
import { StatusBadge } from './StatusBadge';
import {
  formatCurrencyVnd,
  formatEventDateTime,
  formatShortCode,
  generateTransactionKey,
} from '../utils/formatters';

interface BookingModalProps {
  event: EventItem | null;
  currentUser: UserAccount;
  activeBooking: BookingDetail | null;
  isSubmitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onSubmitBooking: (eventId: string, quantity: number, transactionKey: string) => void;
  onGoToMyTickets: () => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  event,
  currentUser,
  activeBooking,
  isSubmitting,
  submitError,
  onClose,
  onSubmitBooking,
  onGoToMyTickets,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [transactionKey, setTransactionKey] = useState(() => generateTransactionKey('datve'));
  const [copiedTrace, setCopiedTrace] = useState(false);

  useEffect(() => {
    if (event) {
      setQuantity(1);
      setTransactionKey(generateTransactionKey('datve'));
      setCopiedTrace(false);
    }
  }, [event?.id]);

  if (!event) return null;

  const maxAllowed = Math.max(1, Math.min(10, event.remainingTickets));
  const totalAmount = event.priceVnd * quantity;

  const handleAdjustQuantity = (delta: number) => {
    setQuantity((prev) => {
      const next = Math.min(maxAllowed, Math.max(1, prev + delta));
      if (next !== prev) {
        setTransactionKey(generateTransactionKey('datve'));
      }
      return next;
    });
  };

  const handleCopyTrace = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTrace(true);
      setTimeout(() => setCopiedTrace(false), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt chặn quyền sao chép
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Nút đóng */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="overflow-y-auto">
          <EventCoverArt
            accentTheme={event.accentTheme}
            category={event.category}
            remainingTickets={event.remainingTickets}
          />

          <div className="p-6 space-y-5">
            {/* Thông tin chi tiết sự kiện */}
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                {event.title}
              </h2>
              <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                  {formatEventDateTime(event.eventDate)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                  {event.venue}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                {event.description}
              </p>
            </div>

            {/* Trạng thái sau khi đã bấm gửi yêu cầu đặt vé */}
            {activeBooking ? (
              <div className="space-y-4">
                {activeBooking.status === 'Pending' && (
                  <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-5 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-amber-600 animate-spin" />
                    </div>
                    <StatusBadge status="Pending" />
                    <p className="text-sm text-amber-900 font-medium">
                      Hệ thống đang xác thực thanh toán và giữ chỗ vé cho bạn...
                    </p>
                    <p className="text-xs text-amber-700">
                      Mã đơn vé: <span className="font-mono font-bold">#{formatShortCode(activeBooking.bookingId)}</span> · Người đặt:{' '}
                      <span className="font-semibold">{currentUser.fullName}</span>
                    </p>
                  </div>
                )}

                {activeBooking.status === 'Confirmed' && (
                  <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-5 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-dashed border-emerald-200 pb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                          <Ticket className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                            Vé điện tử chính thức
                          </p>
                          <p className="text-sm font-bold text-slate-900">
                            Mã đơn #{formatShortCode(activeBooking.bookingId)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status="Confirmed" size="sm" />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="bg-white/80 p-3 rounded-xl border border-emerald-100">
                        <p className="text-xs text-slate-500">Người sở hữu vé</p>
                        <p className="font-bold text-slate-900 mt-0.5">{currentUser.fullName}</p>
                      </div>
                      <div className="bg-white/80 p-3 rounded-xl border border-emerald-100">
                        <p className="text-xs text-slate-500">Số lượng vé</p>
                        <p className="font-bold text-slate-900 mt-0.5">{activeBooking.quantity} vé</p>
                      </div>
                      <div className="bg-white/80 p-3 rounded-xl border border-emerald-100 col-span-2 flex items-center justify-between">
                        <span className="text-xs text-slate-500">Tổng thanh toán</span>
                        <span className="text-lg font-extrabold text-emerald-700">
                          {formatCurrencyVnd(activeBooking.totalAmountVnd)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <span>Mã truy vết: {activeBooking.correlationId}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyTrace(activeBooking.correlationId)}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
                      >
                        {copiedTrace ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Đã sao chép
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Sao chép mã truy vết
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {activeBooking.status === 'Rejected' && (
                  <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/80 p-5 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <StatusBadge status="Rejected" />
                      <span className="text-xs font-mono text-rose-700 font-semibold">
                        Mã đơn #{formatShortCode(activeBooking.bookingId)}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-3.5 border border-rose-200 flex items-start gap-2.5">
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-rose-800">Lý do không thành công:</p>
                        <p className="text-sm font-bold text-rose-700 mt-0.5">
                          {activeBooking.failureReason || 'Yêu cầu đặt vé không đáp ứng điều kiện xác nhận.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onGoToMyTickets}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-all"
                  >
                    Xem trong Vé của tôi
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              /* Biểu mẫu chọn số lượng & đặt vé */
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div>
                    <p className="text-xs text-slate-500 font-medium">Giá vé niêm yết</p>
                    <p className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {formatCurrencyVnd(event.priceVnd)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 font-medium">Số vé còn lại thực tế</p>
                    <p
                      className={`text-lg font-extrabold mt-0.5 ${
                        event.remainingTickets <= 0
                          ? 'text-rose-600'
                          : event.remainingTickets <= 5
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      Còn {event.remainingTickets} / {event.totalTickets} vé
                    </p>
                  </div>
                </div>

                {event.remainingTickets > 0 ? (
                  <>
                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-white">
                      <div>
                        <p className="text-sm font-bold text-slate-900">Chọn số lượng vé</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Đặt cho tài khoản: <span className="font-semibold text-slate-700">{currentUser.fullName}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleAdjustQuantity(-1)}
                          disabled={quantity <= 1 || isSubmitting}
                          aria-label="Giảm số lượng"
                          className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center text-lg font-extrabold text-slate-900">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustQuantity(1)}
                          disabled={quantity >= maxAllowed || isSubmitting}
                          aria-label="Tăng số lượng"
                          className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200">
                      <span className="text-sm font-bold text-emerald-950">Tổng thanh toán</span>
                      <span className="text-2xl font-extrabold text-emerald-700">
                        {formatCurrencyVnd(totalAmount)}
                      </span>
                    </div>

                    {submitError && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 font-medium flex items-start gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Tự động bảo vệ chống tạo đơn trùng khi bấm đúp hoặc mạng chập chờn.
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onSubmitBooking(event.id, quantity, transactionKey)}
                      className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 text-white font-bold text-base shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Đang gửi yêu cầu đặt vé...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-5 h-5" />
                          Xác nhận đặt vé · {formatCurrencyVnd(totalAmount)}
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="p-5 rounded-2xl bg-slate-100 border border-slate-200 text-center space-y-2">
                    <p className="text-base font-bold text-slate-800">
                      Sự kiện này hiện đã bán hết toàn bộ vé
                    </p>
                    <p className="text-xs text-slate-500">
                      Vui lòng khám phá các sự kiện hấp dẫn khác đang mở bán trên VéViệt.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
