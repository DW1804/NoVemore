import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Heart, Sparkles, Lock, Mail, User, AlertCircle, ArrowRight } from 'lucide-react';
import BackgroundDecor from './BackgroundDecor';

export default function AuthScreen({ onNavigate }) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const openLegal = (event, path) => {
    if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(path);
  };

  const [embedded, setEmbedded] = useState(() =>
    /Zalo|Messenger|FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/i.test(navigator.userAgent)
  );
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      await signInWithGoogle();
    } catch (err) {
      setErrorMessage(err.message || 'Không thể đăng nhập bằng Google.');
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!email || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    if (isSignUp && !fullName.trim()) {
      setErrorMessage('Vui lòng nhập tên hiển thị của bạn.');
      return;
    }

    try {
      setLoading(true);
      if (isSignUp) {
        await signUpWithEmail(email, password, fullName.trim());
        setSuccessMessage('Đăng ký thành công! Vui lòng kiểm tra email xác thực hoặc đăng nhập.');
        setIsSignUp(false);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      let msg = err.message || 'Đã có lỗi xảy ra.';
      if (msg.includes('Invalid login credentials')) {
        msg = 'Email hoặc mật khẩu không chính xác.';
      } else if (msg.includes('User already registered')) {
        msg = 'Email này đã được đăng ký tài khoản trước đó.';
      }
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="min-h-screen bg-[#FFF5F7] flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans">
      <BackgroundDecor />
      {embedded && (
        <aside className="relative mb-4 flex max-w-md items-start gap-3 rounded-2xl bg-lilac-50 p-4 text-sm text-cocoa-700">
          Nếu Google không cho đăng nhập trong ứng dụng, hãy mở trang này bằng Safari hoặc Chrome.
          <button onClick={() => setEmbedded(false)} className="font-bold text-blush-600">Đóng</button>
        </aside>
      )}
      <div className="w-full max-w-md bg-white/90 backdrop-blur-md rounded-3xl shadow-xl border border-pink-100 p-8 z-10 relative">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-tr from-pink-400 to-rose-400 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-pink-200 mb-4">
            <Heart className="w-8 h-8 text-white fill-white animate-pulse" />
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-rose-500 to-pink-500 bg-clip-text text-transparent">
            NoVemore
          </h1>
          <p className="text-gray-500 text-sm mt-1">Không gian số ngọt ngào dành riêng cho hai ta</p>
        </div>

        {errorMessage && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-sm flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <button
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full py-3.5 px-4 bg-white hover:bg-gray-50 text-gray-700 font-medium rounded-2xl border border-gray-200 shadow-sm flex items-center justify-center gap-3 transition-all"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.15 21.31 7.23 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.24c-.25-.72-.38-1.5-.38-2.24s.13-1.52.38-2.24V6.61H1.18C.43 8.12 0 9.8 0 12s.43 3.88 1.18 5.39l4.09-3.15z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.15 2.69 1.18 6.61l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>Tiếp tục với Google</span>
        </button>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-3 text-gray-400 font-medium">hoặc email</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5 ml-1">
                Tên hiển thị
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <User className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  required={isSignUp}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="VD: Hoàng & Lan"
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-pink-400 focus:bg-white"
                />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5 ml-1">
              Địa chỉ Email
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="couple@novemore.vn"
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-pink-400 focus:bg-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5 ml-1">
              Mật khẩu
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-pink-400 focus:bg-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white font-medium rounded-2xl shadow-lg shadow-pink-200 flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
          >
            <span>{isSignUp ? 'Tạo tài khoản' : 'Đăng nhập'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="text-center mt-6">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className="text-sm text-gray-600 hover:text-rose-500 font-medium"
          >
            {isSignUp ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
            <span className="text-rose-500 font-semibold underline underline-offset-2">
              {isSignUp ? 'Đăng nhập ngay' : 'Đăng ký tài khoản'}
            </span>
          </button>
        </div>

        <footer className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-gray-500">
          <a
            href="/privacy"
            onClick={(event) => openLegal(event, '/privacy')}
            className="underline-offset-2 hover:text-rose-500 hover:underline"
          >
            Chính sách bảo mật
          </a>
          <span aria-hidden="true" className="text-gray-300">·</span>
          <a
            href="/terms"
            onClick={(event) => openLegal(event, '/terms')}
            className="underline-offset-2 hover:text-rose-500 hover:underline"
          >
            Điều khoản sử dụng
          </a>
        </footer>
      </div>
    </div>
  );
}
