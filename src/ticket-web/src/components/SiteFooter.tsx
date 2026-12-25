import React from 'react';
import { Ticket, Phone, Mail, Clock, FlaskConical } from 'lucide-react';
import { PolicyDocType } from '../types';

interface SiteFooterProps {
  demoMode: boolean;
  onToggleDemoMode: () => void;
  onOpenPolicy: (doc: PolicyDocType) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({
  demoMode,
  onToggleDemoMode,
  onOpenPolicy,
}) => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-white border-t border-slate-200 mt-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-slate-100">
          {/* Cột 1: Thương hiệu */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white">
                <Ticket className="w-4 h-4" />
              </div>
              <span className="text-lg font-extrabold text-slate-900">
                Vé<span className="text-emerald-600">Việt</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Nền tảng đặt vé sự kiện trực tuyến tại Việt Nam. Phát hành vé điện tử mã QR chính thức cho các chương trình âm nhạc, hội thảo, triển lãm và thể thao.
            </p>
          </div>

          {/* Cột 2: Chính sách & Hỗ trợ khách hàng (không link chết) */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              Quy định & Hướng dẫn
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('guide')}
                  className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
                >
                  Hướng dẫn đặt vé trực tuyến
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('terms')}
                  className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
                >
                  Điều khoản sử dụng dịch vụ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('refund')}
                  className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
                >
                  Chính sách hoàn & hủy vé
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy('faq')}
                  className="text-slate-600 hover:text-emerald-700 font-medium transition-colors"
                >
                  Câu hỏi thường gặp
                </button>
              </li>
            </ul>
          </div>

          {/* Cột 3: Liên hệ hỗ trợ */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              Liên hệ hỗ trợ khách hàng
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Tổng đài: <strong className="text-slate-900">1900 6868</strong> (1.000 ₫/phút)
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Email:{' '}
                  <a
                    href="mailto:hotro@veviet.vn"
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    hotro@veviet.vn
                  </a>
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Thời gian hỗ trợ: 08:00 – 22:00 tất cả các ngày</span>
              </li>
            </ul>
          </div>
        </div>

        {/* NICE-TO-HAVE 8 & MUST-FIX 7: Chuỗi bản quyền có khoảng trắng rõ ràng trong cả text nền */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <p>{`© ${currentYear} VéViệt — Đặt vé sự kiện trực tuyến. Bảo lưu mọi quyền.`}</p>

          <button
            type="button"
            onClick={onToggleDemoMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              demoMode
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Chế độ demo: {demoMode ? 'Đang bật' : 'Tắt'}
          </button>
        </div>
      </div>
    </footer>
  );
};
