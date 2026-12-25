import React, { useRef } from 'react';
import { X, FileText, RotateCcw, HelpCircle, BookOpen } from 'lucide-react';
import { PolicyDocType } from '../types';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface PolicyModalProps {
  docType: PolicyDocType | null;
  onClose: () => void;
}

export const PolicyModal: React.FC<PolicyModalProps> = ({ docType, onClose }) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const understandBtnRef = useRef<HTMLButtonElement | null>(null);

  useAccessibleModal({
    isOpen: Boolean(docType),
    onClose,
    containerRef: modalRef,
    initialFocusRef: understandBtnRef,
  });

  if (!docType) return null;

  const content = (() => {
    switch (docType) {
      case 'terms':
        return {
          icon: <FileText className="w-5 h-5 text-emerald-600" />,
          title: 'Điều khoản sử dụng dịch vụ VéViệt',
          sections: [
            {
              heading: '1. Phạm vi hoạt động & Thanh toán mô phỏng',
              body: 'VéViệt vận hành theo chế độ thanh toán mô phỏng phục vụ mục đích học tập và trình diễn hệ thống đặt vé sự kiện phân tán. Mọi lựa chọn phương thức thanh toán chỉ được ghi nhận vào đơn vé và không thu tiền thật của người dùng.',
            },
            {
              heading: '2. Quy định về mã đơn & vé điện tử QR',
              body: 'Mỗi đơn vé được xác nhận sẽ được cấp một mã đơn duy nhất (dạng VV-YYMM-XXXXXX) kèm mã QR tương ứng trong mục "Vé của tôi". Bạn có thể dùng mã này để tra cứu trạng thái đơn hoặc tải ảnh vé về thiết bị.',
            },
            {
              heading: '3. Quy trình tiếp nhận & xác nhận vé',
              body: 'Sau khi bạn hoàn tất bước xác nhận đặt vé, hệ thống sẽ kiểm tra số lượng vé còn lại thực tế và tự động chuyển trạng thái từ "Đang xử lý" sang "Đã xác nhận" ngay trên màn hình.',
            },
          ],
        };
      case 'refund':
        return {
          icon: <RotateCcw className="w-5 h-5 text-emerald-600" />,
          title: 'Chính sách hủy vé (Đơn thanh toán mô phỏng)',
          sections: [
            {
              heading: '1. Thời hạn hủy đơn vé trực tuyến',
              body: 'Người đặt có thể chủ động hủy đơn đang xử lý hoặc đã xác nhận trực tiếp tại mục "Vé của tôi" tối thiểu 24 giờ trước thời điểm sự kiện bắt đầu. Các sự kiện còn dưới 24 giờ trước giờ mở màn sẽ khóa thao tác hủy trực tuyến.',
            },
            {
              heading: '2. Hoàn lại số lượng vé ngay lập tức (Không phát sinh giao dịch tiền thật)',
              body: 'Do toàn bộ đơn đặt vé trên hệ thống là thanh toán mô phỏng (không thu tiền thật), hệ thống không phát sinh thủ tục hoàn tiền ngân hàng. Ngay khi bạn xác nhận hủy đơn hợp lệ, đơn mô phỏng sẽ chuyển sang trạng thái "Đã hủy" và hoàn trả lại đúng số lượng vé vào quỹ vé sự kiện ngay lập tức.',
            },
          ],
        };
      case 'faq':
        return {
          icon: <HelpCircle className="w-5 h-5 text-emerald-600" />,
          title: 'Câu hỏi thường gặp',
          sections: [
            {
              heading: 'Hệ thống có trừ tiền thật khi tôi bấm Xác nhận đặt vé không?',
              body: 'Hoàn toàn không. Bước chọn hình thức thanh toán (Chuyển khoản QR / Thẻ ngân hàng / Ví điện tử) là thanh toán mô phỏng không thu tiền thật.',
            },
            {
              heading: 'Vì sao phí dịch vụ được tính 15.000 ₫ mỗi đơn?',
              body: 'Phí dịch vụ xuất vé điện tử được tính cố định 15.000 ₫ trên mỗi đơn đặt vé (không nhân theo số lượng vé trong cùng một đơn) và được cộng minh bạch vào tổng giá trị đơn mô phỏng.',
            },
            {
              heading: 'Làm sao để tra cứu lại đơn vé bằng mã đơn?',
              body: 'Bạn có thể mở mục "Vé của tôi" và nhập mã đơn (ví dụ VV-2612-XXXXXX) vào ô tra cứu mã đơn để xem chi tiết và mã QR của đơn vé đó.',
            },
          ],
        };
      default:
        return {
          icon: <BookOpen className="w-5 h-5 text-emerald-600" />,
          title: 'Hướng dẫn đặt vé trực tuyến',
          sections: [
            {
              heading: 'Bước 1: Tìm kiếm và chọn sự kiện',
              body: 'Dùng thanh tìm kiếm (hỗ trợ gõ tiếng Việt có dấu hoặc không dấu) hoặc lọc theo Thành phố, Danh mục, Khoảng ngày và Mức giá để chọn sự kiện phù hợp.',
            },
            {
              heading: 'Bước 2: Điền thông tin nhận vé & Thanh toán mô phỏng',
              body: 'Chọn số lượng vé, bấm "Tiếp tục thanh toán", điền họ tên, email, số điện thoại 10 số, chọn phương thức thanh toán mô phỏng và tích đồng ý điều khoản để kích hoạt nút xác nhận.',
            },
            {
              heading: 'Bước 3: Quản lý hoặc hủy vé điện tử QR',
              body: 'Khi đơn được xác nhận, vào mục "Vé của tôi" để xem mã QR, tải ảnh vé PNG, thêm vào lịch hoặc hủy đơn mô phỏng (trước giờ diễn 24 giờ) để hoàn lại số vé.',
            },
          ],
        };
    }
  })();

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {content.icon}
            <h2 id="policy-modal-title" className="text-lg font-extrabold text-slate-900">
              {content.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ thông tin"
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-700 leading-relaxed">
          {content.sections.map((sec) => (
            <div key={sec.heading} className="space-y-1">
              <h3 className="font-bold text-slate-900">{sec.heading}</h3>
              <p>{sec.body}</p>
            </div>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            ref={understandBtnRef}
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
