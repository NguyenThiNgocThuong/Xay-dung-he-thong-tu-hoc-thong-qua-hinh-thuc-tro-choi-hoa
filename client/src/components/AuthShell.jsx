import { Link } from 'react-router';

export const INPUT = 'w-full rounded-xl border-2 border-ink-700 bg-ink-900 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500';

// Khung chung của các trang đăng nhập/đăng ký/quên mật khẩu
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-900 px-5 py-10 text-fg">
      <div className="w-full max-w-md space-y-5">
        <Link to="/" className="flex items-center justify-center gap-2 text-xl font-black">
          <img src="/favicon.svg" alt="" className="h-9 w-9" />
          Study Garden
        </Link>
        <div className="card space-y-5 p-6">
          <div>
            <h1 className="text-2xl font-black">{title}</h1>
            {subtitle && <p className="mt-1 text-sm font-semibold text-ink-400">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <p className="text-center text-sm font-bold text-ink-400">{footer}</p>}
      </div>
    </div>
  );
}

export function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-ink-400">{label}</span>
      <input className={INPUT} {...props} />
    </label>
  );
}

export function FormError({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl border-2 border-berry-500 px-3 py-2 text-sm font-bold text-berry-500">
      {children}
    </p>
  );
}

export function FormNotice({ children }) {
  if (!children) return null;
  return <p className="rounded-xl border-2 border-grass-500 px-3 py-2 text-sm font-bold text-grass-500">{children}</p>;
}
