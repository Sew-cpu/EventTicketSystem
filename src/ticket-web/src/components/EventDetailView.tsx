import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  ExternalLink,
  UserCheck,
  ListChecks,
  ShieldAlert,
  Minus,
  Plus,
  ArrowRight,
  Share2,
  Check,
  RefreshCw,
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
  buildGoogleMapsUrl,
  formatCurrencyVnd,
  formatEventTimeRange,
  generateTransactionKey,
} from '../utils/formatters';
import { CheckoutFormSubmission, CheckoutPanel } from './CheckoutPanel';

interface EventDetailViewProps {
  event: EventItem | null;
  isLoading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  currentUser: UserAccount;
  isRealAuthenticated: boolean;
  demoMode: boolean;
  activeBooking: BookingDetail | null;
  isSubmittingBooking: boolean;
  bookingSubmitError: string | null;
  onBackToExplore: () => void;
  onSubmitBooking: (
    eventId: string,
    quantity: number,
    transactionKey: string,
    checkout: CheckoutFormSubmission
  ) => void;
  onOpenPolicy: (doc: PolicyDocType) => void;
  onGoToMyTickets: () => void;
  onNotify: (tone: 'info' | 'success' | 'error', title: string, message: string) => void;
}

export const EventDetailView: React.FC<EventDetailViewProps> = ({
  event,
  isLoading,
  loadError,
  onRetryLoad,
  currentUser,
  isRealAuthenticated,
  demoMode,
  activeBooking,
  isSubmittingBooking,
  bookingSubmitError,
  onBackToExplore,
  onSubmitBooking,
  onOpenPolicy,
  onGoToMyTickets,
  onNotify,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [showCheckout, setShowCheckout] = useState(false);
  const [transactionKey, setTransactionKey] = useState(() =>
    generateTransactionKey('chitiet')
  );
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setQuantity(1);
    setShowCheckout(false);
    setTransactionKey(generateTransactionKey('chitiet'));
  }, [event?.id]);

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-44 bg-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
            <div className="aspect-[16/9] bg-slate-200 rounded-2xl" />
            <div className="h-8 bg-slate-200 rounded w-3/4" />
            <div className="h-24 bg-slate-100 rounded-2xl" />
          </div>
          <div className="bg-white rounded-3xl border border-slate-200 p-6 h-80" />
        </div>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-4 shadow-sm max-w-xl mx-auto">
        <p className="text-lg font-extrabold text-slate-900">
          {loadError || 'Không tìm thấy sự kiện bạn đang truy cập'}
        </p>
        <p className="text-sm text-slate-500">
          Đường dẫn có thể đã thay đổi hoặc kết nối mạng đang tạm gián đoạn.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onRetryLoad}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold"
          >
            <RefreshCw className="w-4 h-4" />
            Thử lại
          </button>
          <button
            type="button"
            onClick={onBackToExplore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            Quay về Khám phá sự kiện
          </button>
        </div>
      </div>
    );
  }

  const isUnavailable = event.remainingTickets <= 0 || event.isPastEvent;
  const maxAllowed = Math.max(1, Math.min(10, event.remainingTickets));
  const totalAmount = event.priceVnd * quantity;
  const scheduleItems = event.scheduleSummary
    ? event.scheduleSummary.split('|').map((s) => s.trim()).filter(Boolean)
    : [];

  const ratio =
    event.totalTickets > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((event.remainingTickets / event.totalTickets) * 100))
        )
      : 0;

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      onNotify(
        'success',
        'Đã sao chép liên kết sự kiện',
        'Bạn có thể dán liên kết để chia sẻ sự kiện này với bạn bè.'
      );
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      onNotify(
        'error',
        'Không thể sao chép liên kết',
        'Trình duyệt hiện không cho phép sao chép tự động.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Thanh điều hướng quay lại & chia sẻ link */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={onBackToExplore}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách sự kiện
        </button>

        <button
          type="button"
          onClick={handleCopyShareUrl}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 text-slate-700 hover:text-emerald-700 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {copiedLink ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              Đã sao chép
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4" />
              Chia sẻ liên kết sự kiện
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cột trái: Thông tin chi tiết sự kiện */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
            <EventCoverArt
              title={event.title}
              venue={event.venue}
              city={event.city}
              imageUrl={event.imageUrl}
              accentTheme={event.accentTheme}
              category={event.category}
              remainingTickets={event.remainingTickets}
              isPastEvent={event.isPastEvent}
            />

            <div className="p-6 sm:p-8 space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
                  {event.title}
                </h1>

                <div className="mt-4 space-y-3 text-sm text-slate-700">
                  <div className="flex items-start gap-3">
                    <Calendar className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">Thời gian diễn ra</p>
                      <p className="text-slate-600">
                        {formatEventTimeRange(event.eventDate, event.endDate)} (Giờ Việt Nam)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900">{event.venue}</p>
                      <p className="text-slate-600">{event.addressDetail}</p>
                      <a
                        href={buildGoogleMapsUrl(event.venue, event.addressDetail, event.city)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline pt-0.5"
                      >
                        Xem vị trí trên Google Maps
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <UserCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">Ban tổ chức / Nghệ sĩ & Diễn giả</p>
                      <p className="text-slate-600">{event.organizer}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-slate-100 space-y-2">
                <h2 className="text-base font-extrabold text-slate-900">Giới thiệu sự kiện</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{event.description}</p>
              </div>

              {scheduleItems.length > 0 && (
                <div className="pt-5 border-t border-slate-100 space-y-3">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <ListChecks className="w-5 h-5 text-emerald-600" />
                    Lịch trình dự kiến
                  </h2>
                  <ul className="space-y-2">
                    {scheduleItems.map((item) => (
                      <li
                        key={item}
                        className="text-sm text-slate-700 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100 font-medium"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-5 border-t border-slate-100 space-y-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-emerald-600" />
                  Điều kiện vé & Chính sách hủy đơn mô phỏng
                </h2>
                <ul className="text-xs sm:text-sm text-slate-700 space-y-1.5 list-disc pl-5">
                  <li>
                    Mỗi đơn vé đã xác nhận được cấp một mã đơn duy nhất kèm mã QR dùng để soát vé.
                  </li>
                  <li>
                    Hệ thống áp dụng <strong>thanh toán mô phỏng — không thu tiền thật</strong>. Hỗ trợ hủy đơn mô phỏng trực tuyến tối thiểu 24 giờ trước giờ mở màn để hoàn trả lại số vé ngay lập tức.
                  </li>
                  <li>
                    Xem chi tiết{' '}
                    <button
                      type="button"
                      onClick={() => onOpenPolicy('refund')}
                      className="font-bold text-emerald-700 hover:underline"
                    >
                      Chính sách hủy vé
                    </button>{' '}
                    và{' '}
                    <button
                      type="button"
                      onClick={() => onOpenPolicy('terms')}
                      className="font-bold text-emerald-700 hover:underline"
                    >
                      Điều khoản sử dụng
                    </button>
                    .
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Cột phải: Khu vực Chọn số lượng & Thanh toán (Checkout) */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-md space-y-5">
            {!showCheckout && !activeBooking ? (
              <>
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                  <span className="text-sm font-bold text-slate-600">Giá vé</span>
                  <span className="text-2xl font-extrabold text-emerald-700">
                    {formatCurrencyVnd(event.priceVnd)}
                  </span>
                </div>

                {/* Tình trạng chỗ trống */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500">Số lượng vé còn lại</span>
                    <span
                      className={
                        event.remainingTickets <= 0
                          ? 'text-rose-600 font-bold'
                          : event.remainingTickets <= 5
                          ? 'text-amber-700 font-bold'
                          : 'text-emerald-700 font-bold'
                      }
                    >
                      Còn {event.remainingTickets} / {event.totalTickets} vé
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        event.remainingTickets <= 0
                          ? 'bg-slate-300'
                          : event.remainingTickets <= 5
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                      }`}
                      style={{
                        width: `${event.remainingTickets <= 0 ? 0 : Math.max(6, ratio)}%`,
                      }}
                    />
                  </div>
                </div>

                {isUnavailable ? (
                  <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4 text-center space-y-1.5">
                    <p className="text-sm font-extrabold text-slate-800">
                      {event.isPastEvent
                        ? 'Sự kiện đã diễn ra'
                        : 'Sự kiện hiện đã hết vé'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {event.isPastEvent
                        ? 'Thời gian tổ chức sự kiện đã kết thúc nên không thể đặt vé.'
                        : 'Toàn bộ vé của sự kiện đã được đặt hết. Vui lòng chọn sự kiện khác.'}
                    </p>
                    <button
                      type="button"
                      disabled
                      className="mt-2 w-full py-3 rounded-2xl bg-slate-200 text-slate-500 font-bold text-sm cursor-not-allowed"
                    >
                      {event.isPastEvent ? 'Đã diễn ra' : 'Hết vé'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div>
                        <p className="text-sm font-bold text-slate-900">Số lượng vé</p>
                        <p className="text-xs text-slate-500">Tối đa {maxAllowed} vé / lượt</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setQuantity((q) => Math.max(1, q - 1));
                            setTransactionKey(generateTransactionKey('chitiet'));
                          }}
                          disabled={quantity <= 1}
                          aria-label="Giảm số lượng vé"
                          className="w-10 h-10 rounded-xl bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center text-lg font-extrabold text-slate-900">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuantity((q) => Math.min(maxAllowed, q + 1));
                            setTransactionKey(generateTransactionKey('chitiet'));
                          }}
                          disabled={quantity >= maxAllowed}
                          aria-label="Tăng số lượng vé"
                          className="w-10 h-10 rounded-xl bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 space-y-1">
                      <div className="flex items-center justify-between text-xs text-slate-700">
                        <span>Tiền vé ({quantity} vé)</span>
                        <span className="font-semibold">{formatCurrencyVnd(totalAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-700">
                        <span>Phí dịch vụ (theo đơn)</span>
                        <span className="font-semibold">
                          {formatCurrencyVnd(ORDER_SERVICE_FEE_VND)}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-emerald-200 flex items-center justify-between">
                        <span className="text-sm font-bold text-emerald-950">Tổng dự kiến</span>
                        <span className="text-xl font-extrabold text-emerald-700">
                          {formatCurrencyVnd(totalAmount + ORDER_SERVICE_FEE_VND)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCheckout(true)}
                      className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-base shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      Tiếp tục thanh toán
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </>
            ) : (
              <CheckoutPanel
                event={event}
                quantity={quantity}
                defaultUser={currentUser}
                isRealAuthenticated={isRealAuthenticated}
                demoMode={demoMode}
                activeBooking={activeBooking}
                isSubmitting={isSubmittingBooking}
                submitError={bookingSubmitError}
                onBackToQuantity={
                  activeBooking ? undefined : () => setShowCheckout(false)
                }
                onConfirmCheckout={(form) =>
                  onSubmitBooking(event.id, quantity, transactionKey, form)
                }
                onOpenPolicy={onOpenPolicy}
                onGoToMyTickets={onGoToMyTickets}
                onNotify={onNotify}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
