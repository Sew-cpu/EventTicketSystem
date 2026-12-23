import {
  AuditLogItem,
  BookingDetail,
  CreateBookingAcceptedResponse,
  CreateBookingPayload,
  EventItem,
  PagedEventsResponse,
  SystemHealthResponse,
} from '../types';

const API_BASE = '/api';

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string' && data.detail.trim().length > 0) {
      return data.detail;
    }
    if (data?.errors && typeof data.errors === 'object') {
      const firstKey = Object.keys(data.errors)[0];
      const msgs = data.errors[firstKey];
      if (Array.isArray(msgs) && msgs.length > 0) {
        return String(msgs[0]);
      }
    }
    if (typeof data?.title === 'string' && data.title.trim().length > 0) {
      return data.title;
    }
  } catch {
    // Bỏ qua lỗi đọc JSON khi máy chủ trung gian trả lỗi trống
  }

  if (response.status === 503 || response.status === 502 || response.status === 504) {
    return 'Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút.';
  }
  if (response.status === 404) {
    return 'Không tìm thấy dữ liệu yêu cầu.';
  }
  return 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại sau.';
}

export async function fetchEvents(params?: {
  search?: string;
  category?: string;
  sortBy?: string;
}): Promise<PagedEventsResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.category && params.category !== 'Tất cả') qs.set('category', params.category);
  if (params?.sortBy) qs.set('sortBy', params.sortBy);
  qs.set('page', '1');
  qs.set('pageSize', '20');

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
  transactionKey?: string
): Promise<CreateBookingAcceptedResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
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

export async function fetchBookingById(bookingId: string): Promise<BookingDetail> {
  const res = await fetch(`${API_BASE}/bookings/${bookingId}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchUserBookings(userId: string): Promise<BookingDetail[]> {
  const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/bookings`);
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
