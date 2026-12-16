import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import AuthShell, { FormError, FormNotice } from '../components/AuthShell.jsx';
import { verifyEmail } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function VerifyEmailPage() {
  const token = useSearchParams()[0].get('token') || '';
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState(token ? 'loading' : 'error');
  const [error, setError] = useState(token ? '' : 'Liên kết không hợp lệ.');
  const started = useRef(false); // StrictMode chạy effect hai lần, chỉ gọi API một lần

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyEmail(token)
      .then(async () => {
        if (user) await refreshUser();
        setState('ok');
      })
      .catch((err) => {
        setError(errorMessage(err));
        setState('error');
      });
    // chỉ chạy một lần khi vào trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <AuthShell
      title="Xác minh email"
      footer={
        <Link to={user ? '/' : '/login'} className="text-sky-500">
          {user ? 'Vào Study Garden →' : 'Đến trang đăng nhập'}
        </Link>
      }
    >
      {state === 'loading' && <p className="font-bold text-ink-200">Đang xác minh…</p>}
      {state === 'ok' && <FormNotice>Email của bạn đã được xác minh.</FormNotice>}
      {state === 'error' && <FormError>{error}</FormError>}
    </AuthShell>
  );
}
