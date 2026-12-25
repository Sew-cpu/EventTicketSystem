import {
  AuditLogItem,
  AuthSession,
  BookingDetail,
  BookingLookupResponse,
  CreateBookingAcceptedResponse,
  CreateBookingPayload,
  EventFilterState,
  EventItem,
  PagedEventsResponse,
  SystemHealthResponse,
} from '../types';

const API_BASE = '/api';
const AUTH_STORAGE_KEY = 'veviet_auth_session';

export function loadStoredAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed?.accessToken && parsed?.user?.id) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const session = loadStoredAuthSession();
  if (session?.accessToken) {
    headers['Authorization'] = `Bearer ${session.accessToken}`;
  }
  return headers;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (data?.errors && typeof data.errors === 'object') {
      const firstKey = Object.keys(data.errors)[0];
      const msgs = data.errors[firstKey];
      if (Array.isArray(msgs) && msgs.length > 0) {
        return String(msgs[0]);
      }
    }
    if (typeof data?.detail === 'string' && data.detail.trim().length > 0) {
      return data.detail;
    }
    if (typeof data?.title === 'string' && data.title.trim().length > 0) {
      return data.title;
    }
  } catch {
    // Bỏ qua lỗi đọc JSON
  }

  if (response.status === 503 || response.status === 502 || response.status === 504) {
    return 'Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút.';
  }
  if (response.status === 401) {
    return 'Vui lòng đăng nhập lại để tiếp tục.';
  }
  if (response.status === 403) {
    return 'Bạn không có quyền truy cập dữ liệu này.';
  }
  if (response.status === 404) {
    return 'Không tìm thấy thông tin bạn yêu cầu.';
  }
  return 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại sau.';
}

function buildDateRange(filter?: Partial<EventFilterState>): {
  dateFrom?: string;
  dateTo?: string;
} {
  if (!filter?.datePreset || filter.datePreset === 'all') return {};

  const now = new Date();
  if (filter.datePreset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    return { dateFrom: start.toISOString(), dateTo: end.toISOString() };
  }
  if (filter.datePreset === 'week') {
    const end = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
    return { dateFrom: now.toISOString(), dateTo: end.toISOString() };
  }
  if (filter.datePreset === 'month') {
    const end = new Date(now.getTime() + 31 * 24 * 3600 * 1000);
    return { dateFrom: now.toISOString(), dateTo: end.toISOString() };
  }
  if (filter.datePreset === 'custom' && filter.customDate) {
    const [y, m, d] = filter.customDate.split('-').map(Number);
    if (y && m && d) {
      const start = new Date(y, m - 1, d, 0, 0, 0);
      const end = new Date(y, m - 1, d, 23, 59, 59);
      return { dateFrom: start.toISOString(), dateTo: end.toISOString() };
    }
  }
  return {};
}

export async function fetchEvents(
  filter?: Partial<EventFilterState>
): Promise<PagedEventsResponse> {
  const qs = new URLSearchParams();
  if (filter?.search?.trim()) qs.set('search', filter.search.trim());
  if (filter?.category && filter.category !== 'Tất cả') qs.set('category', filter.category);
  if (filter?.city && filter.city !== 'Tất cả') qs.set('city', filter.city);
  if (filter?.sortBy) qs.set('sortBy', filter.sortBy);

  const { dateFrom, dateTo } = buildDateRange(filter);
  if (dateFrom) qs.set('dateFrom', dateFrom);
  if (dateTo) qs.set('dateTo', dateTo);

  if (filter?.pricePreset === 'under300') {
    qs.set('maxPrice', '300000');
  } else if (filter?.pricePreset === '300to600') {
    qs.set('minPrice', '300000');
    qs.set('maxPrice', '600000');
  } else if (filter?.pricePreset === 'over600') {
    qs.set('minPrice', '600001');
  }

  qs.set('page', '1');
  qs.set('pageSize', '30');

  const res = await fetch(`${API_BASE}/events?${qs.toString()}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchEventById(eventId: string): Promise<EventItem> {
  const res = await fetch(`${API_BASE}/events/${eventId}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function createBooking(
  payload: CreateBookingPayload,
  transactionKey?: string,
  overrideBearerToken?: string | null
): Promise<CreateBookingAcceptedResponse> {
  const headers: Record<string, string> =
    overrideBearerToken === null
      ? { 'Content-Type': 'application/json' }
      : getAuthHeaders({ 'Content-Type': 'application/json' });

  if (transactionKey) {
    headers['Idempotency-Key'] = transactionKey;
  }

  const res = await fetch(`${API_BASE}/bookings`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchBookingById(bookingIdOrCode: string): Promise<BookingDetail> {
  const res = await fetch(
    `${API_BASE}/bookings/${encodeURIComponent(bookingIdOrCode.trim())}`,
    {
      headers: getAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function lookupBookingSecure(
  orderCode: string,
  contact: string
): Promise<BookingLookupResponse> {
  const res = await fetch(`${API_BASE}/bookings/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderCode: orderCode.trim(),
      contact: contact.trim(),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchUserBookings(
  userId: string,
  skipAuthHeader = false
): Promise<BookingDetail[]> {
  const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/bookings`, {
    headers: skipAuthHeader ? {} : getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function cancelUserBooking(
  bookingId: string,
  options?: { lookupToken?: string; sessionUserId?: string }
): Promise<BookingDetail> {
  const extra: Record<string, string> = {};
  if (options?.lookupToken) {
    extra['X-Lookup-Token'] = options.lookupToken;
  }
  if (options?.sessionUserId) {
    extra['X-Session-User-Id'] = options.sessionUserId;
  }

  const res = await fetch(`${API_BASE}/bookings/${bookingId}/cancel`, {
    method: 'POST',
    headers: getAuthHeaders(extra),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function registerAccount(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function requestPasswordResetOtp(
  payload: { email: string; phone: string },
  demoMode = false
): Promise<{ message: string; expiresInSeconds: number; demoOtp?: string | null }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (demoMode) {
    headers['X-Demo-Mode'] = '1';
  }
  const res = await fetch(`${API_BASE}/auth/forgot-password/request-otp`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function resetAccountPassword(payload: {
  email: string;
  phone: string;
  otpCode: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchAuditLogs(limit = 50): Promise<AuditLogItem[]> {
  const res = await fetch(`${API_BASE}/audit-logs?limit=${limit}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchSystemReadiness(): Promise<{
  ok: boolean;
  data: SystemHealthResponse;
}> {
  try {
    const res = await fetch(`${API_BASE}/health/ready`);
    const data = (await res.json()) as SystemHealthResponse;
    return { ok: res.ok, data };
  } catch {
    return {
      ok: false,
      data: {
        status: 'Unhealthy',
        checkedAt: new Date().toISOString(),
        components: {
          apiServer: { status: 'Unhealthy', label: 'Máy chủ Đặt vé' },
          database: { status: 'Unhealthy', label: 'Cơ sở dữ liệu' },
          messageBroker: { status: 'Unhealthy', label: 'Hàng đợi xử lý' },
        },
      },
    };
  }
}

export async function triggerPoisonMessageDemo(): Promise<{
  messageId: string;
  correlationId: string;
  deadLetterQueue: string;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/debug/poison-booking`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function resetDemoTickets(): Promise<{
  message: string;
  acousticEventId: string;
  acousticRemainingTickets: number;
}> {
  const res = await fetch(`${API_BASE}/debug/reset-demo`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}
