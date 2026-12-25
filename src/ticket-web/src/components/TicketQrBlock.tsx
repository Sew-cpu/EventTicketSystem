import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, CalendarPlus, ExternalLink } from 'lucide-react';
import { BookingDetail } from '../types';
import {
  buildChildTicketCodes,
  buildGoogleCalendarUrl,
  downloadIcsCalendar,
  downloadTicketAsPng,
  getUnifiedOrderCode,
} from '../utils/formatters';

interface TicketQrBlockProps {
  booking: BookingDetail;
  holderName: string;
  compact?: boolean;
  onNotify?: (tone: 'info' | 'success' | 'error', title: string, message: string) => void;
}

export const TicketQrBlock: React.FC<TicketQrBlockProps> = ({
  booking,
  holderName,
  compact = false,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const orderCode = getUnifiedOrderCode(booking);
  const childCodes = buildChildTicketCodes(orderCode, booking.quantity);

  useEffect(() => {
    let cancelled = false;
    // Điểm 6: Nội dung QR dùng đúng mã đơn thống nhất (orderCode) khớp với mọi nơi trên giao diện
    const qrPayload = JSON.stringify({
      issuer: 'VeViet',
      orderCode,
      tickets: childCodes,
      quantity: booking.quantity,
      eventId: booking.eventId,
    });

    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        // Bỏ qua nếu không tạo được QR
      });

    return () => {
      cancelled = true;
    };
  }, [booking.eventId, booking.quantity, childCodes.join(','), orderCode]);

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await downloadTicketAsPng(booking, qrDataUrl, holderName);
      onNotify?.(
        'success',
        'Đã tải vé điện tử',
        `Tệp ảnh vé VeViet-${orderCode}.png đã được tải xuống thiết bị của bạn.`
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadIcs = () => {
    downloadIcsCalendar(booking);
    onNotify?.(
      'success',
      'Đã tải tệp lịch sự kiện',
      `Tệp lịch Lich-Su-Kien-${orderCode}.ics đã sẵn sàng thêm vào lịch của bạn.`
    );
  };

  return (
    <div className="flex flex-col items-center text-center space-y-3 w-full">
      <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Mã QR đơn vé ${orderCode}`}
            className={compact ? 'w-32 h-32' : 'w-36 h-36'}
          />
        ) : (
          <div
            className={`${
              compact ? 'w-32 h-32' : 'w-36 h-36'
            } bg-slate-100 rounded-xl animate-pulse`}
          />
        )}
      </div>

      <div className="space-y-1">
        <p className="text-xs text-slate-600 font-medium">Mã đơn / Mã nhập tay</p>
        <p className="text-sm font-mono font-extrabold text-slate-900 tracking-wider select-all">
          {orderCode}
        </p>
        {booking.quantity > 1 && (
          <p className="text-[11px] font-mono text-slate-600">
            Vé con: {childCodes[0]} → {childCodes[childCodes.length - 1]}
          </p>
        )}
      </div>

      <div className="w-full max-w-[240px] flex flex-col gap-1.5 pt-1">
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={downloading || !qrDataUrl}
          className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <Download className="w-3.5 h-3.5" />
          {downloading ? 'Đang tạo ảnh vé…' : 'Tải vé (Ảnh PNG)'}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Lịch (.ics)
          </button>

          <a
            href={buildGoogleCalendarUrl(booking)}
            target="_blank"
            rel="noreferrer"
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            Lịch Google
            <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
          </a>
        </div>
      </div>
    </div>
  );
};
