import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import {
  AuditLogItem,
  AuthSession,
  BookingDetail,
  EventFilterState,
  EventItem,
  PolicyDocType,
  RealtimeConnectionState,
  SignalRBookingStatusUpdated,
  SignalREventTicketsUpdated,
  TabKey,
  ToastNotice,
  UserAccount,
} from './types';
import {
  VIETNAMESE_DEMO_ACCOUNTS,
  getInitialsFromName,
  getOrCreateGuestAccount,
  getUnifiedOrderCode,
  isUpcomingEventDate,
  truncateAtWordBoundary,
} from './utils/formatters';
import {
  cancelUserBooking,
  createBooking,
  fetchAuditLogs,
  fetchBookingById,
  fetchEventById,
  fetchEvents,
  fetchUserBookings,
  loadStoredAuthSession,
  saveAuthSession,
} from './services/api';
import { HeaderNav } from './components/HeaderNav';
import { ExploreEventsView } from './components/ExploreEventsView';
import { EventDetailView } from './components/EventDetailView';
import { MyTicketsView } from './components/MyTicketsView';
import { SystemLabView } from './components/SystemLabView';
import { BookingModal } from './components/BookingModal';
import { AuthModal } from './components/AuthModal';
import { PolicyModal } from './components/PolicyModal';
import { SiteFooter } from './components/SiteFooter';
import { CheckoutFormSubmission } from './components/CheckoutPanel';

const DEFAULT_FILTERS: EventFilterState = {
  search: '',
  category: 'Tất cả',
  city: 'Tất cả',
  datePreset: 'all',
  customDate: '',
  pricePreset: 'all',
  sortBy: 'date_asc',
};

function parseRouteFromLocation(isDemo: boolean): {
  tab: TabKey;
  eventId: string | null;
} {
  const path = window.location.pathname;
  const eventMatch = path.match(/^\/events\/([0-9a-fA-F-]{36})\/?$/);
  if (eventMatch) {
    return { tab: 'event-detail', eventId: eventMatch[1] };
  }
  if (path === '/my-tickets') {
    return { tab: 'my-tickets', eventId: null };
  }
  if (path === '/demo-lab' && isDemo) {
    return { tab: 'system-test', eventId: null };
  }
  return { tab: 'explore', eventId: null };
}

function updateDocumentMeta(title: string, description: string): void {
  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', description);
  }
}

export const App: React.FC = () => {
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('demo') === '1';
  });

  const initialRoute = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return parseRouteFromLocation(params.get('demo') === '1');
  }, []);

  const [activeTab, setActiveTab] = useState<TabKey>(initialRoute.tab);
  const [detailEventId, setDetailEventId] = useState<string | null>(
    initialRoute.eventId
  );

  // Điểm 5: Tách rõ phiên người dùng đăng nhập thật, phiên khách vãng lai độc lập và tài khoản demo
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    loadStoredAuthSession()
  );
  const [guestAccount] = useState<UserAccount>(() => getOrCreateGuestAccount());
  const [currentDemoUser, setCurrentDemoUser] = useState<UserAccount>(
    VIETNAMESE_DEMO_ACCOUNTS[0]
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [logoutNonce, setLogoutNonce] = useState(0);

  const effectiveUser: UserAccount = useMemo(() => {
    if (authSession) {
      return {
        id: authSession.user.id,
        fullName: authSession.user.fullName,
        email: authSession.user.email,
        phone: authSession.user.phone,
        isDemoAccount: authSession.user.isDemoAccount,
        avatarInitials: getInitialsFromName(authSession.user.fullName),
      };
    }
    return demoMode ? currentDemoUser : guestAccount;
  }, [authSession, currentDemoUser, demoMode, guestAccount]);

  const effectiveUserRef = useRef<UserAccount>(effectiveUser);
  useEffect(() => {
    effectiveUserRef.current = effectiveUser;
  }, [effectiveUser]);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [eventsLoadError, setEventsLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<EventFilterState>(DEFAULT_FILTERS);
  const [recentlyUpdatedEventId, setRecentlyUpdatedEventId] = useState<
    string | null
  >(null);

  const [detailEvent, setDetailEvent] = useState<EventItem | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailLoadError, setDetailLoadError] = useState<string | null>(null);
  const [activePageBooking, setActivePageBooking] =
    useState<BookingDetail | null>(null);

  const [userBookings, setUserBookings] = useState<BookingDetail[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  const [modalEvent, setModalEvent] = useState<EventItem | null>(null);
  const [activeModalBooking, setActiveModalBooking] =
    useState<BookingDetail | null>(null);
  const modalTriggerRef = useRef<HTMLElement | null>(null);

  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [bookingSubmitError, setBookingSubmitError] = useState<string | null>(
    null
  );

  const [policyDoc, setPolicyDoc] = useState<PolicyDocType | null>(null);

  const [connectionState, setConnectionState] =
    useState<RealtimeConnectionState>('disconnected');
  const hubConnectionRef = useRef<signalR.HubConnection | null>(null);
  const notifiedFinalBookingsRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = toastTimersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Điểm 3: Tạo hoặc cập nhật trực tiếp trên CÙNG MỘT toast theo key (1 đơn = tối đa 1 toast duy nhất)
   */
  const upsertToast = useCallback(
    (
      id: string,
      tone: ToastNotice['tone'],
      title: string,
      message: string,
      autoDismissMs = 5500
    ) => {
      const prevTimer = toastTimersRef.current.get(id);
      if (prevTimer) {
        clearTimeout(prevTimer);
        toastTimersRef.current.delete(id);
      }

      setToasts((prev) => {
        const index = prev.findIndex((t) => t.id === id);
        if (index >= 0) {
          const copy = [...prev];
          copy[index] = { id, tone, title, message };
          return copy;
        }
        return [{ id, tone, title, message }, ...prev].slice(0, 3);
      });

      if (autoDismissMs > 0) {
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(id);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, autoDismissMs);
        toastTimersRef.current.set(id, timer);
      }
    },
    []
  );

  const pushToast = useCallback(
    (tone: ToastNotice['tone'], title: string, message: string) => {
      const id = `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      upsertToast(id, tone, title, message, 5000);
    },
    [upsertToast]
  );

  const buildUrlWithDemo = useCallback(
    (path: string, demoEnabled = demoMode) => {
      return demoEnabled ? `${path}?demo=1` : path;
    },
    [demoMode]
  );

  const navigateToTab = useCallback(
    (tab: TabKey) => {
      setActiveTab(tab);
      setDetailEventId(null);
      setActivePageBooking(null);
      setBookingSubmitError(null);

      const targetPath =
        tab === 'my-tickets'
          ? '/my-tickets'
          : tab === 'system-test'
          ? '/demo-lab'
          : '/';
      window.history.pushState({}, '', buildUrlWithDemo(targetPath));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [buildUrlWithDemo]
  );

  const navigateToEventDetail = useCallback(
    (eventId: string) => {
      setDetailEventId(eventId);
      setActiveTab('event-detail');
      setActivePageBooking(null);
      setBookingSubmitError(null);
      window.history.pushState({}, '', buildUrlWithDemo(`/events/${eventId}`));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [buildUrlWithDemo]
  );

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const isDemoUrl = params.get('demo') === '1';
      setDemoMode((prev) => (isDemoUrl ? true : prev));
      const parsed = parseRouteFromLocation(isDemoUrl || demoMode);
      setActiveTab(parsed.tab);
      setDetailEventId(parsed.eventId);
      setActivePageBooking(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [demoMode]);

  const syncSignalRUserGroup = useCallback(
    async (prevUserId: string, nextUserId: string) => {
      if (prevUserId === nextUserId) return;
      const conn = hubConnectionRef.current;
      if (conn && conn.state === signalR.HubConnectionState.Connected) {
        try {
          await conn.invoke('LeaveUserGroup', prevUserId);
          await conn.invoke('JoinUserGroup', nextUserId);
        } catch {
          // Tự đồng bộ lại khi kết nối ổn định
        }
      }
    },
    []
  );

  const handleToggleDemoMode = () => {
    const prevEffectiveId = effectiveUser.id;
    const next = !demoMode;
    setDemoMode(next);

    const nextEffectiveId = authSession
      ? authSession.user.id
      : next
      ? currentDemoUser.id
      : guestAccount.id;

    void syncSignalRUserGroup(prevEffectiveId, nextEffectiveId);

    const currentPath =
      !next && window.location.pathname === '/demo-lab'
        ? '/'
        : window.location.pathname;
    if (!next && activeTab === 'system-test') {
      setActiveTab('explore');
    }
    window.history.replaceState(
      {},
      '',
      next ? `${currentPath}?demo=1` : currentPath
    );
    pushToast(
      'info',
      next ? 'Đã bật Chế độ demo' : 'Đã tắt Chế độ demo',
      next
        ? 'Đã mở menu Demo trên thanh điều hướng (Kiểm thử hệ thống & tài khoản demo).'
        : 'Giao diện đã quay về chế độ người dùng tiêu chuẩn.'
    );
  };

  useEffect(() => {
    if (activeTab === 'event-detail' && detailEvent) {
      updateDocumentMeta(
        `${detailEvent.title} | VéViệt`,
        truncateAtWordBoundary(
          `${detailEvent.title} tại ${detailEvent.venue} (${detailEvent.city}). ${detailEvent.description}`,
          155
        )
      );
    } else if (activeTab === 'my-tickets') {
      updateDocumentMeta(
        'Vé của tôi | VéViệt — Đặt vé sự kiện trực tuyến',
        'Quản lý vé điện tử, xuất trình mã QR và tra cứu mã đơn trên VéViệt.'
      );
    } else if (activeTab === 'system-test') {
      updateDocumentMeta(
        'Kiểm thử hệ thống (Demo) | VéViệt',
        'Bảng điều khiển kiểm thử chịu tải và quan sát hệ thống đặt vé phân tán.'
      );
    } else {
      updateDocumentMeta(
        'VéViệt — Đặt vé sự kiện trực tuyến',
        'Khám phá và đặt vé đêm nhạc, hội thảo công nghệ, triển lãm và thể thao tại Việt Nam. Nhận vé điện tử QR nhanh chóng.'
      );
    }
  }, [activeTab, detailEvent]);

  const loadEvents = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoadingEvents(true);
        setEventsLoadError(null);
      }
      try {
        const res = await fetchEvents(filters);
        setEvents(res.items);
        setEventsLoadError(null);

        setModalEvent((prev) => {
          if (!prev) return null;
          return res.items.find((e) => e.id === prev.id) ?? prev;
        });
        setDetailEvent((prev) => {
          if (!prev) return null;
          return res.items.find((e) => e.id === prev.id) ?? prev;
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể kết nối tới máy chủ sự kiện.';
        if (!silent) {
          setEventsLoadError(msg);
        }
      } finally {
        if (!silent) setIsLoadingEvents(false);
      }
    },
    [filters]
  );

  const loadEventDetailById = useCallback(async (eventId: string) => {
    setIsLoadingDetail(true);
    setDetailLoadError(null);
    try {
      const ev = await fetchEventById(eventId);
      setDetailEvent(ev);
    } catch (err) {
      setDetailLoadError(
        err instanceof Error ? err.message : 'Không tìm thấy sự kiện này.'
      );
      setDetailEvent(null);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'event-detail' && detailEventId) {
      void loadEventDetailById(detailEventId);
    }
  }, [activeTab, detailEventId, loadEventDetailById]);

  const loadUserBookings = useCallback(
    async (userId: string, silent = false) => {
      if (!silent) setIsLoadingBookings(true);
      try {
        const list = await fetchUserBookings(userId, !authSession);
        if (effectiveUserRef.current.id === userId) {
          list.forEach((b) => {
            if (b.status !== 'Pending') {
              notifiedFinalBookingsRef.current.add(b.bookingId);
            }
          });
          setUserBookings(list);
        }
      } catch {
        // Giữ nguyên danh sách nếu tạm gián đoạn
      } finally {
        if (!silent) setIsLoadingBookings(false);
      }
    },
    [authSession]
  );

  const loadAuditLogs = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const logs = await fetchAuditLogs(50);
      setAuditLogs(logs);
    } catch {
      // Bỏ qua lỗi làm mới ngầm
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  const refreshAllAuthoritativeData = useCallback(async () => {
    await Promise.all([
      loadEvents(true),
      loadUserBookings(effectiveUserRef.current.id, true),
      demoMode ? loadAuditLogs() : Promise.resolve(),
    ]);
  }, [demoMode, loadAuditLogs, loadEvents, loadUserBookings]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadEvents();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  useEffect(() => {
    void loadUserBookings(effectiveUser.id);
  }, [effectiveUser.id, loadUserBookings]);

  /**
   * Điểm 3 & Điểm 6: Chuyển trực tiếp nội dung của CÙNG MỘT toast theo đơn (dùng đúng mã đơn thống nhất orderCode)
   */
  const updateOrderToastToFinalOnce = useCallback(
    (detail: BookingDetail) => {
      if (detail.status === 'Pending') return;
      if (notifiedFinalBookingsRef.current.has(detail.bookingId)) return;
      notifiedFinalBookingsRef.current.add(detail.bookingId);

      const orderCode = getUnifiedOrderCode(detail);
      const toastId = `booking-${detail.bookingId}`;

      if (detail.status === 'Confirmed') {
        upsertToast(
          toastId,
          'success',
          'Đặt vé thành công!',
          `Mã đơn ${orderCode} (${detail.quantity} vé · ${detail.eventTitle}) đã được xác nhận.`,
          6000
        );
      } else if (detail.status === 'Rejected') {
        upsertToast(
          toastId,
          'error',
          'Đặt vé không thành công',
          `Mã đơn ${orderCode}: ${
            detail.failureReason || 'Không đủ số lượng vé còn lại.'
          }`,
          6500
        );
      }
    },
    [upsertToast]
  );

  // Polling dự phòng mỗi 2.5 giây cho các đơn đang Pending
  useEffect(() => {
    const pendingIds = new Set<string>();
    userBookings.forEach((b) => {
      if (b.status === 'Pending') pendingIds.add(b.bookingId);
    });
    if (activeModalBooking?.status === 'Pending') {
      pendingIds.add(activeModalBooking.bookingId);
    }
    if (activePageBooking?.status === 'Pending') {
      pendingIds.add(activePageBooking.bookingId);
    }

    if (pendingIds.size === 0) return;

    const interval = setInterval(async () => {
      let anySettled = false;

      for (const id of pendingIds) {
        try {
          const latest = await fetchBookingById(id);
          if (latest.status !== 'Pending') {
            anySettled = true;
            updateOrderToastToFinalOnce(latest);

            setActiveModalBooking((prev) =>
              prev && prev.bookingId === latest.bookingId ? latest : prev
            );
            setActivePageBooking((prev) =>
              prev && prev.bookingId === latest.bookingId ? latest : prev
            );
            setUserBookings((prev) =>
              prev.map((item) =>
                item.bookingId === latest.bookingId ? latest : item
              )
            );
          }
        } catch {
          // Tiếp tục thử ở chu kỳ tiếp theo
        }
      }

      if (anySettled) {
        void loadEvents(true);
        void loadUserBookings(effectiveUserRef.current.id, true);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [
    activeModalBooking,
    activePageBooking,
    loadEvents,
    loadUserBookings,
    updateOrderToastToFinalOnce,
    userBookings,
  ]);

  // Kết nối SignalR thời gian thực
  useEffect(() => {
    let disposed = false;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl('/hubs/tickets')
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    hubConnectionRef.current = connection;

    connection.on(
      'EventTicketsUpdated',
      (payload: SignalREventTicketsUpdated) => {
        const safeRem = Math.max(0, payload.remainingTickets);

        const patchEvent = (ev: EventItem): EventItem =>
          ev.id === payload.eventId
            ? {
                ...ev,
                remainingTickets: safeRem,
                totalTickets: payload.totalTickets,
                isSoldOut: safeRem <= 0,
                isAlmostSoldOut: safeRem > 0 && safeRem <= 5,
              }
            : ev;

        setEvents((prev) => prev.map(patchEvent));
        setModalEvent((prev) => (prev ? patchEvent(prev) : null));
        setDetailEvent((prev) => (prev ? patchEvent(prev) : null));

        setRecentlyUpdatedEventId(payload.eventId);
        setTimeout(() => {
          setRecentlyUpdatedEventId((curr) =>
            curr === payload.eventId ? null : curr
          );
        }, 900);

        setTimeout(() => {
          void loadAuditLogs();
        }, 600);
      }
    );

    connection.on(
      'BookingStatusUpdated',
      async (payload: SignalRBookingStatusUpdated) => {
        if (payload.userId !== effectiveUserRef.current.id) return;

        try {
          const fullDetail = await fetchBookingById(payload.bookingId);
          updateOrderToastToFinalOnce(fullDetail);

          setActiveModalBooking((prev) =>
            prev && prev.bookingId === fullDetail.bookingId ? fullDetail : prev
          );
          setActivePageBooking((prev) =>
            prev && prev.bookingId === fullDetail.bookingId ? fullDetail : prev
          );
        } catch {
          // Bỏ qua nếu polling đã lấy
        }

        void loadUserBookings(effectiveUserRef.current.id, true);
      }
    );

    connection.onreconnecting(() => {
      if (!disposed) setConnectionState('reconnecting');
    });

    connection.onreconnected(async () => {
      if (disposed) return;
      setConnectionState('connected');
      try {
        await connection.invoke('JoinUserGroup', effectiveUserRef.current.id);
      } catch {
        // Bỏ qua
      }
      await Promise.all([
        loadEvents(true),
        loadUserBookings(effectiveUserRef.current.id, true),
      ]);
    });

    connection.onclose(() => {
      if (!disposed) setConnectionState('disconnected');
    });

    const startConnection = async () => {
      try {
        await connection.start();
        if (disposed) return;
        setConnectionState('connected');
        await connection.invoke('JoinUserGroup', effectiveUserRef.current.id);
      } catch {
        if (!disposed) {
          setConnectionState('disconnected');
          setTimeout(() => {
            if (!disposed) void startConnection();
          }, 4000);
        }
      }
    };

    void startConnection();

    return () => {
      disposed = true;
      void connection.stop();
    };
  }, [loadAuditLogs, loadEvents, loadUserBookings, updateOrderToastToFinalOnce]);

  const handleSelectDemoAccount = async (nextDemo: UserAccount) => {
    const prevId = effectiveUser.id;
    setCurrentDemoUser(nextDemo);
    await syncSignalRUserGroup(prevId, nextDemo.id);
    pushToast(
      'info',
      `Tài khoản demo: ${nextDemo.fullName}`,
      'Danh sách vé đã chuyển sang dữ liệu của tài khoản demo này.'
    );
  };

  const handleAuthenticated = async (
    session: AuthSession,
    mode: 'login' | 'register'
  ) => {
    const prevId = effectiveUser.id;
    saveAuthSession(session);
    setAuthSession(session);
    await syncSignalRUserGroup(prevId, session.user.id);
    pushToast(
      'success',
      mode === 'register' ? 'Đăng ký thành công!' : 'Đăng nhập thành công!',
      `Xin chào ${session.user.fullName}, chúc bạn chọn được sự kiện ưng ý trên VéViệt.`
    );
  };

  const handleLogout = async () => {
    const prevId = effectiveUser.id;
    saveAuthSession(null);
    setAuthSession(null);
    setLogoutNonce((n) => n + 1);
    const fallbackId = demoMode ? currentDemoUser.id : guestAccount.id;
    await syncSignalRUserGroup(prevId, fallbackId);
    pushToast('info', 'Đã đăng xuất', 'Hẹn gặp lại bạn trên VéViệt.');
  };

  const handleOpenQuickModal = (
    event: EventItem,
    triggerEl: HTMLElement | null
  ) => {
    modalTriggerRef.current = triggerEl;
    setModalEvent(event);
    setActiveModalBooking(null);
    setBookingSubmitError(null);
  };

  const handleCloseQuickModal = useCallback(() => {
    setModalEvent(null);
    setActiveModalBooking(null);
    setBookingSubmitError(null);
    const trigger = modalTriggerRef.current;
    if (trigger && typeof trigger.focus === 'function') {
      setTimeout(() => trigger.focus(), 0);
    }
  }, []);

  // Gửi yêu cầu đặt vé: tạo DUY NHẤT 1 toast theo bookingId và chuyển nội dung khi hoàn tất
  const handleSubmitBooking = async (
    eventId: string,
    quantity: number,
    transactionKey: string,
    checkout: CheckoutFormSubmission,
    source: 'modal' | 'page'
  ) => {
    setIsSubmittingBooking(true);
    setBookingSubmitError(null);

    try {
      const accepted = await createBooking(
        {
          eventId,
          userId: effectiveUser.id,
          quantity,
          customerName: checkout.customerName,
          customerEmail: checkout.customerEmail,
          customerPhone: checkout.customerPhone,
          paymentMethod: checkout.paymentMethod,
        },
        transactionKey
      );

      const orderCode = getUnifiedOrderCode(accepted);
      const toastId = `booking-${accepted.bookingId}`;

      // Nếu chưa chốt ngay thì hiện trạng thái chờ có spinner trên cùng 1 toast (autoDismissMs = 0 để giữ tới khi có kết quả)
      if (!notifiedFinalBookingsRef.current.has(accepted.bookingId)) {
        upsertToast(
          toastId,
          'pending',
          'Đang xử lý yêu cầu đặt vé…',
          `Mã đơn ${orderCode} đã được tiếp nhận, hệ thống đang xác nhận số vé.`,
          0
        );
      }

      const initialDetail = await fetchBookingById(accepted.bookingId);
      if (initialDetail.status !== 'Pending') {
        updateOrderToastToFinalOnce(initialDetail);
      }

      if (source === 'modal') {
        setActiveModalBooking(initialDetail);
      } else {
        setActivePageBooking(initialDetail);
      }

      void loadUserBookings(effectiveUser.id, true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút.';
      setBookingSubmitError(msg);
      pushToast('error', 'Không thể gửi yêu cầu đặt vé', msg);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleCancelBooking = async (
    bookingId: string,
    options?: { lookupToken?: string }
  ) => {
    try {
      const updated = await cancelUserBooking(bookingId, {
        lookupToken: options?.lookupToken,
        sessionUserId: effectiveUser.id,
      });
      const orderCode = getUnifiedOrderCode(updated);
      setUserBookings((prev) =>
        prev.map((b) => (b.bookingId === updated.bookingId ? updated : b))
      );
      void loadEvents(true);
      pushToast(
        'success',
        'Đã hủy đơn đặt vé mô phỏng',
        `Mã đơn ${orderCode} đã được hủy và hoàn trả lại ${updated.quantity} vé về sự kiện.`
      );
    } catch (err) {
      pushToast(
        'error',
        'Không thể hủy đơn vé',
        err instanceof Error
          ? err.message
          : 'Vui lòng kiểm tra lại điều kiện hủy vé trước 24 giờ.'
      );
      throw err;
    }
  };

  // Điểm 5: Badge "Vé của tôi" CHỈ đếm vé sắp diễn ra và đã xác nhận (vé dùng được); bằng 0 thì ẩn badge
  const usableTicketCount = useMemo(
    () =>
      userBookings.filter(
        (b) => b.status === 'Confirmed' && isUpcomingEventDate(b.eventDate)
      ).length,
    [userBookings]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-clip">
      <HeaderNav
        activeTab={activeTab}
        onSelectTab={navigateToTab}
        demoMode={demoMode}
        onToggleDemoMode={handleToggleDemoMode}
        authSession={authSession}
        currentDemoUser={currentDemoUser}
        onSelectDemoUser={handleSelectDemoAccount}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        usableTicketCount={usableTicketCount}
        connectionState={connectionState}
      />

      {/* Điểm 3: Toast hiển thị ở phía trên trên mobile (không che nút CTA đáy) và góc dưới phải trên desktop */}
      <div
        aria-live="polite"
        className="fixed top-20 inset-x-3 sm:top-auto sm:bottom-5 sm:right-5 sm:left-auto z-50 flex flex-col gap-2.5 sm:max-w-sm sm:w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl p-4 shadow-xl border backdrop-blur-md flex items-start gap-3 transition-all ${
              t.tone === 'success'
                ? 'bg-white/95 border-emerald-200 text-slate-900'
                : t.tone === 'error'
                ? 'bg-white/95 border-rose-200 text-slate-900'
                : t.tone === 'pending'
                ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                : 'bg-slate-900/95 border-slate-700 text-white'
            }`}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : t.tone === 'error' ? (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            ) : t.tone === 'pending' ? (
              <Loader2 className="w-5 h-5 text-amber-600 animate-spin shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-snug break-words">
                {t.title}
              </p>
              <p
                className={`text-xs mt-0.5 leading-relaxed break-words ${
                  t.tone === 'info'
                    ? 'text-slate-200'
                    : t.tone === 'pending'
                    ? 'text-amber-900'
                    : 'text-slate-700'
                }`}
              >
                {t.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Đóng thông báo"
              className="text-slate-500 hover:text-slate-800 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Nội dung chính */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        {activeTab === 'explore' && (
          <ExploreEventsView
            events={events}
            isLoading={isLoadingEvents}
            loadError={eventsLoadError}
            onRetryLoad={() => void loadEvents()}
            filters={filters}
            onUpdateFilters={(patch) =>
              setFilters((prev) => ({ ...prev, ...patch }))
            }
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            recentlyUpdatedEventId={recentlyUpdatedEventId}
            onOpenQuickModal={handleOpenQuickModal}
            onNavigateEventDetail={navigateToEventDetail}
          />
        )}

        {activeTab === 'event-detail' && (
          <EventDetailView
            event={detailEvent}
            isLoading={isLoadingDetail}
            loadError={detailLoadError}
            onRetryLoad={() => {
              if (detailEventId) void loadEventDetailById(detailEventId);
            }}
            currentUser={effectiveUser}
            isRealAuthenticated={Boolean(authSession)}
            demoMode={demoMode}
            activeBooking={activePageBooking}
            isSubmittingBooking={isSubmittingBooking}
            bookingSubmitError={bookingSubmitError}
            onBackToExplore={() => navigateToTab('explore')}
            onSubmitBooking={(evId, qty, txKey, form) =>
              void handleSubmitBooking(evId, qty, txKey, form, 'page')
            }
            onOpenPolicy={(doc) => setPolicyDoc(doc)}
            onGoToMyTickets={() => navigateToTab('my-tickets')}
            onNotify={pushToast}
          />
        )}

        {activeTab === 'my-tickets' && (
          <MyTicketsView
            currentUser={effectiveUser}
            isRealAuthenticated={Boolean(authSession)}
            demoMode={demoMode}
            bookings={userBookings}
            isLoading={isLoadingBookings}
            onRefresh={() => void loadUserBookings(effectiveUser.id)}
            onCancelBooking={handleCancelBooking}
            onExploreEvents={() => navigateToTab('explore')}
            onOpenEventDetail={navigateToEventDetail}
            onNotify={pushToast}
          />
        )}

        {activeTab === 'system-test' && demoMode && (
          <SystemLabView
            events={events}
            currentUser={effectiveUser}
            auditLogs={auditLogs}
            isLoadingAudit={isLoadingAudit}
            onRefreshAudit={loadAuditLogs}
            onRefreshAllData={refreshAllAuthoritativeData}
            onNotify={pushToast}
          />
        )}
      </main>

      <SiteFooter
        demoMode={demoMode}
        onToggleDemoMode={handleToggleDemoMode}
        onOpenPolicy={(doc) => setPolicyDoc(doc)}
      />

      <BookingModal
        event={modalEvent}
        currentUser={effectiveUser}
        isRealAuthenticated={Boolean(authSession)}
        demoMode={demoMode}
        activeBooking={activeModalBooking}
        isSubmitting={isSubmittingBooking}
        submitError={bookingSubmitError}
        onClose={handleCloseQuickModal}
        onOpenFullEventPage={navigateToEventDetail}
        onSubmitBooking={(evId, qty, txKey, form) =>
          void handleSubmitBooking(evId, qty, txKey, form, 'modal')
        }
        onOpenPolicy={(doc) => setPolicyDoc(doc)}
        onGoToMyTickets={() => {
          handleCloseQuickModal();
          navigateToTab('my-tickets');
        }}
        onNotify={pushToast}
      />

      <AuthModal
        isOpen={authModalOpen}
        demoMode={demoMode}
        logoutNonce={logoutNonce}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <PolicyModal docType={policyDoc} onClose={() => setPolicyDoc(null)} />
    </div>
  );
};
