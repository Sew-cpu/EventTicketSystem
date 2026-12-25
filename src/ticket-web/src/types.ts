export type TabKey = 'explore' | 'event-detail' | 'my-tickets' | 'system-test';

export type BookingStatusCode = 'Pending' | 'Confirmed' | 'Rejected' | 'Cancelled';

export type RealtimeConnectionState = 'connected' | 'reconnecting' | 'disconnected';

export type PolicyDocType = 'terms' | 'refund' | 'faq' | 'guide';

export type PaymentMethodLabel = 'Chuyển khoản QR' | 'Thẻ ngân hàng' | 'Ví điện tử';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  isDemoAccount: boolean;
  isGuest?: boolean;
  avatarInitials: string;
}

export interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    isDemoAccount: boolean;
  };
}

export interface EventItem {
  id: string;
  title: string;
  category: string;
  description: string;
  city: string;
  venue: string;
  addressDetail: string;
  organizer: string;
  scheduleSummary: string;
  imageUrl: string;
  eventDate: string;
  endDate?: string | null;
  priceVnd: number;
  totalTickets: number;
  remainingTickets: number;
  accentTheme: string;
  isAlmostSoldOut: boolean;
  isSoldOut: boolean;
  isPastEvent: boolean;
}

export interface EventFilterState {
  search: string;
  category: string;
  city: string;
  datePreset: 'all' | 'today' | 'week' | 'month' | 'custom';
  customDate: string;
  pricePreset: 'all' | 'under300' | '300to600' | 'over600';
  sortBy: string;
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
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  paymentMethod?: string;
}

export interface CreateBookingAcceptedResponse {
  bookingId: string;
  ticketCode: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  quantity: number;
  serviceFeeVnd: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  paymentMethod?: string | null;
  correlationId: string;
  isIdempotentReplay: boolean;
  createdAt: string;
}

export interface BookingDetail {
  bookingId: string;
  ticketCode: string;
  eventId: string;
  eventTitle: string;
  category: string;
  city: string;
  venue: string;
  addressDetail: string;
  eventDate: string;
  endDate?: string | null;
  accentTheme: string;
  imageUrl: string;
  userId: string;
  quantity: number;
  unitPriceVnd: number;
  serviceFeeVnd: number;
  totalAmountVnd: number;
  status: BookingStatusCode;
  failureReason?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  paymentMethod?: string | null;
  canCancel: boolean;
  cancelDisabledReason?: string | null;
  correlationId: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface BookingLookupResponse {
  booking: BookingDetail;
  lookupToken: string;
}

export interface AuditLogItem {
  id: string;
  messageEventId: string;
  eventType: string;
  bookingId: string;
  ticketCode: string;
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
  tone: 'pending' | 'info' | 'success' | 'error';
  title: string;
  message: string;
}
