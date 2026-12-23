import React, { useEffect, useState } from 'react';
import {
  Activity,
  Database,
  Server,
  Layers,
  Users,
  ShieldCheck,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  AuditLogItem,
  BookingDetail,
  EventItem,
  SystemHealthResponse,
  UserAccount,
} from '../types';
import {
  createBooking,
  fetchBookingById,
  fetchEventById,
  fetchSystemReadiness,
  resetDemoTickets,
  triggerPoisonMessageDemo,
} from '../services/api';
import {
  formatCurrencyVnd,
  formatFullTimestamp,
  formatShortCode,
  generateTransactionKey,
  getUserVietnameseName,
} from '../utils/formatters';
import { StatusBadge } from './StatusBadge';

interface SystemLabViewProps {
  events: EventItem[];
  currentUser: UserAccount;
  auditLogs: AuditLogItem[];
  isLoadingAudit: boolean;
  onRefreshAudit: () => Promise<void>;
  onRefreshAllData: () => Promise<void>;
}

const ACOUSTIC_EVENT_ID = '11111111-1111-1111-1111-111111111101';
const FALLBACK_LARGE_EVENT_ID = '11111111-1111-1111-1111-111111111103';

interface RaceTestResult {
  items: BookingDetail[];
  confirmedCount: number;
  rejectedCount: number;
  pendingCount: number;
  remainingAfter: number;
}

interface DuplicateTestResult {
  transactionKey: string;
  firstBookingId: string;
  secondBookingId: string;
  isSameSingleOrder: boolean;
  secondMarkedReplay: boolean;
  correlationId: string;
}

interface PaymentLimitResult {
  booking: BookingDetail;
}

interface PoisonQueueResult {
  messageId: string;
  correlationId: string;
  deadLetterQueue: string;
  message: string;
}

async function waitBookingFinalized(bookingId: string, maxWaitMs = 6000): Promise<BookingDetail> {
  const started = Date.now();
  let latest = await fetchBookingById(bookingId);
  while (latest.status === 'Pending' && Date.now() - started < maxWaitMs) {
    await new Promise((r) => setTimeout(r, 350));
    latest = await fetchBookingById(bookingId);
  }
  return latest;
}

export const SystemLabView: React.FC<SystemLabViewProps> = ({
  events,
  currentUser,
  auditLogs,
  isLoadingAudit,
  onRefreshAudit,
  onRefreshAllData,
}) => {
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [copiedTrace, setCopiedTrace] = useState<string | null>(null);

  const [runningScenario, setRunningScenario] = useState<string | null>(null);
  const [scenarioError, setScenarioError] = useState<string | null>(null);

  const [raceResult, setRaceResult] = useState<RaceTestResult | null>(null);
  const [dupResult, setDupResult] = useState<DuplicateTestResult | null>(null);
  const [paymentResult, setPaymentResult] = useState<PaymentLimitResult | null>(null);
  const [poisonResult, setPoisonResult] = useState<PoisonQueueResult | null>(null);

  const loadHealth = async () => {
    setCheckingHealth(true);
    try {
      const res = await fetchSystemReadiness();
      setHealth(res.data);
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    void loadHealth();
    void onRefreshAudit();
  }, []);

  const handleCopyTrace = async (key: string, trace: string) => {
    try {
      await navigator.clipboard.writeText(trace);
      setCopiedTrace(key);
      setTimeout(() => setCopiedTrace(null), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt chặn quyền clipboard
    }
  };

  const handleResetDemoTickets = async () => {
    setResettingDemo(true);
    setScenarioError(null);
    try {
      await resetDemoTickets();
      await onRefreshAllData();
    } catch (err) {
      setScenarioError(err instanceof Error ? err.message : 'Không thể khôi phục dữ liệu mẫu.');
    } finally {
      setResettingDemo(false);
    }
  };

  // Kịch bản 1: 5 người cùng tranh 3 vé cuối
  const handleRunRaceConditionTest = async () => {
    setRunningScenario('race');
    setScenarioError(null);
    setRaceResult(null);

    try {
      // Đảm bảo sự kiện Đêm Nhạc Acoustic có đúng 3 vé còn lại trước khi bắn 5 yêu cầu đồng thời
      const currentAcoustic = await fetchEventById(ACOUSTIC_EVENT_ID);
      if (currentAcoustic.remainingTickets !== 3) {
        await resetDemoTickets();
      }

      const contenders = ['user-01', 'user-02', 'user-03', 'user-04', 'user-05'];
      const acceptedResponses = await Promise.all(
        contenders.map((uid) =>
          createBooking(
            {
              eventId: ACOUSTIC_EVENT_ID,
              userId: uid,
              quantity: 1,
            },
            generateTransactionKey(`tranhve-${uid}`)
          )
        )
      );

      const settledBookings = await Promise.all(
        acceptedResponses.map((res) => waitBookingFinalized(res.bookingId))
      );

      const afterEvent = await fetchEventById(ACOUSTIC_EVENT_ID);
      await onRefreshAllData();

      setRaceResult({
        items: settledBookings,
        confirmedCount: settledBookings.filter((b) => b.status === 'Confirmed').length,
        rejectedCount: settledBookings.filter((b) => b.status === 'Rejected').length,
        pendingCount: settledBookings.filter((b) => b.status === 'Pending').length,
        remainingAfter: afterEvent.remainingTickets,
      });
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Không thể thực hiện mô phỏng tranh chấp vé.'
      );
    } finally {
      setRunningScenario(null);
    }
  };

  // Kịch bản 2: Kiểm tra chống đặt trùng đơn
  const handleRunDuplicateProtectionTest = async () => {
    setRunningScenario('duplicate');
    setScenarioError(null);
    setDupResult(null);

    try {
      const targetEvent =
        events.find((e) => e.remainingTickets >= 5) ??
        events.find((e) => e.id === FALLBACK_LARGE_EVENT_ID) ??
        events[0];

      const sharedKey = generateTransactionKey('chongtrung');
      const payload = {
        eventId: targetEvent ? targetEvent.id : FALLBACK_LARGE_EVENT_ID,
        userId: currentUser.id,
        quantity: 1,
      };

      const first = await createBooking(payload, sharedKey);
      const second = await createBooking(payload, sharedKey);

      await waitBookingFinalized(first.bookingId, 4500);
      await onRefreshAllData();

      setDupResult({
        transactionKey: sharedKey,
        firstBookingId: first.bookingId,
        secondBookingId: second.bookingId,
        isSameSingleOrder: first.bookingId === second.bookingId,
        secondMarkedReplay: second.isIdempotentReplay,
        correlationId: first.correlationId,
      });
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Không thể thực hiện kiểm tra chống đặt trùng đơn.'
      );
    } finally {
      setRunningScenario(null);
    }
  };

  // Kịch bản 3: Kiểm tra giới hạn thanh toán nội bộ (99 vé)
  const handleRunPaymentLimitTest = async () => {
    setRunningScenario('payment');
    setScenarioError(null);
    setPaymentResult(null);

    try {
      const targetEvent =
        events.find((e) => e.id === FALLBACK_LARGE_EVENT_ID) ?? events[0];

      const accepted = await createBooking(
        {
          eventId: targetEvent ? targetEvent.id : FALLBACK_LARGE_EVENT_ID,
          userId: currentUser.id,
          quantity: 99,
        },
        generateTransactionKey('hanmuc99')
      );

      const settled = await waitBookingFinalized(accepted.bookingId);
      await onRefreshAllData();

      setPaymentResult({ booking: settled });
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Không thể kiểm tra giới hạn thanh toán nội bộ.'
      );
    } finally {
      setRunningScenario(null);
    }
  };

  // Kịch bản 4: Gửi yêu cầu lỗi sang hàng đợi dự phòng
  const handleRunPoisonMessageTest = async () => {
    setRunningScenario('poison');
    setScenarioError(null);
    setPoisonResult(null);

    try {
      const res = await triggerPoisonMessageDemo();
      setPoisonResult(res);
    } catch (err) {
      setScenarioError(
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu kiểm thử hàng đợi dự phòng.'
      );
    } finally {
      setRunningScenario(null);
    }
  };

  const renderComponentHealth = (label: string, status: string | undefined, icon: React.ReactNode) => {
    const ok = status === 'Healthy';
    return (
      <div
        className={`p-4 rounded-2xl border flex items-center justify-between ${
          ok
            ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
            : 'bg-rose-50 border-rose-200 text-rose-950'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              ok ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {icon}
          </div>
          <div>
            <p className="text-sm font-bold">{label}</p>
            <p className={`text-xs font-semibold ${ok ? 'text-emerald-700' : 'text-rose-700'}`}>
              {ok ? 'Đang hoạt động ổn định' : 'Đang tạm ngừng kết nối'}
            </p>
          </div>
        </div>
        <span
          className={`w-3 h-3 rounded-full ${
            ok ? 'bg-emerald-500 ring-4 ring-emerald-500/20' : 'bg-rose-500 animate-ping'
          }`}
        />
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Khu vực 1: Tình trạng máy chủ */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <Activity className="w-3.5 h-3.5" />
              Bảng điều khiển trình diễn & bảo vệ đồ án
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
              Tình trạng máy chủ & Kiểm thử chịu tải phân tán
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Kiểm chứng trực tiếp tính nguyên tử khi tranh chấp vé, chống gửi trùng đơn, hạn mức thanh toán nội bộ và cô lập thông điệp lỗi.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleResetDemoTickets}
              disabled={resettingDemo || runningScenario !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs sm:text-sm font-bold transition-colors disabled:opacity-50"
            >
              <RotateCcw className={`w-4 h-4 ${resettingDemo ? 'animate-spin' : ''}`} />
              Khôi phục số vé mẫu
            </button>

            <button
              type="button"
              onClick={loadHealth}
              disabled={checkingHealth}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${checkingHealth ? 'animate-spin text-emerald-600' : ''}`} />
              Kiểm tra kết nối
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderComponentHealth(
            'Máy chủ Đặt vé',
            health?.components.apiServer.status ?? 'Healthy',
            <Server className="w-5 h-5" />
          )}
          {renderComponentHealth(
            'Cơ sở dữ liệu',
            health?.components.database.status ?? 'Healthy',
            <Database className="w-5 h-5" />
          )}
          {renderComponentHealth(
            'Hàng đợi xử lý',
            health?.components.messageBroker.status ?? 'Healthy',
            <Layers className="w-5 h-5" />
          )}
        </div>
      </section>

      {/* Thông báo lỗi chung nếu có */}
      {scenarioError && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3 text-rose-800">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold">Phát hiện gián đoạn khi chạy kịch bản mô phỏng</p>
            <p className="text-sm mt-0.5">{scenarioError}</p>
          </div>
        </div>
      )}

      {/* Khu vực 2: 4 Kịch bản mô phỏng nhanh (1 bấm ăn ngay) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Kịch bản 1 */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              1. Chống bán lố vé khi tranh chấp đồng thời
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Đưa sự kiện <span className="font-semibold text-slate-800">Đêm Nhạc Acoustic: Mùa Thu Hà Nội</span> về đúng 3 vé cuối, sau đó gửi đồng thời 5 yêu cầu mua 1 vé cùng một thời điểm để kiểm chứng khóa trừ vé nguyên tử.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              disabled={runningScenario !== null}
              onClick={handleRunRaceConditionTest}
              className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {runningScenario === 'race' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang gửi đồng thời 5 yêu cầu đặt vé...
                </>
              ) : (
                'Mô phỏng 5 người cùng tranh 3 vé cuối'
              )}
            </button>

            {raceResult && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                    <p className="text-xs text-emerald-700 font-semibold">Thành công</p>
                    <p className="text-lg font-extrabold text-emerald-800">
                      {raceResult.confirmedCount} đơn
                    </p>
                  </div>
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-2">
                    <p className="text-xs text-rose-700 font-semibold">Bị từ chối</p>
                    <p className="text-lg font-extrabold text-rose-800">
                      {raceResult.rejectedCount} đơn
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2">
                    <p className="text-xs text-slate-500 font-semibold">Số vé còn lại</p>
                    <p className="text-lg font-extrabold text-slate-900">
                      {raceResult.remainingAfter} vé
                    </p>
                  </div>
                </div>

                {raceResult.pendingCount > 0 && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 font-medium">
                    Hiện có {raceResult.pendingCount} đơn đang nằm chờ trong hàng đợi (dịch vụ xử lý đặt vé đang tạm dừng).
                  </p>
                )}

                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {raceResult.items.map((item) => (
                    <div
                      key={item.bookingId}
                      className="flex items-center justify-between text-xs bg-white px-3 py-2 rounded-xl border border-slate-100"
                    >
                      <div>
                        <span className="font-bold text-slate-800">
                          {getUserVietnameseName(item.userId)}
                        </span>
                        <span className="text-slate-400 ml-1.5 font-mono">
                          #{formatShortCode(item.bookingId)}
                        </span>
                      </div>
                      <StatusBadge status={item.status} size="sm" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Kịch bản 2 */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              2. Chống tạo đơn trùng khi bấm đúp hoặc gửi lại
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Gửi liên tiếp 2 yêu cầu đặt vé giống hệt nhau sử dụng chung một mã định danh giao dịch để chứng minh máy chủ chỉ tạo duy nhất 1 đơn vé.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              disabled={runningScenario !== null}
              onClick={handleRunDuplicateProtectionTest}
              className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {runningScenario === 'duplicate' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang gửi 2 yêu cầu cùng mã giao dịch...
                </>
              ) : (
                'Kiểm tra chống đặt trùng đơn'
              )}
            </button>

            {dupResult && (
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center gap-2 text-emerald-800 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {dupResult.isSameSingleOrder
                      ? 'Thành công: Cả 2 lần gửi đều trả về cùng duy nhất 1 mã đơn vé!'
                      : 'Cảnh báo: Phát hiện mã đơn khác nhau'}
                  </span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-100 space-y-1 text-xs text-slate-700">
                  <p>
                    Mã định danh giao dịch:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {dupResult.transactionKey}
                    </span>
                  </p>
                  <p>
                    Kết quả lần gửi 1:{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      #{formatShortCode(dupResult.firstBookingId)}
                    </span>
                  </p>
                  <p>
                    Kết quả lần gửi 2:{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      #{formatShortCode(dupResult.secondBookingId)}
                    </span>{' '}
                    {dupResult.secondMarkedReplay && (
                      <span className="text-emerald-700 font-semibold">
                        (Đã nhận diện yêu cầu trùng, không tạo đơn mới)
                      </span>
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Kịch bản 3 */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-800 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              3. Từ chối vượt hạn mức từ dịch vụ thanh toán nội bộ
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Gửi yêu cầu đặt 99 vé trong một giao dịch để kích hoạt quy tắc kiểm soát hạn mức từ dịch vụ thanh toán nội bộ và đối chiếu thông báo từ chối.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              disabled={runningScenario !== null}
              onClick={handleRunPaymentLimitTest}
              className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {runningScenario === 'payment' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang kiểm tra hạn mức thanh toán 99 vé...
                </>
              ) : (
                'Kiểm tra giới hạn thanh toán nội bộ'
              )}
            </button>

            {paymentResult && (
              <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-mono font-bold text-slate-700">
                    Mã đơn #{formatShortCode(paymentResult.booking.bookingId)} (99 vé)
                  </span>
                  <StatusBadge status={paymentResult.booking.status} size="sm" />
                </div>
                <div className="bg-white rounded-xl p-3 border border-rose-100 text-xs sm:text-sm">
                  <span className="font-semibold text-rose-900">Phản hồi từ dịch vụ thanh toán: </span>
                  <span className="font-bold text-rose-700">
                    {paymentResult.booking.failureReason ||
                      'Đơn đang chờ dịch vụ xử lý xác thực thanh toán...'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Kịch bản 4 */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-800 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              4. Cô lập dữ liệu hỏng sang hàng đợi dự phòng
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Đẩy một gói dữ liệu sai định dạng vào hàng đợi đặt vé để chứng minh dịch vụ xử lý không bị treo lặp vô hạn mà chuyển thẳng sang hàng đợi dự phòng.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              disabled={runningScenario !== null}
              onClick={handleRunPoisonMessageTest}
              className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {runningScenario === 'poison' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang gửi gói dữ liệu lỗi để kiểm thử...
                </>
              ) : (
                'Gửi yêu cầu lỗi sang hàng đợi dự phòng'
              )}
            </button>

            {poisonResult && (
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 space-y-2.5 text-xs sm:text-sm">
                <p className="font-bold text-amber-950">{poisonResult.message}</p>
                <p className="text-xs text-amber-900">
                  Mã truy vết:{' '}
                  <span className="font-mono font-bold">{poisonResult.correlationId}</span>
                </p>
                <div className="bg-white rounded-xl p-3 border border-amber-200 text-xs text-slate-700 space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    Hướng dẫn kiểm tra trên trình quản trị hàng đợi:
                  </p>
                  <p>
                    Mở trang quản trị hàng đợi và kiểm tra mục hàng đợi lỗi{' '}
                    <span className="font-mono font-bold text-rose-700">
                      {poisonResult.deadLetterQueue}
                    </span>{' '}
                    để thấy thông điệp lỗi đã được cách ly an toàn.
                  </p>
                  <a
                    href="http://localhost:15672"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-bold pt-1"
                  >
                    Mở trang quản trị hàng đợi (http://localhost:15672)
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Khu vực 3: Nhật ký sự kiện tự động */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Nhật ký sự kiện tự động
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Các bản ghi được dịch vụ ghi nhật ký độc lập thu thập theo thời gian thực khi mỗi đơn đặt vé hoàn tất xử lý.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onRefreshAudit()}
            disabled={isLoadingAudit}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingAudit ? 'animate-spin text-emerald-600' : ''}`} />
            Làm mới nhật ký
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-10 text-center text-sm text-slate-500">
            Chưa có bản ghi nhật ký sự kiện nào. Hãy đặt thử một vé hoặc bấm chạy một kịch bản mô phỏng ở trên!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 pr-4">Thời gian ghi nhận</th>
                  <th className="py-3 px-4">Kết quả sự kiện</th>
                  <th className="py-3 px-4">Thông tin đơn vé</th>
                  <th className="py-3 px-4">Mã đơn</th>
                  <th className="py-3 pl-4 text-right">Mã truy vết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {auditLogs.map((log) => {
                  const isConfirmed = log.status === 'Confirmed';
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-4 whitespace-nowrap text-xs text-slate-600 font-medium">
                        {formatFullTimestamp(log.loggedAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isConfirmed ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Xác nhận vé thành công
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <XCircle className="w-3.5 h-3.5 text-rose-600" />
                              Từ chối đặt vé
                            </span>
                            {log.failureReason && (
                              <p className="text-xs text-rose-600 font-medium max-w-xs whitespace-normal">
                                {log.failureReason}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 line-clamp-1">{log.eventTitle}</p>
                        <p className="text-xs text-slate-500">
                          {getUserVietnameseName(log.userId)} · {log.quantity} vé ·{' '}
                          <span className="font-semibold text-slate-700">
                            {formatCurrencyVnd(log.totalAmountVnd)}
                          </span>
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs font-bold text-slate-700">
                        #{formatShortCode(log.bookingId)}
                      </td>
                      <td className="py-3.5 pl-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-500">
                            {log.correlationId}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTrace(log.id, log.correlationId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-semibold transition-colors"
                          >
                            {copiedTrace === log.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                Đã chép
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Sao chép
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
