import React from 'react';
import {
  Search,
  Calendar,
  MapPin,
  Sparkles,
  SlidersHorizontal,
  ArrowUpRight,
  Zap,
} from 'lucide-react';
import { EventItem } from '../types';
import { EventCoverArt } from './EventCoverArt';
import { formatCurrencyVnd, formatEventDateTime } from '../utils/formatters';

interface ExploreEventsViewProps {
  events: EventItem[];
  isLoading: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  sortBy: string;
  onSortByChange: (sort: string) => void;
  recentlyUpdatedEventId: string | null;
  onOpenBookingModal: (event: EventItem) => void;
}

const CATEGORIES = ['Tất cả', 'Âm nhạc', 'Hội thảo', 'Thể thao & Giải trí'];

export const ExploreEventsView: React.FC<ExploreEventsViewProps> = ({
  events,
  isLoading,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortByChange,
  recentlyUpdatedEventId,
  onOpenBookingModal,
}) => {
  return (
    <div className="space-y-8">
      {/* Banner đầu trang (Hero) */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-900 text-white p-6 sm:p-10 shadow-xl">
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-emerald-200 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Nền tảng vé sự kiện trực tuyến · Cập nhật số vé trực tiếp theo thời gian thực
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Đặt vé sự kiện yêu thích —{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-200">
              Xác nhận tức thì
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl">
            Khám phá các đêm nhạc, hội thảo công nghệ và giải đấu hấp dẫn nhất tại Việt Nam. Số lượng vé còn lại được đồng bộ tức thì ngay trên màn hình của bạn.
          </p>

          {/* Thanh tìm kiếm */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Tìm theo tên sự kiện hoặc địa điểm tổ chức..."
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-emerald-400/40 shadow-lg"
              />
            </div>

            <div className="relative sm:w-56">
              <SlidersHorizontal className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value)}
                aria-label="Sắp xếp sự kiện"
                className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-white/95 text-slate-800 text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-emerald-400/40 shadow-lg cursor-pointer"
              >
                <option value="date_asc">Sắp diễn ra gần nhất</option>
                <option value="remaining_asc"> Ưu tiên sắp hết vé</option>
                <option value="price_asc">Giá vé thấp đến cao</option>
                <option value="price_desc">Giá vé cao đến thấp</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Bộ lọc danh mục */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-emerald-600" />
          Hiển thị {events.length} sự kiện đang mở trên hệ thống
        </span>
      </div>

      {/* Lưới thẻ sự kiện */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-96 rounded-3xl bg-white border border-slate-200 p-4 animate-pulse space-y-4"
            >
              <div className="h-44 bg-slate-200 rounded-2xl" />
              <div className="h-6 bg-slate-200 rounded w-3/4" />
              <div className="h-4 bg-slate-100 rounded w-1/2" />
              <div className="h-12 bg-slate-100 rounded-xl mt-auto" />
            </div>
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
          <p className="text-lg font-bold text-slate-800">
            Không tìm thấy sự kiện phù hợp với bộ lọc hiện tại
          </p>
          <p className="text-sm text-slate-500">
            Hãy thử xóa từ khóa tìm kiếm hoặc chọn lại danh mục &ldquo;Tất cả&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange('Tất cả');
            }}
            className="mt-2 inline-flex items-center px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            Xem tất cả sự kiện
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((ev) => {
            const ratio =
              ev.totalTickets > 0
                ? Math.max(0, Math.min(100, Math.round((ev.remainingTickets / ev.totalTickets) * 100)))
                : 0;
            const isSoldOut = ev.remainingTickets <= 0;
            const isLow = ev.remainingTickets > 0 && ev.remainingTickets <= 5;
            const isPulsing = recentlyUpdatedEventId === ev.id;

            return (
              <article
                key={ev.id}
                className={`group bg-white rounded-3xl border transition-all duration-300 overflow-hidden flex flex-col shadow-sm hover:shadow-xl ${
                  isPulsing
                    ? 'border-emerald-500 ring-4 ring-emerald-500/15 animate-ticket-pulse'
                    : 'border-slate-200/90 hover:border-emerald-300'
                }`}
              >
                <EventCoverArt
                  accentTheme={ev.accentTheme}
                  category={ev.category}
                  remainingTickets={ev.remainingTickets}
                />

                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-2.5">
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-2">
                      {ev.title}
                    </h2>

                    <div className="space-y-1.5 text-sm text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-medium">{formatEventDateTime(ev.eventDate)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="line-clamp-1">{ev.venue}</span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-500 line-clamp-2 pt-1">{ev.description}</p>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    {/* Thanh tiến độ số vé còn lại */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-500">Tình trạng chỗ trống</span>
                        <span
                          className={
                            isSoldOut
                              ? 'text-rose-600 font-bold'
                              : isLow
                              ? 'text-amber-700 font-bold'
                              : 'text-emerald-700 font-bold'
                          }
                        >
                          Còn {ev.remainingTickets} / {ev.totalTickets} vé
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isSoldOut
                              ? 'bg-slate-300'
                              : isLow
                              ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                              : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                          }`}
                          style={{ width: `${isSoldOut ? 0 : Math.max(6, ratio)}%` }}
                        />
                      </div>
                    </div>

                    {/* Giá vé & nút hành động */}
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-400 font-medium">Giá vé từ</p>
                        <p className="text-xl font-extrabold text-emerald-700">
                          {formatCurrencyVnd(ev.priceVnd)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenBookingModal(ev)}
                        className={`inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl text-sm font-bold transition-all ${
                          isSoldOut
                            ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            : 'bg-slate-900 hover:bg-emerald-600 text-white shadow-md hover:shadow-emerald-600/25'
                        }`}
                      >
                        Xem chi tiết & Đặt vé
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
