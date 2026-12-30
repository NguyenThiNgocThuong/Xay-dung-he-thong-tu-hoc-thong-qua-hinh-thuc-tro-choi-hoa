import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import AuthShell, { FormError, FormNotice, INPUT } from '../components/AuthShell.jsx';
import { resendVerification, verifyEmail } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { APP_NAME } from '../data/brand.js';

const RESEND_WAIT = 60; // giây chờ giữa hai lần bấm gửi lại mã (server còn giới hạn số thư mỗi giờ)

// Xác minh email bằng mã 6 chữ số gửi trong email. Phải đăng nhập (mã gắn với tài khoản đang đăng nhập).
// Đăng ký xong được đưa tới đây; server chưa cấu hình gửi email thì mã đi kèm phản hồi (state.devCode) để vẫn thử được.
export default function VerifyEmailPage() {
  const { user, loading, setUser } = useAuth();
  const location = useLocation();
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState(location.state?.devCode ?? '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.emailSent === false ? 'Chưa gửi được email lúc đăng ký, hãy bấm Gửi lại mã.' : '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [wait, setWait] = useState(location.state ? RESEND_WAIT : 0); // vừa đăng ký: mã vừa gửi, chờ rồi mới gửi lại

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: '/verify-email' }} />;

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await verifyEmail(value);
      setUser(res.user);
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.details?.code ?? errorMessage(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    try {
      const res = await resendVerification();
      setNotice(res.message);
      if (res.verificationCode) setDevCode(res.verificationCode);
      setWait(RESEND_WAIT);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (done || user.emailVerified) {
    return (
      <AuthShell title="Xác minh email">
        <FormNotice>Email {user.email} đã được xác minh.</FormNotice>
        <Link to="/" className="btn btn-green block w-full text-center">
          Vào {APP_NAME}
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Xác minh email"
      subtitle={`Nhập mã 6 chữ số vừa gửi tới ${user.email}. Không thấy thư thì xem cả mục Thư rác.`}
      footer={
        <Link to="/" className="text-sky-500">
          Để sau
        </Link>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Mã xác minh</span>
          <input
            className={`${INPUT} !py-3 !pl-[calc(0.75rem+0.5em)] text-center font-mono !text-2xl tracking-[0.5em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            placeholder="______"
            aria-label="Mã xác minh 6 chữ số"
            value={code}
            onChange={(e) => {
              // chỉ giữ chữ số (dán cả "Mã: 123 456" vẫn được); đủ 6 số thì tự gửi
              const v = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(v);
              if (v.length === 6) submit(v);
            }}
          />
        </label>
        {devCode && <FormNotice>Server chưa cấu hình gửi email nên mã hiện ở đây: {devCode}</FormNotice>}
        <FormError>{error}</FormError>
        {notice && !error && <p className="text-sm font-bold text-ink-200">{notice}</p>}
        <button type="submit" disabled={busy || code.length !== 6} className="btn btn-green w-full">
          {busy ? 'Đang kiểm tra...' : 'Xác minh'}
        </button>
        <p className="text-center text-sm font-bold text-ink-400">
          Chưa nhận được mã?{' '}
          {wait > 0 ? (
            <span>Gửi lại sau {wait} giây</span>
          ) : (
            <button type="button" onClick={resend} className="text-sky-500">
              Gửi lại mã
            </button>
          )}
        </p>
      </form>
    </AuthShell>
  );
}
