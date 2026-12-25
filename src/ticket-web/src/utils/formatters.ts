import { BookingDetail, UserAccount } from '../types';

export const ORDER_SERVICE_FEE_VND = 15_000;

export const VIETNAMESE_DEMO_ACCOUNTS: UserAccount[] = [
  {
    id: 'user-01',
    fullName: 'Nguyễn Văn An',
    email: 'an.nguyen@veviet.vn',
    phone: '0912345678',
    isDemoAccount: true,
    avatarInitials: 'AN',
  },
  {
    id: 'user-02',
    fullName: 'Trần Thị Bình',
    email: 'binh.tran@veviet.vn',
    phone: '0987654321',
    isDemoAccount: true,
    avatarInitials: 'TB',
  },
  {
    id: 'user-03',
    fullName: 'Lê Hoàng Nam',
    email: 'nam.le@veviet.vn',
    phone: '0903456789',
    isDemoAccount: true,
    avatarInitials: 'HN',
  },
];

const GUEST_STORAGE_KEY = 'veviet_guest_session_id';

export function getOrCreateGuestAccount(): UserAccount {
  let guestId = 'guest-local';
  try {
    const existing = localStorage.getItem(GUEST_STORAGE_KEY);
    if (existing && existing.startsWith('guest-')) {
      guestId = existing;
    } else {
      const rand =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
          : Math.random().toString(36).slice(2, 12);
      guestId = `guest-${rand}`;
      localStorage.setItem(GUEST_STORAGE_KEY, guestId);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }

  return {
    id: guestId,
    fullName: 'Khách',
    email: '',
    phone: '',
    isDemoAccount: false,
    isGuest: true,
    avatarInitials: 'KH',
  };
}

const EXTRA_SIMULATION_NAMES: Record<string, string> = {
  'user-01': 'Nguyễn Văn An',
  'user-02': 'Trần Thị Bình',
  'user-03': 'Lê Hoàng Nam',
  'user-04': 'Phạm Minh Đức',
  'user-05': 'Hoàng Thu Trang',
  'user-06': 'Đỗ Quang Huy',
  'user-07': 'Vũ Ngọc Mai',
  'user-08': 'Bùi Tuấn Kiệt',
  'user-09': 'Đặng Thanh Hà',
  'user-10': 'Ngô Gia Bảo',
};

export function getInitialsFromName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  // NICE-TO-HAVE 2: Lấy chữ cái đầu của từ đầu tiên và từ cuối cùng
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getShortVietnameseName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
}

export function getUserVietnameseName(userId: string, fallbackName?: string | null): string {
  if (fallbackName && fallbackName.trim().length > 0) return fallbackName.trim();
  if (userId.startsWith('guest-')) return 'Khách vãng lai';
  return EXTRA_SIMULATION_NAMES[userId] ?? `Khách hàng (${userId})`;
}

export function normalizeVietnamese(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateAtWordBoundary(text: string, maxLength = 135): string {
  if (!text) return '';
  const clean = text.trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  const safePart = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${safePart.replace(/[.,;:\s]+$/, '')}…`;
}

export function isValidEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
}

/**
 * MUST-FIX 5: Chuẩn hóa SĐT Việt Nam trước khi kiểm tra: bỏ khoảng trắng/dấu chấm/gạch ngang/ngoặc,
 * chuyển đầu +84 hoặc 84 (11 số) sang 0. Không cắt ngắn âm thầm.
 */
export function normalizeVietnamPhone(raw: string): string {
  if (!raw) return '';
  let cleaned = raw.trim().replace(/[\s.\-()]/g, '');
  if (cleaned.startsWith('+84')) {
    cleaned = `0${cleaned.slice(3)}`;
  } else if (cleaned.startsWith('84') && cleaned.length === 11) {
    cleaned = `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function isValidVietnamPhone(phone: string): boolean {
  const normalized = normalizeVietnamPhone(phone);
  return /^0\d{9}$/.test(normalized);
}

/**
 * NICE-TO-HAVE 1: Mật khẩu tối thiểu 8 ký tự gồm cả chữ cái và chữ số
 */
export function isStrongPassword(password: string): boolean {
  if (!password || password.length < 8) return false;
  return /[A-Za-z]/.test(password) && /\d/.test(password);
}

const currencyFormatter = new Intl.NumberFormat('vi-VN');

export function formatCurrencyVnd(amount: number): string {
  return `${currencyFormatter.format(Math.round(amount))} ₫`;
}

function ensureUtcParsedDate(isoString: string): Date {
  if (!isoString) return new Date(NaN);
  const hasTimezone = /([zZ]|[+-]\d{2}:\d{2})$/.test(isoString.trim());
  return new Date(hasTimezone ? isoString : `${isoString}Z`);
}

export function isUpcomingEventDate(isoString: string): boolean {
  const date = ensureUtcParsedDate(isoString);
  return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
}

export function formatEventDateTime(isoString: string): string {
  const date = ensureUtcParsedDate(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour12: false,
  }).formatToParts(date);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${lookup('hour')}:${lookup('minute')} · ${lookup('day')}/${lookup('month')}/${lookup('year')}`;
}

export function formatEventTimeRange(startIso: string, endIso?: string | null): string {
  const startFormatted = formatEventDateTime(startIso);
  if (!endIso) return startFormatted;

  const endDate = ensureUtcParsedDate(endIso);
  if (Number.isNaN(endDate.getTime())) return startFormatted;

  const endParts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(endDate);

  const eh = endParts.find((p) => p.type === 'hour')?.value ?? '00';
  const em = endParts.find((p) => p.type === 'minute')?.value ?? '00';

  const [startHm, datePart] = startFormatted.split(' · ');
  return `${startHm} – ${eh}:${em} · ${datePart}`;
}

export function formatFullTimestamp(isoString: string): string {
  return formatEventDateTime(isoString);
}

/**
 * Điểm 6: Lấy mã đơn thống nhất duy nhất (ticketCode, ví dụ VV-2612-9235CF)
 */
export function getUnifiedOrderCode(booking: {
  ticketCode?: string | null;
  bookingId: string;
}): string {
  if (booking.ticketCode && booking.ticketCode.trim().length > 0) {
    return booking.ticketCode.trim().toUpperCase();
  }
  return `VV-${booking.bookingId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export function buildChildTicketCodes(orderCode: string, quantity: number): string[] {
  if (quantity <= 1) return [orderCode];
  return Array.from({ length: quantity }, (_, i) =>
    `${orderCode}-${String(i + 1).padStart(2, '0')}`
  );
}

export function generateTransactionKey(prefix = 'gd'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export function buildGoogleMapsUrl(venue: string, addressDetail?: string, city?: string): string {
  const query = [venue, addressDetail, city].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function toIcsUtcString(iso: string): string {
  const d = ensureUtcParsedDate(iso);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function buildGoogleCalendarUrl(booking: BookingDetail): string {
  const orderCode = getUnifiedOrderCode(booking);
  const start = toIcsUtcString(booking.eventDate);
  const endIso =
    booking.endDate ||
    new Date(ensureUtcParsedDate(booking.eventDate).getTime() + 2.5 * 3600 * 1000).toISOString();
  const end = toIcsUtcString(endIso);
  const details = `Mã đơn VéViệt: ${orderCode} (${booking.quantity} vé). Địa điểm: ${booking.addressDetail || booking.venue}.`;
  const location = `${booking.venue}, ${booking.addressDetail || booking.city}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    booking.eventTitle
  )}&dates=${start}/${end}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(
    location
  )}`;
}

export function downloadIcsCalendar(booking: BookingDetail): void {
  const orderCode = getUnifiedOrderCode(booking);
  const start = toIcsUtcString(booking.eventDate);
  const endIso =
    booking.endDate ||
    new Date(ensureUtcParsedDate(booking.eventDate).getTime() + 2.5 * 3600 * 1000).toISOString();
  const end = toIcsUtcString(endIso);
  const stamp = toIcsUtcString(new Date().toISOString());

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VeViet//He Thong Dat Ve Su Kien//VI',
    'BEGIN:VEVENT',
    `UID:${orderCode}@veviet.vn`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${booking.eventTitle}`,
    `LOCATION:${booking.venue} - ${booking.addressDetail || booking.city}`,
    `DESCRIPTION:Mã đơn: ${orderCode} - Số lượng: ${booking.quantity} vé`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Lich-Su-Kien-${orderCode}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadTicketAsPng(
  booking: BookingDetail,
  qrDataUrl: string,
  holderName: string
): Promise<void> {
  const orderCode = getUnifiedOrderCode(booking);
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(28, 28, 904, 404, 24);
  ctx.fill();

  const grad = ctx.createLinearGradient(28, 28, 640, 110);
  grad.addColorStop(0, '#059669');
  grad.addColorStop(1, '#0f766e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(28, 28, 620, 74, [24, 0, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('VÉVIỆT — VÉ ĐIỆN TỬ CHÍNH THỨC', 56, 73);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(648, 44);
  ctx.lineTo(648, 416);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
  const title =
    booking.eventTitle.length > 44
      ? `${booking.eventTitle.slice(0, 42)}…`
      : booking.eventTitle;
  ctx.fillText(title, 56, 152);

  ctx.fillStyle = '#334155';
  ctx.font = '17px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Thời gian: ${formatEventDateTime(booking.eventDate)}`, 56, 195);
  ctx.fillText(
    `Địa điểm: ${
      booking.venue.length > 48 ? `${booking.venue.slice(0, 46)}…` : booking.venue
    }`,
    56,
    228
  );

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Người nhận vé: ${booking.customerName || holderName}`, 56, 282);
  ctx.fillText(
    `Số lượng: ${booking.quantity} vé   ·   Tổng đơn (mô phỏng): ${formatCurrencyVnd(booking.totalAmountVnd)}`,
    56,
    316
  );

  ctx.fillStyle = '#059669';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Trạng thái: ĐÃ XÁC NHẬN — Xuất trình mã QR tại cổng soát vé', 56, 378);

  if (qrDataUrl) {
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = qrDataUrl;
    });
    ctx.drawImage(img, 696, 76, 190, 190);
  }

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(orderCode, 791, 308);

  ctx.fillStyle = '#475569';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Mã đơn / Mã nhập tay', 791, 336);

  const link = document.createElement('a');
  link.download = `VeViet-${orderCode}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
