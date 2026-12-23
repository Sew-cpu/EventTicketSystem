import { UserAccount } from '../types';

export const VIETNAMESE_ACCOUNTS: UserAccount[] = [
  {
    id: 'user-01',
    fullName: 'Nguyễn Văn An',
    shortRole: 'Thành viên Vàng',
    avatarInitials: 'AN',
  },
  {
    id: 'user-02',
    fullName: 'Trần Thị Bình',
    shortRole: 'Khách hàng Thân thiết',
    avatarInitials: 'TB',
  },
  {
    id: 'user-03',
    fullName: 'Lê Hoàng Nam',
    shortRole: 'Khách hàng Tiêu chuẩn',
    avatarInitials: 'HN',
  },
];

const EXTRA_SIMULATION_NAMES: Record<string, string> = {
  'user-01': 'Nguyễn Văn An',
  'user-02': 'Trần Thị Bình',
  'user-03': 'Lê Hoàng Nam',
  'user-04': 'Phạm Minh Đức',
  'user-05': 'Hoàng Thu Trang',
};

export function getUserVietnameseName(userId: string): string {
  return EXTRA_SIMULATION_NAMES[userId] ?? `Khách hàng (${userId})`;
}

const currencyFormatter = new Intl.NumberFormat('vi-VN');

export function formatCurrencyVnd(amount: number): string {
  return `${currencyFormatter.format(Math.round(amount))} ₫`;
}

export function formatEventDateTime(isoString: string): string {
  const date = new Date(isoString);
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

export function formatFullTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour12: false,
  }).formatToParts(date);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${lookup('hour')}:${lookup('minute')}:${lookup('second')} · ${lookup('day')}/${lookup('month')}/${lookup('year')}`;
}

export function formatShortCode(id: string): string {
  if (!id) return '';
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

export function generateTransactionKey(prefix = 'gd'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}
