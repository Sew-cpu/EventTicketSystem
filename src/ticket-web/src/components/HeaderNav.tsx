import React from 'react';
import { Ticket, Compass, FlaskConical, UserCheck } from 'lucide-react';
import { RealtimeConnectionState, TabKey, UserAccount } from '../types';
import { VIETNAMESE_ACCOUNTS } from '../utils/formatters';

interface HeaderNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  currentUser: UserAccount;
  onSelectUser: (user: UserAccount) => void;
  ticketCount: number;
  pendingCount: number;
  connectionState: RealtimeConnectionState;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeTab,
  onSelectTab,
  currentUser,
  onSelectUser,
  ticketCount,
  pendingCount,
  connectionState,
}) => {
  const connectionBadge = (() => {
    if (connectionState === 'connected') {
      return {
        label: 'Trực tuyến',
        dotClass: 'bg-emerald-500 ring-4 ring-emerald-500/20',
        textClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      };
    }
    if (connectionState === 'reconnecting') {
      return {
        label: 'Đang kết nối lại...',
        dotClass: 'bg-amber-500 animate-ping',
        textClass: 'text-amber-800 bg-amber-50 border-amber-200',
      };
    }
    return {
      label: 'Mất kết nối',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700 bg-rose-50 border-rose-200',
    };
  })();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between py-3 gap-3">
          {/* Thương hiệu VéViệt + Trạng thái kết nối */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSelectTab('explore')}
              className="flex items-center gap-3 text-left group"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform">
                <Ticket className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-extrabold tracking-tight text-slate-900">
                    Vé<span className="text-emerald-600">Việt</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${connectionBadge.textClass}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${connectionBadge.dotClass}`} />
                    {connectionBadge.label}
                  </span>
                </div>
                <p className="text-xs text-slate-500">Đặt vé sự kiện trực tuyến</p>
              </div>
            </button>
          </div>

          {/* 3 mục điều hướng chính */}
          <nav className="flex items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl self-start lg:self-auto overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => onSelectTab('explore')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${
                activeTab === 'explore'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Compass className="w-4 h-4" />
              Khám phá sự kiện
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('my-tickets')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${
                activeTab === 'my-tickets'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-4 h-4" />
              Vé của tôi
              {ticketCount > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold ${
                    pendingCount > 0
                      ? 'bg-amber-500 text-white animate-pulse'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {ticketCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('system-test')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${
                activeTab === 'system-test'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="w-4 h-4" />
              Kiểm thử hệ thống
            </button>
          </nav>

          {/* Bộ chọn nhanh tài khoản người dùng (1 cú bấm) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-slate-500 font-medium mr-1 hidden sm:inline-flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              Tài khoản:
            </span>
            {VIETNAMESE_ACCOUNTS.map((acc) => {
              const selected = acc.id === currentUser.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onSelectUser(acc)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    selected
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {acc.avatarInitials}
                  </span>
                  {acc.fullName}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
};
