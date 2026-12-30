import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import AuthShell, { Field, FormError, INPUT } from '../components/AuthShell.jsx';
import { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { forgetEmail, getSavedEmails, rememberEmail, suggestEmails } from '../data/savedEmails.js';

// Ô email có danh sách gợi ý: email từng đăng nhập trên máy này và đuôi @gmail.com.
// Phím ↑/↓ chọn, Enter điền, Esc đóng; nút ✕ xóa email khỏi danh sách đã lưu.
function EmailInput({ value, onChange, saved, onForget, autoFocus }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const items = open ? suggestEmails(value, saved) : [];

  const pick = (email) => {
    onChange(email);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const n = items.length;
      if (n) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n));
    } else if (e.key === 'Enter' && open && active >= 0 && items[active]) {
      e.preventDefault(); // điền gợi ý thay vì gửi form
      pick(items[active].value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <label className="relative block">
      <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">Email</span>
      <input
        className={INPUT}
        type="email"
        name="email"
        autoComplete="username"
        required
        autoFocus={autoFocus}
        value={value}
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls="email-suggestions"
        aria-activedescendant={active >= 0 ? `email-opt-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {items.length > 0 && (
        <ul
          id="email-suggestions"
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border-2 border-ink-700 bg-ink-800 py-1 shadow-lg"
        >
          {items.map((it, i) => (
            <li
              key={it.value}
              id={`email-opt-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown thay vì click để chọn trước khi ô nhập mất focus và danh sách đóng
              onMouseDown={(e) => {
                e.preventDefault();
                pick(it.value);
              }}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-bold ${i === active ? 'bg-sky-500/15 text-sky-500' : 'hover:bg-ink-700'}`}
            >
              <span aria-hidden="true">{it.saved ? '🕘' : '✉️'}</span>
              <span className="min-w-0 flex-1 truncate">{it.value}</span>
              {it.saved && (
                <button
                  type="button"
                  aria-label={`Xóa ${it.value} khỏi danh sách đã lưu`}
                  title="Xóa khỏi danh sách đã lưu"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onForget(it.value);
                  }}
                  className="rounded-md px-1.5 text-ink-400 hover:bg-ink-600 hover:text-fg"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const [saved, setSaved] = useState(getSavedEmails);
  // Điền sẵn email dùng gần nhất, con trỏ nhảy thẳng vào ô mật khẩu
  const [form, setForm] = useState(() => ({ email: saved[0] ?? '', password: '' }));
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef(null);

  if (user) return <Navigate to={from} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const email = form.email.trim();
    try {
      await login(email, form.password);
      if (remember) rememberEmail(email);
      else forgetEmail(email.toLowerCase());
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Đăng nhập"
      subtitle="Chào mừng bạn quay lại khu vườn."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to="/register" className="text-sky-500">
            Đăng ký
          </Link>
          <Link to="/advertise" className="mt-2 block text-sky-500">
            Liên hệ hợp tác
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <EmailInput
          value={form.email}
          saved={saved}
          autoFocus={!form.email}
          onChange={(email) => {
            setForm((f) => ({ ...f, email }));
            if (email.includes('@') && saved.includes(email)) passwordRef.current?.focus();
          }}
          onForget={(email) => {
            forgetEmail(email);
            setSaved(getSavedEmails());
          }}
        />
        <Field
          ref={passwordRef}
          label="Mật khẩu"
          type="password"
          name="password"
          autoComplete="current-password"
          autoFocus={Boolean(form.email)}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />
        <label className="flex items-center gap-2 text-sm font-bold text-ink-200">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-sky-500" />
          Ghi nhớ email trên máy này
        </label>
        <FormError>{error}</FormError>
        <button type="submit" disabled={busy} className="btn btn-green w-full">
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <p className="text-center text-sm font-bold">
          <Link to="/forgot-password" className="text-sky-500">
            Quên mật khẩu?
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
