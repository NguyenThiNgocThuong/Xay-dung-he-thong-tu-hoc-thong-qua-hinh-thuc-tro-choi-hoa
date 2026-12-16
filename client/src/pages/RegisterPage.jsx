import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import AuthShell, { Field, FormError } from '../components/AuthShell.jsx';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { rememberEmail } from '../data/savedEmails.js';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Mật khẩu nhập lại không khớp');
    setBusy(true);
    try {
      const res = await register({ displayName: form.displayName.trim(), email: form.email.trim(), password: form.password });
      rememberEmail(form.email); // lần sau đăng nhập được gợi ý sẵn email này
      // Server chưa cấu hình gửi email thì trả mã xác minh để đi thẳng tới trang xác minh; có email thì người dùng mở link trong hộp thư
      navigate(res.verificationToken ? `/verify-email?token=${res.verificationToken}` : '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Tạo tài khoản"
      subtitle="Đặt mục tiêu, học theo Pomodoro và chăm thú cưng của bạn."
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link to="/login" className="text-sky-500">
            Đăng nhập
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Tên hiển thị" value={form.displayName} onChange={set('displayName')} minLength={2} maxLength={100} required autoFocus />
        <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
        <Field label="Mật khẩu (tối thiểu 6 ký tự)" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} minLength={6} required />
        <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
        <FormError>{error}</FormError>
        <button type="submit" disabled={busy} className="btn btn-green w-full">
          {busy ? 'Đang tạo…' : 'Đăng ký'}
        </button>
      </form>
    </AuthShell>
  );
}
