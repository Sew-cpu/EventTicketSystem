import React from 'react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { BookingStatusCode } from '../types';

interface StatusBadgeProps {
  status: BookingStatusCode;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const padding = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-xs sm:text-sm';

  if (status === 'Confirmed') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 ${padding}`}
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        Đặt vé thành công
      </span>
    );
  }

  if (status === 'Rejected') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold bg-rose-50 text-rose-700 border border-rose-200 ${padding}`}
      >
        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
        Đặt vé không thành công
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold bg-amber-50 text-amber-800 border border-amber-200 ${padding}`}
    >
      <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
      Đang chờ xác nhận
    </span>
  );
};
