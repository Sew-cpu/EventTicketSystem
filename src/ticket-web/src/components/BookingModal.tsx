import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  Minus,
  Plus,
  ExternalLink,
  ArrowRight,
  User,
} from 'lucide-react';
import {
  BookingDetail,
  EventItem,
  PolicyDocType,
  UserAccount,
} from '../types';
import { EventCoverArt } from './EventCoverArt';
import {
  ORDER_SERVICE_FEE_VND,
  formatCurrencyVnd,
  formatEventTimeRange,
  generateTransactionKey,
} from '../utils/formatters';
import { CheckoutFormSubmission, CheckoutPanel } from './CheckoutPanel';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface BookingModalProps {
  event: EventItem | null;
  currentUser: UserAccount;
  isRealAuthenticated: boolean;
  demoMode: boolean;
  activeBooking: BookingDetail | null;
  isSubmitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onOpenFullEventPage: (eventId: string) => void;
  onSubmitBooking: (
    eventId: string,
    quantity: number,
    transactionKey: string,
    checkout: CheckoutFormSubmission
  ) => void;
  onOpenPolicy: (doc: PolicyDocType) => void;
  onGoToMyTickets: () => void;
  onNotify?: (tone: 'info' | 'success' | 'error', title: string, message: string) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  event,
  currentUser,
  isRealAuthenticated,
  demoMode,
  activeBooking,
  isSubmitting,
  submitError,
  onClose,
  onOpenFullEventPage,
  onSubmitBooking,
  onOpenPolicy,
  onGoToMyTickets,
  onNotify,
}) => {
  const [step, setStep] = useState<'overview' | 'checkout'>('overview');
  const [quantity, setQuantity] = useState(1);
  const [transactionKey, setTransactionKey] = useState(() =>
    generateTransactionKey('datve')
  );
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (event) {
      setStep('overview');
      setQuantity(1);
      setTransactionKey(generateTransactionKey('datve'));
    }
  }, [event?.id]);

  // MUST-FIX 6: Focus trap, đóng bằng Esc, focus vào hộp thoại khi mở và trả focus khi đóng
  useAccessibleModal({
    isOpen: Boolean(event),
    onClose: () => {
      if (!isSubmitting) onClose();
    },
    containerRef: modalRef,
    initialFocusRef: closeBtnRef,
    disableEscape: isSubmitting,
  });

  if (!event) return null;

  const isUnavailable = event.remainingTickets <= 0 || event.isPastEvent;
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-sm"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-booking-modal-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Thanh đầu Modal cố định */}
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <span
              className={`px-2.5 py-1 rounded-full ${
                step === 'overview' && !activeBooking
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              1. Chọn vé
            </span>
            <span>→</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                step === 'checkout' || activeBooking
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              2. Thanh toán & Nhận vé
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const id = event.id;
                onClose();
                onOpenFullEventPage(id);
              }}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
            >
              Trang chi tiết
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Đóng hộp thoại đặt vé"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Nội dung cuộn ở giữa */}
        <div className="flex-1 overflow-y-auto">
          {step === 'overview' && !activeBooking ? (
            <div>
              <EventCoverArt
                title={event.title}
                venue={event.venue}
                city={event.city}
                imageUrl={event.imageUrl}
                accentTheme={event.accentTheme}
                category={event.category}
                remainingTickets={event.remainingTickets}
                isPastEvent={event.isPastEvent}
                aspectClass="h-44 sm:h-52"
              />

              <div className="p-5 sm:p-6 space-y-4">
                <div>
                  <h2
                    id="quick-booking-modal-title"
                    className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug"
                  >
                    {event.title}
                  </h2>

                  <div className="mt-2.5 space-y-1.5 text-sm text-slate-600">
                    <p className="flex items-center gap-2 font-medium">
                      <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                      {formatEventTimeRange(event.eventDate, event.endDate)}
                    </p>
                    <p className="flex items-center gap-2 font-medium">
                      <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                      {event.venue} — {event.addressDetail}
                    </p>
                    {event.organizer && (
                      <p className="flex items-center gap-2 text-slate-500">
                        <User className="w-4 h-4 text-emerald-600 shrink-0" />
                        Đơn vị tổ chức: {event.organizer}
                      </p>
                    )}
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  {event.description}
                </p>

                <div className="grid grid-cols-2 gap-3 bg-emerald-50/50 p-3.5 rounded-2xl border border-emerald-100">
                  <div>
                    <p className="text-xs text-slate-500 font-medium">Giá vé</p>
                    <p className="text-lg font-extrabold text-emerald-700">
                      {formatCurrencyVnd(event.priceVnd)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 font-medium">Số vé còn lại</p>
                    <p
                      className={`text-lg font-extrabold ${
                        event.remainingTickets <= 0
                          ? 'text-rose-600'
                          : event.remainingTickets <= 5
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      Còn {event.remainingTickets} / {event.totalTickets} vé
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-5 sm:p-6">
              <h2 id="quick-booking-modal-title" className="sr-only">
                Thanh toán đặt vé {event.title}
              </h2>
              <CheckoutPanel
                event={event}
                quantity={quantity}
                defaultUser={currentUser}
                isRealAuthenticated={isRealAuthenticated}
                demoMode={demoMode}
                activeBooking={activeBooking}
                isSubmitting={isSubmitting}
                submitError={submitError}
                onBackToQuantity={
                  activeBooking ? undefined : () => setStep('overview')
                }
                onConfirmCheckout={(form) =>
                  onSubmitBooking(event.id, quantity, transactionKey, form)
                }
                onOpenPolicy={onOpenPolicy}
                onGoToMyTickets={onGoToMyTickets}
                onNotify={onNotify}
              />
            </div>
          )}
        </div>

        {/* P0-6: Sticky CTA Footer cố định ở đáy Modal khi ở Bước 1 — luôn trong tầm mắt không cần cuộn */}
        {step === 'overview' && !activeBooking && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-4 shadow-[0_-6px_20px_rgba(15,23,42,0.06)]">
            {isUnavailable ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-slate-800">
                    {event.isPastEvent
                      ? 'Sự kiện này đã diễn ra'
                      : 'Sự kiện hiện đã bán hết vé'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {event.isPastEvent
                      ? 'Hệ thống đã đóng cổng đặt vé cho sự kiện đã kết thúc.'
                      : 'Toàn bộ vé của sự kiện đã có người đặt hết.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled
                  className="px-5 py-3 rounded-2xl bg-slate-200 text-slate-500 font-bold text-sm cursor-not-allowed whitespace-nowrap"
                >
                  {event.isPastEvent ? 'Đã diễn ra' : 'Hết vé'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center justify-between sm:justify-start gap-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAdjustQuantity(-1)}
                      disabled={quantity <= 1}
                      aria-label="Giảm số lượng vé"
                      className="w-10 h-10 rounded-xl border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span
                      aria-live="polite"
                      className="w-9 text-center text-lg font-extrabold text-slate-900"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustQuantity(1)}
                      disabled={quantity >= maxAllowed}
                      aria-label="Tăng số lượng vé"
                      className="w-10 h-10 rounded-xl border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <p className="text-xs text-slate-600 font-medium">
                      Tạm tính ({quantity} vé · chưa gồm {formatCurrencyVnd(ORDER_SERVICE_FEE_VND)} phí đơn)
                    </p>
                    <p className="text-lg font-extrabold text-emerald-700">
                      {formatCurrencyVnd(totalAmount)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="min-h-[46px] px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-600/25 inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  Tiếp tục thanh toán
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
