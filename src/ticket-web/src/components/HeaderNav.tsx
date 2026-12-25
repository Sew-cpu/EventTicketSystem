import React, { useEffect, useRef, useState } from 'react';
import {
  Ticket,
  Compass,
  FlaskConical,
  Menu,
  X,
  ChevronDown,
  LogIn,
  LogOut,
  Check,
} from 'lucide-react';
import { AuthSession, RealtimeConnectionState, TabKey, UserAccount } from '../types';
import {
  VIETNAMESE_DEMO_ACCOUNTS,
  getInitialsFromName,
  getShortVietnameseName,
} from '../utils/formatters';

interface HeaderNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  demoMode: boolean;
  onToggleDemoMode: () => void;
  authSession: AuthSession | null;
  currentDemoUser: UserAccount;
  onSelectDemoUser: (user: UserAccount) => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  usableTicketCount: number;
  connectionState: RealtimeConnectionState;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeTab,
  onSelectTab,
  demoMode,
  onToggleDemoMode,
  authSession,
  currentDemoUser,
  onSelectDemoUser,
  onOpenAuthModal,
  onLogout,
  usableTicketCount,
  connectionState,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [demoDropdownOpen, setDemoDropdownOpen] = useState(false);
  const rightAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (rightAreaRef.current && !rightAreaRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
        setDemoDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const connectionBadge = (() => {
    if (connectionState === 'connected') {
      return {
        label: 'Trực tuyến',
        dotClass: 'bg-emerald-500',
        textClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      };
    }
    if (connectionState === 'reconnecting') {
      return {
        label: 'Đang kết nối…',
        dotClass: 'bg-amber-500 animate-ping',
        textClass: 'text-amber-800 bg-amber-50 border-amber-200',
      };
    }
    return {
      label: 'Ngắt kết nối',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700 bg-rose-50 border-rose-200',
    };
  })();

  const isExploreActive = activeTab === 'explore' || activeTab === 'event-detail';

  const handleNavClick = (tab: TabKey) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
    setDemoDropdownOpen(false);
    setUserDropdownOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Trái: Logo VéViệt + Badge Trực tuyến giữ đúng 1 dòng */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('explore')}
              className="flex items-center gap-2 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xl shrink-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform shrink-0">
                <Ticket className="w-5 h-5" />
              </div>
              <div className="leading-tight">
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 block whitespace-nowrap">
                  Vé<span className="text-emerald-600">Việt</span>
                </span>
                <span className="text-[11px] text-slate-600 hidden xl:block whitespace-nowrap">
                  Đặt vé sự kiện trực tuyến
                </span>
              </div>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${connectionBadge.textClass}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${connectionBadge.dotClass}`} />
              {connectionBadge.label}
            </span>
          </div>

          {/* Giữa: Điều hướng chính (chỉ gồm 2 mục người dùng gọn gàng trên Desktop >= 1024px) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl shrink-0"
          >
            <button
              type="button"
              onClick={() => handleNavClick('explore')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isExploreActive
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              Khám phá sự kiện
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('my-tickets')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                activeTab === 'my-tickets'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-4 h-4 shrink-0" />
              Vé của tôi
              {/* Điểm 5: Chỉ đếm vé sắp diễn ra & đã xác nhận (vé dùng được); bằng 0 thì ẩn badge */}
              {usableTicketCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                  {usableTicketCount}
                </span>
              )}
            </button>
          </nav>

          {/* Phải: Gom công cụ Demo vào 1 menu thả xuống "Demo" + Nút Đăng nhập hoặc Hồ sơ thật */}
          <div
            className="hidden lg:flex items-center gap-2 shrink-0"
            ref={rightAreaRef}
          >
            {/* Điểm 1: Khi bật chế độ Demo, gom Kiểm thử hệ thống + Chuyển tài khoản demo vào 1 menu "Demo" gọn */}
            {demoMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setDemoDropdownOpen((o) => !o);
                    setUserDropdownOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    activeTab === 'system-test'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-950'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                  <span>Demo</span>
                  {!authSession && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold ${
                        activeTab === 'system-test'
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-200/80 text-amber-950'
                      }`}
                      title={`Đang xem tài khoản demo: ${currentDemoUser.fullName}`}
                    >
                      {currentDemoUser.avatarInitials} ·{' '}
                      {getShortVietnameseName(currentDemoUser.fullName)}
                    </span>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>

                {demoDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                    <button
                      type="button"
                      onClick={() => handleNavClick('system-test')}
                      className={`w-full px-4 py-2.5 text-left text-sm font-bold flex items-center gap-2 hover:bg-amber-50 ${
                        activeTab === 'system-test'
                          ? 'text-emerald-700 bg-emerald-50/60'
                          : 'text-slate-900'
                      }`}
                    >
                      <FlaskConical className="w-4 h-4 text-amber-600 shrink-0" />
                      Mở Kiểm thử hệ thống
                    </button>

                    <div className="my-1.5 border-t border-slate-100" />
                    <p className="px-4 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {authSession
                        ? 'Đang đăng nhập tài khoản thật'
                        : 'Chuyển tài khoản demo'}
                    </p>

                    {!authSession &&
                      VIETNAMESE_DEMO_ACCOUNTS.map((acc) => {
                        const isSelected = acc.id === currentDemoUser.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              onSelectDemoUser(acc);
                              setDemoDropdownOpen(false);
                            }}
                            className={`w-full px-4 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-slate-50 ${
                              isSelected
                                ? 'text-emerald-700 bg-emerald-50/50 font-bold'
                                : 'text-slate-700'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px] flex items-center justify-center">
                                {acc.avatarInitials}
                              </span>
                              {acc.fullName}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                        );
                      })}

                    <div className="mt-1.5 pt-1.5 border-t border-slate-100 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          setDemoDropdownOpen(false);
                          onToggleDemoMode();
                        }}
                        className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 text-left"
                      >
                        Tắt chế độ Demo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Điểm 5: Danh tính rõ ràng một nghĩa */}
            {authSession ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUserDropdownOpen((o) => !o);
                    setDemoDropdownOpen(false);
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <span className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitialsFromName(authSession.user.fullName)}
                  </span>
                  <span
                    className="max-w-[150px] truncate"
                    title={authSession.user.fullName}
                  >
                    {authSession.user.fullName}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-sm font-bold text-slate-900 break-words">
                        {authSession.user.fullName}
                      </p>
                      <p className="text-xs text-slate-600 break-all">
                        {authSession.user.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavClick('my-tickets')}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-emerald-600" />
                        Vé của tôi
                      </span>
                      {usableTicketCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          {usableTicketCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        onLogout();
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                Đăng nhập / Đăng ký
              </button>
            )}
          </div>

          {/* Màn hình < 1024px (360px, 768px): Huy hiệu nhỏ + Nút Hamburger chuẩn 44×44px, không bao giờ tràn */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            {demoMode && (
              <span className="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-extrabold whitespace-nowrap">
                Demo
              </span>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Đóng trình đơn' : 'Mở trình đơn điều hướng'}
              aria-expanded={mobileMenuOpen}
              className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Ngăn điều hướng trên Mobile / Tablet (< 1024px) */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-lg">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => handleNavClick('explore')}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-left text-sm font-bold flex items-center gap-2.5 ${
                isExploreActive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Compass className="w-4 h-4" />
              Khám phá sự kiện
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('my-tickets')}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-left text-sm font-bold flex items-center justify-between ${
                activeTab === 'my-tickets'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Ticket className="w-4 h-4" />
                Vé của tôi
              </span>
              {usableTicketCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                  {usableTicketCount}
                </span>
              )}
            </button>

            {demoMode && (
              <button
                type="button"
                onClick={() => handleNavClick('system-test')}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-left text-sm font-bold flex items-center gap-2.5 ${
                  activeTab === 'system-test'
                    ? 'bg-amber-50 text-amber-900'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FlaskConical className="w-4 h-4 text-amber-600" />
                Kiểm thử hệ thống (Demo)
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            {authSession ? (
              <div className="flex items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 break-words">
                    {authSession.user.fullName}
                  </p>
                  <p className="text-xs text-slate-600 break-all">
                    {authSession.user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold whitespace-nowrap"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <>
                {demoMode && (
                  <div className="space-y-1.5 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                    <p className="text-xs font-bold text-amber-900">
                      Tài khoản demo đang chọn:
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {VIETNAMESE_DEMO_ACCOUNTS.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            onSelectDemoUser(acc);
                            setMobileMenuOpen(false);
                          }}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-bold border ${
                            acc.id === currentDemoUser.id
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {acc.avatarInitials} · {acc.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuthModal();
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  Đăng nhập / Đăng ký
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
