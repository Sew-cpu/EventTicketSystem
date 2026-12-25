import React, { useEffect, useState } from 'react';
import { X, LogIn, UserPlus, KeyRound, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { AuthSession } from '../types';
import { loginAccount, registerAccount, resetAccountPassword } from '../services/api';
import { isValidEmail, isValidVietnamPhone } from '../utils/formatters';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession, mode: 'login' | 'register') => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setFieldErrors({});
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const errs: Record<string, string> = {};

    if (mode === 'register' && (!fullName.trim() || fullName.trim().length < 2)) {
      errs.fullName = 'Vui lòng nhập họ và tên đầy đủ (tối thiểu 2 ký tự).';
    }
    if (!email.trim() || !isValidEmail(email)) {
      errs.email = 'Vui lòng nhập địa chỉ email hợp lệ.';
    }
    if ((mode === 'register' || mode === 'forgot') && !isValidVietnamPhone(phone)) {
      errs.phone = 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.';
    }
    if (!password || password.length < 6) {
      errs.password = 'Mật khẩu phải có ít nhất 6 ký tự.';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsLoading(true);
    try {
      if (mode === 'login') {
        const session = await loginAccount({ email: email.trim(), password });
        onAuthenticated(session, 'login');
        onClose();
      } else if (mode === 'register') {
        const session = await registerAccount({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        });
        onAuthenticated(session, 'register');
        onClose();
      } else {
        const res = await resetAccountPassword({
          email: email.trim(),
          phone: phone.trim(),
          newPassword: password,
        });
        setSuccessMsg(res.message);
        setPassword('');
        setTimeout(() => {
          setMode('login');
        }, 1500);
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
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-lg font-extrabold text-slate-900">
            {mode === 'login'
              ? 'Đăng nhập tài khoản VéViệt'
              : mode === 'register'
              ? 'Đăng ký tài khoản mới'
              : 'Đặt lại mật khẩu'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ tài khoản"
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Chuyển chế độ */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'login'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'register'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đăng ký mới
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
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
                Số điện thoại đăng ký (10 số) <span className="text-rose-600">*</span>
              </label>
              <input
                id="auth-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912345678"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
          )}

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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ít nhất 6 ký tự"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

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
            className="w-full min-h-[44px] py-3 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : mode === 'register' ? (
              <UserPlus className="w-4 h-4" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            {mode === 'login'
              ? 'Đăng nhập'
              : mode === 'register'
              ? 'Tạo tài khoản & Đăng nhập'
              : 'Xác nhận đặt lại mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
};
