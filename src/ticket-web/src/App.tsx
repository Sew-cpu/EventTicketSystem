import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import {
  AuditLogItem,
  BookingDetail,
  EventItem,
  RealtimeConnectionState,
  SignalRBookingStatusUpdated,
  SignalREventTicketsUpdated,
  TabKey,
  ToastNotice,
  UserAccount,
} from './types';
import { VIETNAMESE_ACCOUNTS, formatShortCode } from './utils/formatters';
import {
  createBooking,
  fetchAuditLogs,
  fetchBookingById,
  fetchEvents,
  fetchUserBookings,
} from './services/api';
import { HeaderNav } from './components/HeaderNav';
import { ExploreEventsView } from './components/ExploreEventsView';
import { MyTicketsView } from './components/MyTicketsView';
import { SystemLabView } from './components/SystemLabView';
import { BookingModal } from './components/BookingModal';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('explore');
  const [currentUser, setCurrentUser] = useState<UserAccount>(VIETNAMESE_ACCOUNTS[0]);
  const currentUserRef = useRef<UserAccount>(VIETNAMESE_ACCOUNTS[0]);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [sortBy, setSortBy] = useState('date_asc');
  const [recentlyUpdatedEventId, setRecentlyUpdatedEventId] = useState<string | null>(null);

  const [userBookings, setUserBookings] = useState<BookingDetail[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  const [modalEvent, setModalEvent] = useState<EventItem | null>(null);
  const [activeModalBooking, setActiveModalBooking] = useState<BookingDetail | null>(null);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [bookingSubmitError, setBookingSubmitError] = useState<string | null>(null);

  const [connectionState, setConnectionState] =
    useState<RealtimeConnectionState>('disconnected');
  const hubConnectionRef = useRef<signalR.HubConnection | null>(null);

  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const pushToast = useCallback(
    (tone: ToastNotice['tone'], title: string, message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, tone, title, message }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Tải danh sách sự kiện từ nguồn dữ liệu chuẩn REST
  const loadEvents = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingEvents(true);
      try {
        const res = await fetchEvents({
          search: searchQuery,
          category: selectedCategory,
          sortBy,
        });
        setEvents(res.items);
        setModalEvent((prev) => {
          if (!prev) return null;
          const updated = res.items.find((e) => e.id === prev.id);
          return updated ?? prev;
        });
      } catch (err) {
        if (!silent) {
          pushToast(
            'error',
            'Không thể tải danh sách sự kiện',
            err instanceof Error ? err.message : 'Vui lòng kiểm tra kết nối máy chủ.'
          );
        }
      } finally {
        if (!silent) setIsLoadingEvents(false);
      }
    },
    [searchQuery, selectedCategory, sortBy, pushToast]
  );

  // Tải danh sách đơn vé của người dùng hiện tại từ nguồn dữ liệu chuẩn REST
  const loadUserBookings = useCallback(async (userId: string, silent = false) => {
    if (!silent) setIsLoadingBookings(true);
    try {
      const list = await fetchUserBookings(userId);
      if (currentUserRef.current.id === userId) {
        setUserBookings(list);
      }
    } catch {
      // Giữ danh sách hiện tại nếu tạm thời gián đoạn
    } finally {
      if (!silent) setIsLoadingBookings(false);
    }
  }, []);

  // Tải danh sách nhật ký sự kiện
  const loadAuditLogs = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const logs = await fetchAuditLogs(50);
      setAuditLogs(logs);
    } catch {
      // Bỏ qua khi đang làm mới ngầm
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  const refreshAllAuthoritativeData = useCallback(async () => {
    await Promise.all([
      loadEvents(true),
      loadUserBookings(currentUserRef.current.id, true),
      loadAuditLogs(),
    ]);
  }, [loadEvents, loadUserBookings, loadAuditLogs]);

  // Theo dõi tìm kiếm, danh mục, sắp xếp
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadEvents();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  // Theo dõi đổi tài khoản
  useEffect(() => {
    currentUserRef.current = currentUser;
    void loadUserBookings(currentUser.id);
  }, [currentUser, loadUserBookings]);

  // Kết nối SignalR thời gian thực & tự động đồng bộ lại REST khi kết nối lại
  useEffect(() => {
    let disposed = false;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl('/hubs/tickets')
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    hubConnectionRef.current = connection;

    connection.on('EventTicketsUpdated', (payload: SignalREventTicketsUpdated) => {
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === payload.eventId
            ? {
                ...ev,
                remainingTickets: payload.remainingTickets,
                totalTickets: payload.totalTickets,
                isSoldOut: payload.remainingTickets <= 0,
                isAlmostSoldOut:
                  payload.remainingTickets > 0 && payload.remainingTickets <= 5,
              }
            : ev
        )
      );

      setModalEvent((prev) =>
        prev && prev.id === payload.eventId
          ? {
              ...prev,
              remainingTickets: payload.remainingTickets,
              totalTickets: payload.totalTickets,
              isSoldOut: payload.remainingTickets <= 0,
              isAlmostSoldOut:
                payload.remainingTickets > 0 && payload.remainingTickets <= 5,
            }
          : prev
      );

      setRecentlyUpdatedEventId(payload.eventId);
      setTimeout(() => {
        setRecentlyUpdatedEventId((curr) => (curr === payload.eventId ? null : curr));
      }, 900);

      // Cập nhật bảng nhật ký tự động sau khi dịch vụ ghi nhật ký hoàn tất
      setTimeout(() => {
        void loadAuditLogs();
      }, 450);
      setTimeout(() => {
        void loadAuditLogs();
      }, 1400);
    });

    connection.on('BookingStatusUpdated', (payload: SignalRBookingStatusUpdated) => {
      if (payload.userId !== currentUserRef.current.id) return;

      setUserBookings((prev) => {
        const exists = prev.some((b) => b.bookingId === payload.bookingId);
        if (!exists) {
          void loadUserBookings(currentUserRef.current.id, true);
          return prev;
        }
        return prev.map((b) =>
          b.bookingId === payload.bookingId
            ? {
                ...b,
                status: payload.status,
                failureReason: payload.failureReason,
                updatedAt: payload.processedAt,
              }
            : b
        );
      });

      setActiveModalBooking((prev) =>
        prev && prev.bookingId === payload.bookingId
          ? {
              ...prev,
              status: payload.status,
              failureReason: payload.failureReason,
              updatedAt: payload.processedAt,
            }
          : prev
      );

      if (payload.status === 'Confirmed') {
        pushToast(
          'success',
          'Đặt vé thành công!',
          `Đơn #${formatShortCode(payload.bookingId)} (${payload.quantity} vé - ${payload.eventTitle}) đã được xác nhận.`
        );
      } else if (payload.status === 'Rejected') {
        pushToast(
          'error',
          'Đặt vé không thành công',
          payload.failureReason ||
            `Đơn #${formatShortCode(payload.bookingId)} không đủ điều kiện xác nhận.`
        );
      }

      void loadUserBookings(currentUserRef.current.id, true);
    });

    connection.onreconnecting(() => {
      if (!disposed) setConnectionState('reconnecting');
    });

    // QUY TẮC CHUẨN: Khi SignalR kết nối lại (onreconnected), gọi lại JoinUserGroup VÀ đồng bộ REST API
    connection.onreconnected(async () => {
      if (disposed) return;
      setConnectionState('connected');
      try {
        await connection.invoke('JoinUserGroup', currentUserRef.current.id);
      } catch {
        // Bỏ qua nếu đang đóng
      }
      await Promise.all([
        fetchEvents({ search: '', category: 'Tất cả', sortBy: 'date_asc' }).then((res) =>
          setEvents(res.items)
        ),
        loadUserBookings(currentUserRef.current.id, true),
        loadAuditLogs(),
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
        await connection.invoke('JoinUserGroup', currentUserRef.current.id);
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
  }, [loadAuditLogs, loadUserBookings, pushToast]);

  // Xử lý chuyển tài khoản nhanh (1 cú bấm)
  const handleSwitchAccount = async (nextAccount: UserAccount) => {
    if (nextAccount.id === currentUser.id) return;
    const previousId = currentUser.id;
    setCurrentUser(nextAccount);

    const conn = hubConnectionRef.current;
    if (conn && conn.state === signalR.HubConnectionState.Connected) {
      try {
        await conn.invoke('LeaveUserGroup', previousId);
        await conn.invoke('JoinUserGroup', nextAccount.id);
      } catch {
        // Sẽ tự động đồng bộ lại khi kết nối ổn định
      }
    }

    pushToast(
      'info',
      `Đã chuyển sang tài khoản ${nextAccount.fullName}`,
      'Danh sách vé điện tử và thông báo trực tiếp hiện đang đồng bộ theo tài khoản này.'
    );
  };

  // Mở hộp thoại đặt vé
  const handleOpenBookingModal = (event: EventItem) => {
    setModalEvent(event);
    setActiveModalBooking(null);
    setBookingSubmitError(null);
  };

  // Gửi yêu cầu đặt vé từ hộp thoại người dùng
  const handleSubmitBooking = async (
    eventId: string,
    quantity: number,
    transactionKey: string
  ) => {
    setIsSubmittingBooking(true);
    setBookingSubmitError(null);

    try {
      const accepted = await createBooking(
        {
          eventId,
          userId: currentUser.id,
          quantity,
        },
        transactionKey
      );

      pushToast(
        'info',
        'Đã tiếp nhận yêu cầu đặt vé!',
        'Hệ thống đang kiểm tra và xác nhận...'
      );

      const initialDetail = await fetchBookingById(accepted.bookingId);
      setActiveModalBooking(initialDetail);
      void loadUserBookings(currentUser.id, true);

      // Nếu thông báo SignalR hoàn tất ngay trong lúc vừa mở, kiểm tra đối chiếu REST ngắn để không bỏ lỡ
      if (initialDetail.status === 'Pending') {
        setTimeout(async () => {
          try {
            const synced = await fetchBookingById(accepted.bookingId);
            setActiveModalBooking((curr) =>
              curr && curr.bookingId === synced.bookingId ? synced : curr
            );
            if (synced.status !== 'Pending') {
              void loadEvents(true);
              void loadUserBookings(currentUserRef.current.id, true);
            }
          } catch {
            // Bỏ qua
          }
        }, 1800);
      }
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

  const pendingCount = userBookings.filter((b) => b.status === 'Pending').length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <HeaderNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        currentUser={currentUser}
        onSelectUser={handleSwitchAccount}
        ticketCount={userBookings.length}
        pendingCount={pendingCount}
        connectionState={connectionState}
      />

      {/* Thông báo nổi góc màn hình */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl p-4 shadow-xl border backdrop-blur-md flex items-start gap-3 transition-all ${
              t.tone === 'success'
                ? 'bg-white/95 border-emerald-200 text-slate-900'
                : t.tone === 'error'
                ? 'bg-white/95 border-rose-200 text-slate-900'
                : 'bg-slate-900/95 border-slate-700 text-white'
            }`}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : t.tone === 'error' ? (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-snug">{t.title}</p>
              <p
                className={`text-xs mt-0.5 leading-relaxed ${
                  t.tone === 'info' ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {t.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Đóng thông báo"
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Nội dung chính */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'explore' && (
          <ExploreEventsView
            events={events}
            isLoading={isLoadingEvents}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            recentlyUpdatedEventId={recentlyUpdatedEventId}
            onOpenBookingModal={handleOpenBookingModal}
          />
        )}

        {activeTab === 'my-tickets' && (
          <MyTicketsView
            currentUser={currentUser}
            bookings={userBookings}
            isLoading={isLoadingBookings}
            onRefresh={() => void loadUserBookings(currentUser.id)}
            onExploreEvents={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'system-test' && (
          <SystemLabView
            events={events}
            currentUser={currentUser}
            auditLogs={auditLogs}
            isLoadingAudit={isLoadingAudit}
            onRefreshAudit={loadAuditLogs}
            onRefreshAllData={refreshAllAuthoritativeData}
          />
        )}
      </main>

      {/* Chân trang */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p className="font-semibold text-slate-700">
            VéViệt — Hệ thống đặt vé sự kiện trực tuyến phân tán
          </p>
          <p>Đề tài 03 · Môn Phát triển ứng dụng phân tán · Giao diện tiếng Việt chuẩn hóa</p>
        </div>
      </footer>

      {/* Hộp thoại Đặt vé */}
      <BookingModal
        event={modalEvent}
        currentUser={currentUser}
        activeBooking={activeModalBooking}
        isSubmitting={isSubmittingBooking}
        submitError={bookingSubmitError}
        onClose={() => {
          setModalEvent(null);
          setActiveModalBooking(null);
          setBookingSubmitError(null);
        }}
        onSubmitBooking={handleSubmitBooking}
        onGoToMyTickets={() => {
          setModalEvent(null);
          setActiveModalBooking(null);
          setActiveTab('my-tickets');
        }}
      />
    </div>
  );
};
