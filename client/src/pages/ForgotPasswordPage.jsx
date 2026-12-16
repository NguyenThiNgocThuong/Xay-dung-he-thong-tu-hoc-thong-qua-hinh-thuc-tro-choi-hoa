import { useState } from 'react';
import { Link } from 'react-router';
import AuthShell, { Field, FormError, FormNotice } from '../components/AuthShell.jsx';
import { forgotPassword } from '../api/auth.api.js';
import { errorMessage } from '../api/http.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      setResult(await forgotPassword(email.trim()));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Quên mật khẩu"
      subtitle="Nhập email để nhận liên kết đặt lại mật khẩu."
      footer={
        <Link to="/login" className="text-sky-500">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <FormError>{error}</FormError>
        <FormNotice>{result?.message}</FormNotice>
        {/* Chưa có dịch vụ gửi email: ngoài môi trường thật, server trả token để thử luồng đặt lại */}
        {result?.resetToken && (
          <Link to={`/reset-password?token=${result.resetToken}`} className="block text-sm font-bold text-sky-500">
            (Môi trường thử) Mở liên kết đặt lại mật khẩu →
          </Link>
        )}
        <button type="submit" disabled={busy} className="btn btn-green w-full">
          {busy ? 'Đang gửi…' : 'Gửi liên kết'}
        </button>
      </form>
    </AuthShell>
  );
}
