import React, { useState } from 'react';
import {
  RefreshCw,
  Calendar,
  MapPin,
  Copy,
  Check,
  Ticket,
  AlertCircle,
  Compass,
} from 'lucide-react';
import { BookingDetail, UserAccount } from '../types';
import { StatusBadge } from './StatusBadge';
import {
  formatCurrencyVnd,
  formatEventDateTime,
  formatFullTimestamp,
  formatShortCode,
} from '../utils/formatters';

interface MyTicketsViewProps {
  currentUser: UserAccount;
  bookings: BookingDetail[];
  isLoading: boolean;
  onRefresh: () => void;
  onExploreEvents: () => void;
}

export const MyTicketsView: React.FC<MyTicketsViewProps> = ({
  currentUser,
  bookings,
  isLoading,
  onRefresh,
  onExploreEvents,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyTrace = async (bookingId: string, correlationId: string) => {
    try {
      await navigator.clipboard.writeText(correlationId);
      setCopiedId(bookingId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt không cho phép clipboard
    }
  };

  return (
    <div className="space-y-6">
      {/* Đầu trang Vé của tôi */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            <Ticket className="w-3.5 h-3.5" />
            Ví vé điện tử cá nhân
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
            Vé của {currentUser.fullName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Theo dõi trực tiếp trạng thái xác nhận đơn vé và thông tin chỗ ngồi của bạn.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-600' : ''}`} />
          Làm mới danh sách
        </button>
      </div>

      {/* Danh sách thẻ vé */}
      {bookings.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Ticket className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Tài khoản {currentUser.fullName} chưa có đơn đặt vé nào
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Hãy chọn một sự kiện yêu thích và đặt vé ngay để trải nghiệm quy trình xác nhận vé điện tử tức thì.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreEvents}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md shadow-emerald-600/20 transition-all"
          >
            <Compass className="w-4 h-4" />
            Khám phá sự kiện ngay
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <article
              key={b.bookingId}
              className="bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden"
            >
              <div className="flex flex-col lg:flex-row">
                {/* Phần thân trái của vé */}
                <div className="flex-1 p-6 space-y-4">
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono">
                          Mã đơn #{formatShortCode(b.bookingId)}
                        </span>
                        {b.category && (
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                            {b.category}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        {b.eventTitle || 'Sự kiện trên VéViệt'}
                      </h3>
                    </div>

                    <StatusBadge status={b.status} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Thời gian diễn ra: {formatEventDateTime(b.eventDate)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="line-clamp-1">{b.venue}</span>
                    </div>
                  </div>

                  {/* Hiện lý do tiếng Việt rõ ràng ngay bên dưới nếu bị từ chối */}
                  {b.status === 'Rejected' && (
                    <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="text-xs sm:text-sm">
                        <span className="font-semibold text-rose-900">Lý do từ chối: </span>
                        <span className="text-rose-700 font-medium">
                          {b.failureReason || 'Yêu cầu không đủ điều kiện xác nhận.'}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-500">
                    <span>Đặt lúc: {formatFullTimestamp(b.createdAt)}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400">
                        Mã truy vết: {b.correlationId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyTrace(b.bookingId, b.correlationId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-semibold transition-colors"
                      >
                        {copiedId === b.bookingId ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Đã sao chép
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Sao chép mã truy vết
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cuống vé bên phải */}
                <div className="lg:w-60 bg-slate-50/90 border-t lg:border-t-0 lg:border-l border-dashed border-slate-300 p-6 flex flex-row lg:flex-col items-center lg:justify-center justify-between gap-3">
                  <div className="lg:text-center">
                    <p className="text-xs text-slate-500 font-medium">Số lượng đặt</p>
                    <p className="text-xl font-extrabold text-slate-900 mt-0.5">{b.quantity} vé</p>
                  </div>
                  <div className="text-right lg:text-center">
                    <p className="text-xs text-slate-500 font-medium">Tổng thành tiền</p>
                    <p
                      className={`text-xl font-extrabold mt-0.5 ${
                        b.status === 'Rejected'
                          ? 'text-slate-400 line-through'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrencyVnd(b.totalAmountVnd)}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
