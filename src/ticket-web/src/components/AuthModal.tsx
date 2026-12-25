import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  LogIn,
  UserPlus,
  KeyRound,
  Loader2,
  CheckCircle2,
  XCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AuthSession } from '../types';
import {
  loginAccount,
  registerAccount,
  requestPasswordResetOtp,
  resetAccountPassword,
} from '../services/api';
import {
  isStrongPassword,
  isValidEmail,
  isValidVietnamPhone,
  normalizeVietnamPhone,
} from '../utils/formatters';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface AuthModalProps {
  isOpen: boolean;
  demoMode: boolean;
  logoutNonce: number;
  onClose: () => void;
  onAuthenticated: (session: AuthSession, mode: 'login' | 'register') => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  demoMode,
  logoutNonce,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // MUST-FIX 4: Trạng thái bước xác thực OTP 6 số cho Quên mật khẩu
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const clearSensitiveFields = () => {
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setDemoOtpHint(null);
  };

  // MUST-FIX 3: Xóa sạch mật khẩu khi đóng hộp thoại, chuyển tab, hoặc sau khi đăng xuất
  useEffect(() => {
    if (!isOpen) {
      clearSensitiveFields();
      setOtpStep('request');
      setErrorMsg(null);
      setSuccessMsg(null);
      setFieldErrors({});
    }
  }, [isOpen]);

  useEffect(() => {
    clearSensitiveFields();
    setOtpStep('request');
    setErrorMsg(null);
    setSuccessMsg(null);
    setFieldErrors({});
  }, [mode, logoutNonce]);

  useAccessibleModal({
    isOpen,
    onClose: () => {
      if (!isLoading) onClose();
    },
    containerRef: modalContainerRef,
    initialFocusRef: closeButtonRef,
    disableEscape: isLoading,
  });

  if (!isOpen) return null;

  const handleRequestOtp = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const errs: Record<string, string> = {};

    if (!email.trim() || !isValidEmail(email)) {
      errs.email = 'Vui lòng nhập địa chỉ email hợp lệ.';
    }
    if (!phone.trim() || !isValidVietnamPhone(phone)) {
      errs.phone =
        'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ +84 hoặc 09xx xxx xxx).';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsLoading(true);
    try {
      const normalizedPhone = normalizeVietnamPhone(phone);
      setPhone(normalizedPhone);
      const res = await requestPasswordResetOtp(
        { email: email.trim(), phone: normalizedPhone },
        demoMode
      );
      setSuccessMsg(res.message);
      setDemoOtpHint(res.demoOtp ?? null);
      setOtpStep('verify');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi mã xác thực lúc này.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'forgot' && otpStep === 'request') {
      await handleRequestOtp();
      return;
    }

    const errs: Record<string, string> = {};

    if (mode === 'register' && (!fullName.trim() || fullName.trim().length < 2)) {
      errs.fullName = 'Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự).';
    }
    if (!email.trim() || !isValidEmail(email)) {
      errs.email = 'Vui lòng nhập địa chỉ email hợp lệ.';
    }
    if ((mode === 'register' || mode === 'forgot') && !isValidVietnamPhone(phone)) {
      errs.phone =
        'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng số 0 (hỗ trợ +84 hoặc 09xx xxx xxx).';
    }
    if (mode === 'forgot' && !/^\d{6}$/.test(otpCode.trim())) {
      errs.otpCode = 'Vui lòng nhập đúng mã xác thực OTP gồm 6 chữ số.';
    }

    if (mode === 'login') {
      if (!password) {
        errs.password = 'Vui lòng nhập mật khẩu.';
      }
    } else {
      // NICE-TO-HAVE 1: Mật khẩu mạnh tối thiểu 8 ký tự gồm chữ và số + xác nhận khớp
      if (!isStrongPassword(password)) {
        errs.password =
          'Mật khẩu phải có tối thiểu 8 ký tự, bao gồm cả chữ cái và chữ số.';
      }
      if (confirmPassword !== password) {
        errs.confirmPassword = 'Mật khẩu nhập lại không khớp.';
      }
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsLoading(true);
    try {
      if (mode === 'login') {
        const session = await loginAccount({ email: email.trim(), password });
        clearSensitiveFields();
        onAuthenticated(session, 'login');
        onClose();
      } else if (mode === 'register') {
        const normalizedPhone = normalizeVietnamPhone(phone);
        setPhone(normalizedPhone);
        const session = await registerAccount({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: normalizedPhone,
          password,
        });
        clearSensitiveFields();
        onAuthenticated(session, 'register');
        onClose();
      } else {
        const normalizedPhone = normalizeVietnamPhone(phone);
        const res = await resetAccountPassword({
          email: email.trim(),
          phone: normalizedPhone,
          otpCode: otpCode.trim(),
          newPassword: password,
        });
        clearSensitiveFields();
        setOtpStep('request');
        setSuccessMsg(res.message);
        setTimeout(() => {
          setMode('login');
        }, 1600);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể thực hiện yêu cầu lúc này.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={() => {
        if (!isLoading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        ref={modalContainerRef}
        tabIndex={-1}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="auth-modal-title" className="text-lg font-extrabold text-slate-900">
            {mode === 'login'
              ? 'Đăng nhập tài khoản VéViệt'
              : mode === 'register'
              ? 'Đăng ký tài khoản mới'
              : 'Xác thực & Đặt lại mật khẩu'}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Đóng cửa sổ tài khoản"
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                mode === 'login'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2 rounded-lg text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                mode === 'register'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Đăng ký mới
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 overflow-y-auto">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-fullname"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Họ và tên <span className="text-rose-600">*</span>
              </label>
              <input
                id="auth-fullname"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn An"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Địa chỉ email <span className="text-rose-600">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tenban@email.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.email}</p>
            )}
          </div>

          {(mode === 'register' || mode === 'forgot') && (
            <div>
              <label
                htmlFor="auth-phone"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Số điện thoại <span className="text-rose-600">*</span>
              </label>
              <input
                id="auth-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ví dụ: 0901 234 499 hoặc +84 901 234 499"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
          )}

          {/* Bước 2 Quên mật khẩu: Nhập mã OTP 6 số xác thực sở hữu */}
          {mode === 'forgot' && otpStep === 'verify' && (
            <div className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Bước 2: Nhập mã OTP 6 số (hiệu lực 5 phút, tối đa 5 lần thử)</span>
              </div>

              {demoOtpHint && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 text-xs text-amber-950">
                  <strong>Mã OTP mô phỏng (Chế độ Demo): </strong>
                  <span className="font-mono font-extrabold tracking-widest text-sm">
                    {demoOtpHint}
                  </span>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-otp"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Mã xác thực OTP (6 chữ số) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="auth-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Nhập 6 chữ số OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-widest bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
                {fieldErrors.otpCode && (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {fieldErrors.otpCode}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Ô mật khẩu (ẩn ở bước 1 của Quên mật khẩu) */}
          {(mode !== 'forgot' || otpStep === 'verify') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-bold text-slate-700"
                >
                  {mode === 'forgot' ? 'Mật khẩu mới' : 'Mật khẩu'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'login'
                    ? 'Nhập mật khẩu của bạn'
                    : 'Tối thiểu 8 ký tự gồm cả chữ và số'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>
          )}

          {/* NICE-TO-HAVE 1: Ô nhập lại mật khẩu cho Đăng ký & Đặt lại mật khẩu */}
          {(mode === 'register' || (mode === 'forgot' && otpStep === 'verify')) && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Nhập lại mật khẩu <span className="text-rose-600">*</span>
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu để xác nhận"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-start gap-2">
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] py-3 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : mode === 'register' ? (
              <UserPlus className="w-4 h-4" />
            ) : otpStep === 'request' ? (
              <Send className="w-4 h-4" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            {mode === 'login'
              ? 'Đăng nhập'
              : mode === 'register'
              ? 'Tạo tài khoản & Đăng nhập'
              : otpStep === 'request'
              ? 'Gửi mã xác thực OTP'
              : 'Xác nhận đặt lại mật khẩu'}
          </button>

          {mode === 'forgot' && otpStep === 'verify' && (
            <button
              type="button"
              disabled={isLoading}
              onClick={handleRequestOtp}
              className="w-full text-xs font-semibold text-emerald-700 hover:underline py-1"
            >
              Gửi lại mã OTP mới
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
