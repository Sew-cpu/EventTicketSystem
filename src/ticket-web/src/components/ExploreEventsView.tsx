import React from 'react';
import {
  Search,
  Calendar,
  MapPin,
  Sparkles,
  SlidersHorizontal,
  ArrowUpRight,
  Eye,
  X,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { EventFilterState, EventItem } from '../types';
import { EventCoverArt } from './EventCoverArt';
import {
  formatCurrencyVnd,
  formatEventDateTime,
  truncateAtWordBoundary,
} from '../utils/formatters';

interface ExploreEventsViewProps {
  events: EventItem[];
  isLoading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  filters: EventFilterState;
  onUpdateFilters: (patch: Partial<EventFilterState>) => void;
  onResetFilters: () => void;
  recentlyUpdatedEventId: string | null;
  onOpenQuickModal: (event: EventItem, triggerEl: HTMLElement | null) => void;
  onNavigateEventDetail: (eventId: string) => void;
}

const CATEGORIES = [
  'Tất cả',
  'Âm nhạc',
  'Hội thảo',
  'Thể thao & Giải trí',
  'Nghệ thuật & Triển lãm',
];
const CITIES = ['Tất cả', 'Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng'];

export const ExploreEventsView: React.FC<ExploreEventsViewProps> = ({
  events,
  isLoading,
  loadError,
  onRetryLoad,
  filters,
  onUpdateFilters,
  onResetFilters,
  recentlyUpdatedEventId,
  onOpenQuickModal,
  onNavigateEventDetail,
}) => {
  // Danh sách các bộ lọc đang áp dụng để hiển thị chip xóa nhanh (P1-4)
  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];

  if (filters.search.trim()) {
    activeChips.push({
      key: 'search',
      label: `Từ khóa: "${filters.search.trim()}"`,
      onRemove: () => onUpdateFilters({ search: '' }),
    });
  }
  if (filters.category !== 'Tất cả') {
    activeChips.push({
      key: 'category',
      label: `Danh mục: ${filters.category}`,
      onRemove: () => onUpdateFilters({ category: 'Tất cả' }),
    });
  }
  if (filters.city !== 'Tất cả') {
    activeChips.push({
      key: 'city',
      label: `Thành phố: ${filters.city}`,
      onRemove: () => onUpdateFilters({ city: 'Tất cả' }),
    });
  }
  if (filters.datePreset !== 'all') {
    const dateLabels: Record<string, string> = {
      today: 'Hôm nay',
      week: 'Trong 7 ngày tới',
      month: 'Trong 30 ngày tới',
      custom: filters.customDate ? `Ngày ${filters.customDate}` : 'Ngày đã chọn',
    };
    activeChips.push({
      key: 'date',
      label: `Thời gian: ${dateLabels[filters.datePreset] ?? ''}`,
      onRemove: () => onUpdateFilters({ datePreset: 'all', customDate: '' }),
    });
  }
  if (filters.pricePreset !== 'all') {
    const priceLabels: Record<string, string> = {
      under300: 'Dưới 300.000 ₫',
      '300to600': '300.000 ₫ – 600.000 ₫',
      over600: 'Trên 600.000 ₫',
    };
    activeChips.push({
      key: 'price',
      label: `Mức giá: ${priceLabels[filters.pricePreset] ?? ''}`,
      onRemove: () => onUpdateFilters({ pricePreset: 'all' }),
    });
  }

  return (
    <div className="space-y-7">
      {/* Banner đầu trang (Hero) */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-900 text-white p-6 sm:p-10 shadow-xl">
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-emerald-200 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            Đặt vé trực tuyến toàn quốc · Nhận vé điện tử QR ngay trên điện thoại
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Đặt vé sự kiện yêu thích —{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-amber-200">
              Nhanh chóng & An toàn
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl">
            Khám phá các đêm nhạc, hội thảo công nghệ, triển lãm nghệ thuật và giải đấu hấp dẫn tại Hà Nội, TP. Hồ Chí Minh và Đà Nẵng.
          </p>

          {/* Thanh tìm kiếm hỗ trợ có dấu & không dấu */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <label htmlFor="explore-search-input" className="sr-only">
                Tìm kiếm sự kiện theo tên hoặc địa điểm
              </label>
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="explore-search-input"
                type="text"
                value={filters.search}
                onChange={(e) => onUpdateFilters({ search: e.target.value })}
                placeholder="Tìm sự kiện, địa điểm (gõ có dấu hoặc không dấu: dem nhac, hoi thao…)"
                className="w-full pl-11 pr-10 py-3.5 rounded-2xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-emerald-400/40 shadow-lg"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ search: '' })}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="relative sm:w-56">
              <label htmlFor="explore-sort-select" className="sr-only">
                Sắp xếp danh sách sự kiện
              </label>
              <SlidersHorizontal className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="explore-sort-select"
                value={filters.sortBy}
                onChange={(e) => onUpdateFilters({ sortBy: e.target.value })}
                className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-white/95 text-slate-800 text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-emerald-400/40 shadow-lg cursor-pointer"
              >
                <option value="date_asc">Sắp diễn ra gần nhất</option>
                <option value="remaining_asc">Ưu tiên sắp hết vé</option>
                <option value="price_asc">Giá vé thấp đến cao</option>
                <option value="price_desc">Giá vé cao đến thấp</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Khu vực Bộ lọc khám phá mở rộng (P1-4) */}
      <section
        aria-label="Bộ lọc sự kiện"
        className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4"
      >
        {/* Hàng 1: Danh mục */}
        <div className="flex items-center gap-2 flex-wrap">
          {CATEGORIES.map((cat) => {
            const active = filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onUpdateFilters({ category: cat })}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Hàng 2: Thành phố + Khoảng ngày + Khoảng giá */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label
              htmlFor="filter-city"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Thành phố
            </label>
            <select
              id="filter-city"
              value={filters.city}
              onChange={(e) => onUpdateFilters({ city: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'Tất cả' ? 'Tất cả thành phố' : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-date"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Thời gian diễn ra
            </label>
            <div className="flex gap-2">
              <select
                id="filter-date"
                value={filters.datePreset}
                onChange={(e) =>
                  onUpdateFilters({
                    datePreset: e.target.value as EventFilterState['datePreset'],
                  })
                }
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              >
                <option value="all">Mọi thời gian</option>
                <option value="today">Hôm nay</option>
                <option value="week">Trong 7 ngày tới</option>
                <option value="month">Trong 30 ngày tới</option>
                <option value="custom">Chọn ngày cụ thể…</option>
              </select>
              {filters.datePreset === 'custom' && (
                <input
                  type="date"
                  aria-label="Chọn ngày diễn ra sự kiện"
                  value={filters.customDate}
                  onChange={(e) => onUpdateFilters({ customDate: e.target.value })}
                  className="w-36 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-price"
              className="block text-xs font-bold text-slate-600 mb-1"
            >
              Khoảng giá vé
            </label>
            <select
              id="filter-price"
              value={filters.pricePreset}
              onChange={(e) =>
                onUpdateFilters({
                  pricePreset: e.target.value as EventFilterState['pricePreset'],
                })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            >
              <option value="all">Mọi mức giá</option>
              <option value="under300">Dưới 300.000 ₫</option>
              <option value="300to600">Từ 300.000 ₫ – 600.000 ₫</option>
              <option value="over600">Trên 600.000 ₫</option>
            </select>
          </div>
        </div>

        {/* Hiển thị rõ bộ lọc đang áp dụng & nút xóa từng bộ lọc */}
        {activeChips.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-500">Đang lọc theo:</span>
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                >
                  {chip.label}
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Xóa bộ lọc ${chip.label}`}
                    className="hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-bold text-rose-600 hover:underline"
            >
              Đặt lại tất cả bộ lọc
            </button>
          </div>
        )}
      </section>

      {/* NICE-TO-HAVE 4: Hiển thị số lượng kết quả lọc nhất quán ở mọi trạng thái */}
      {!isLoading && !loadError && (
        <div className="flex items-center justify-between px-1">
          <p className="text-sm font-bold text-slate-700">
            Tìm thấy <span className="text-emerald-700">{events.length}</span> sự kiện
          </p>
        </div>
      )}

      {/* Trạng thái lỗi API có nút Thử lại (P2-4) */}
      {loadError ? (
        <div className="bg-white rounded-3xl border border-rose-200 p-10 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-base font-extrabold text-slate-900">
            Không thể tải danh sách sự kiện
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">{loadError}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Thử lại
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="rounded-3xl bg-white border border-slate-200 overflow-hidden animate-pulse"
            >
              <div className="aspect-[16/9] bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-6 bg-slate-200 rounded w-4/5" />
                <div className="h-4 bg-slate-100 rounded w-3/5" />
                <div className="h-12 bg-slate-100 rounded-xl" />
                <div className="h-10 bg-slate-200 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
          <p className="text-lg font-bold text-slate-800">
            Không tìm thấy sự kiện phù hợp
          </p>
          <p className="text-sm text-slate-500">
            Hãy thử điều chỉnh từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ sự kiện đang mở bán.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-2 inline-flex items-center px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => {
            const safeRemaining = Math.max(0, ev.remainingTickets);
            const ratio =
              ev.totalTickets > 0
                ? Math.max(
                    0,
                    Math.min(100, Math.round((safeRemaining / ev.totalTickets) * 100))
                  )
                : 0;
            const isSoldOut = safeRemaining <= 0;
            const isPast = ev.isPastEvent;
            const isDisabled = isSoldOut || isPast;
            const isLow = !isDisabled && safeRemaining <= 5;
            const isHighlighted = recentlyUpdatedEventId === ev.id;

            return (
              <article
                key={ev.id}
                className={`group bg-white rounded-3xl border transition-all duration-300 overflow-hidden flex flex-col shadow-sm hover:shadow-xl ${
                  isHighlighted
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                    : 'border-slate-200/90 hover:border-emerald-300'
                }`}
              >
                <a
                  href={`/events/${ev.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateEventDetail(ev.id);
                  }}
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <EventCoverArt
                    title={ev.title}
                    venue={ev.venue}
                    city={ev.city}
                    imageUrl={ev.imageUrl}
                    accentTheme={ev.accentTheme}
                    category={ev.category}
                    remainingTickets={safeRemaining}
                    isPastEvent={isPast}
                  />
                </a>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
                      <a
                        href={`/events/${ev.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigateEventDetail(ev.id);
                        }}
                        className="hover:text-emerald-700 transition-colors focus-visible:outline-none focus-visible:underline"
                      >
                        {ev.title}
                      </a>
                    </h2>

                    <div className="space-y-1 text-xs sm:text-sm text-slate-700">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold">{formatEventDateTime(ev.eventDate)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="truncate font-medium">{ev.venue}</span>
                      </div>
                    </div>

                    {/* Điểm 8b & 8d: Cắt mô tả ở ranh giới từ + dấu "…" rõ ràng và tăng độ tương phản chữ phụ */}
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-0.5">
                      {truncateAtWordBoundary(ev.description, 125)}
                    </p>
                  </div>

                  <div className="space-y-3.5 pt-3 border-t border-slate-100">
                    {/* Thanh tiến độ số vé còn lại */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-600">Tình trạng vé</span>
                        <span
                          className={`transition-colors duration-300 ${
                            isPast
                              ? 'text-slate-500 font-bold'
                              : isSoldOut
                              ? 'text-rose-600 font-bold'
                              : isLow
                              ? 'text-amber-700 font-bold'
                              : 'text-emerald-700 font-bold'
                          }`}
                        >
                          {isPast
                            ? 'Sự kiện đã kết thúc'
                            : isSoldOut
                            ? 'Đã hết vé (0 vé)'
                            : `Còn ${safeRemaining} / ${ev.totalTickets} vé`}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isDisabled
                              ? 'bg-slate-300'
                              : isLow
                              ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                              : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                          }`}
                          style={{
                            width: `${isDisabled ? 0 : Math.max(6, ratio)}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Điểm 8e: Nhãn "Giá vé" thống nhất + Khóa đặt vé khi Hết vé/Đã diễn ra */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div>
                        <p className="text-xs text-slate-600 font-semibold">Giá vé</p>
                        <p className="text-lg font-extrabold text-emerald-700">
                          {formatCurrencyVnd(ev.priceVnd)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => onOpenQuickModal(ev, e.currentTarget)}
                          aria-label={`Xem nhanh sự kiện ${ev.title}`}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Xem nhanh
                        </button>

                        {isDisabled ? (
                          <button
                            type="button"
                            disabled
                            title={
                              isPast
                                ? 'Sự kiện đã qua thời gian tổ chức'
                                : 'Sự kiện hiện đã bán hết vé'
                            }
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed whitespace-nowrap"
                          >
                            {isPast ? 'Đã diễn ra' : 'Hết vé'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigateEventDetail(ev.id)}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            Đặt vé
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
