import { NavLink, Outlet, useLocation } from 'react-router';
import { useStats } from '../context/AuthContext.jsx';
import ThemeToggle from './ThemeToggle.jsx';

// Thanh dưới hiển thị chữ, mục đang chọn có khung xanh
const NAV = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/study', label: 'Mục tiêu' },
  { to: '/pet', label: 'Thú cưng' },
  { to: '/garden', label: 'Khu vườn' },
  { to: '/profile', label: 'Hồ sơ' },
];

// Thanh chỉ số trên cùng: cấp độ, chuỗi ngày, xu, XP
function TopBar() {
  const s = useStats();
  return (
    <div className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink-900 px-5 text-base font-extrabold md:px-8">
      <span className="flex items-center gap-2 text-ink-200">
        <span className="rounded-md bg-sky-500 px-1.5 py-0.5 font-mono text-xs font-black text-white">{'</>'}</span>
        {s.level}
      </span>
      <span className="flex items-center gap-1.5 text-flame-500">
        <span className="text-xl">🔥</span>
        {s.streak}
      </span>
      <span className="flex items-center gap-1.5 text-gold-500">
        <span className="text-xl">🪙</span>
        {s.coins}
      </span>
      <span className="flex items-center gap-1.5 text-sky-500">
        <span className="text-xl">⚡</span>
        {s.xp}
      </span>
      <ThemeToggle />
    </div>
  );
}

export default function Layout() {
  // Trang chủ dùng giao diện sáng nền kem; các trang còn lại giữ giao diện tối
  const light = useLocation().pathname === '/';

  return (
    <div className={`min-h-screen overflow-x-clip ${light ? 'bg-paper text-fg' : 'bg-ink-900 text-fg'}`}>
      <div className="w-full">
        {!light && <TopBar />}
        <main className={light ? '' : 'px-5 pb-32 pt-2 md:px-8'}>
          <Outlet />
        </main>
      </div>

      <nav className={`fixed inset-x-0 bottom-0 z-30 border-t-2 ${light ? 'border-paper-line bg-paper' : 'border-ink-700 bg-ink-900'}`}>
        <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-3">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              aria-label={n.label}
              title={n.label}
              className={({ isActive }) =>
                `flex h-12 flex-1 items-center justify-center rounded-xl border-2 px-0.5 text-center text-[11px] font-extrabold leading-tight transition ${
                  isActive
                    ? light
                      ? 'border-cobalt bg-cobalt/10 text-cobalt'
                      : 'border-sky-500 bg-sky-500/15 text-sky-500'
                    : 'border-transparent text-ink-200'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
