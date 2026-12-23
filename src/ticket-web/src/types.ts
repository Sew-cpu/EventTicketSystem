export type TabKey = 'explore' | 'my-tickets' | 'system-test';

export type BookingStatusCode = 'Pending' | 'Confirmed' | 'Rejected';

export type RealtimeConnectionState = 'connected' | 'reconnecting' | 'disconnected';

export interface UserAccount {
  id: string;
  fullName: string;
  shortRole: string;
  avatarInitials: string;
}

export interface EventItem {
  id: string;
  title: string;
  category: string;
  description: string;
  venue: string;
  eventDate: string;
  priceVnd: number;
  totalTickets: number;
  remainingTickets: number;
  accentTheme: string;
  isAlmostSoldOut: boolean;
  isSoldOut: boolean;
}

export interface PagedEventsResponse {
  items: EventItem[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface CreateBookingPayload {
  eventId: string;
  userId: string;
  quantity: number;
}

export interface CreateBookingAcceptedResponse {
  bookingId: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  quantity: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  correlationId: string;
  isIdempotentReplay: boolean;
  createdAt: string;
}

export interface BookingDetail {
  bookingId: string;
  eventId: string;
  eventTitle: string;
  category: string;
  venue: string;
  eventDate: string;
  accentTheme: string;
  userId: string;
  quantity: number;
  unitPriceVnd: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  correlationId: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AuditLogItem {
  id: string;
  messageEventId: string;
  eventType: string;
  bookingId: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  quantity: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  correlationId: string;
  occurredAt: string;
  loggedAt: string;
}

export interface SystemHealthResponse {
  status: 'Healthy' | 'Unhealthy';
  checkedAt: string;
  components: {
    apiServer: { status: string; label: string };
    database: { status: string; label: string; error?: string | null };
    messageBroker: { status: string; label: string; error?: string | null };
  };
}

export interface SignalREventTicketsUpdated {
  eventId: string;
  eventTitle: string;
  remainingTickets: number;
  totalTickets: number;
  eventType?: string;
  bookingId?: string;
  correlationId?: string;
  occurredAt: string;
}

export interface SignalRBookingStatusUpdated {
  bookingId: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  quantity: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  remainingTickets: number;
  correlationId: string;
  processedAt: string;
}

export interface ToastNotice {
  id: string;
  tone: 'info' | 'success' | 'error';
  title: string;
  message: string;
}
