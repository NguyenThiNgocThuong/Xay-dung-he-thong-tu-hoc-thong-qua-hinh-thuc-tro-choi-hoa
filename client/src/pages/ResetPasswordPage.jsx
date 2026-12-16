import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import AuthShell, { Field, FormError, FormNotice } from '../components/AuthShell.jsx';
import { resetPassword } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';

export default function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token') || '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Mật khẩu nhập lại không khớp');
    setBusy(true);
    try {
      await resetPassword(token, form.password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Đặt lại mật khẩu"
      footer={
        <Link to="/login" className="text-sky-500">
          Đến trang đăng nhập
        </Link>
      }
    >
      {!token ? (
        <FormError>Liên kết không hợp lệ. Hãy yêu cầu đặt lại mật khẩu một lần nữa.</FormError>
      ) : done ? (
        <FormNotice>Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.</FormNotice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Mật khẩu mới" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={6} required autoFocus />
          <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required />
          <FormError>{error}</FormError>
          <button type="submit" disabled={busy} className="btn btn-green w-full">
            {busy ? 'Đang lưu…' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
