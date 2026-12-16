import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import PageLoading from './PageLoading.jsx';
import { useAuth, useStats } from '../context/AuthContext.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { UiIcon } from './ItemIcon.jsx';
import { useState } from 'react';
import * as usersApi from '../api/users.api.js';
import { ADMIN_TABS, adminTabPath, findAdminTab } from '../data/adminTabs.js';

// Thanh dưới hiển thị chữ, mục đang chọn có khung xanh
const NAV = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/study', label: 'Mục tiêu' },
  { to: '/pet', label: 'Thú cưng' },
  { to: '/garden', label: 'Khu vườn' },
  { to: '/shop', label: 'Cửa hàng' },
  { to: '/profile', label: 'Hồ sơ' },
];
// Tài khoản quản trị chỉ có các mục quản trị, không có phần dành cho người học
const ADMIN_NAV = [...ADMIN_TABS.map((t) => ({ to: adminTabPath(t.key), label: t.label, tab: t.key })), { to: '/profile', label: 'Hồ sơ' }];

// Thanh trên của quản trị viên: không hiện cấp, chuỗi ngày, xu, XP
function AdminTopBar() {
  const { user } = useAuth();
  return (
    <div className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 bg-ink-900 px-5 text-base font-extrabold md:px-8">
      <span className="shrink-0">🌱 Study Garden</span>
      <span className="flex min-w-0 items-center gap-3">
        <span className="truncate text-sm text-ink-200">{user.displayName}</span>
        <ThemeToggle />
      </span>
    </div>
  );
}

// Thanh chỉ số trên cùng: cấp độ, chuỗi ngày, xu, XP (Thống kê chỉ mở từ link "Xem thống kê" ở Trang chủ)
function TopBar() {
  const s = useStats();
  const { user, setUser } = useAuth();
  const [skipping, setSkipping] = useState(false);
  // Tài khoản demo thời gian ảo: tua nhanh 1 ngày (cây khát/héo, thú cưng đói/buồn, chuỗi ngày) rồi tải lại trang
  const skipDay = async () => {
    setSkipping(true);
    try {
      setUser(await usersApi.demoSkipDay());
      window.location.reload();
    } finally {
      setSkipping(false);
    }
  };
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
        <UiIcon name="ui_coin" className="h-6 w-6" />
        {s.coins}
      </span>
      <span className="flex items-center gap-1.5 text-sky-500">
        <span className="text-xl">⚡</span>
        {s.xp}
      </span>
      {user?.timeScale > 1 && (
        <button
          type="button"
          onClick={skipDay}
          disabled={skipping}
          title="Tài khoản demo: tua thời gian thêm 1 ngày"
          className="rounded-full border-2 border-grape-500 bg-grape-500/20 px-3 py-1 text-xs font-extrabold text-grape-500 disabled:opacity-50"
        >
          ⏩ Tua 1 ngày
        </button>
      )}
      <ThemeToggle />
    </div>
  );
}

export default function Layout() {
  // Trang chủ dùng giao diện sáng nền kem; các trang còn lại giữ giao diện tối
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const light = pathname === '/' && !isAdmin;
  const nav = isAdmin ? ADMIN_NAV : NAV;
  // Các mục quản trị cùng đường dẫn /admin, chỉ khác ?tab= nên phải tự so thay vì dùng NavLink
  const adminTab = findAdminTab(new URLSearchParams(search).get('tab')).key;
  const isActive = (n) => {
    if (n.tab) return pathname === '/admin' && n.tab === adminTab;
    return n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(`${n.to}/`);
  };

  return (
    <div className={`min-h-screen overflow-x-clip ${light ? 'bg-paper text-fg' : 'bg-ink-900 text-fg'}`}>
      <div className="w-full">
        {!light && (isAdmin ? <AdminTopBar /> : <TopBar />)}
        <main className={light ? '' : 'px-5 pb-32 pt-2 md:px-8'}>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className={`fixed inset-x-0 bottom-0 z-30 border-t-2 ${light ? 'border-paper-line bg-paper' : 'border-ink-700 bg-ink-900'}`}>
        <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-3">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              aria-current={isActive(n) ? 'page' : undefined}
              aria-label={n.label}
              title={n.label}
              className={`flex h-12 flex-1 items-center justify-center rounded-xl border-2 px-0.5 text-center text-[11px] font-extrabold leading-tight transition ${
                isActive(n)
                  ? light
                    ? 'border-cobalt bg-cobalt/10 text-cobalt'
                    : 'border-sky-500 bg-sky-500/15 text-sky-500'
                  : 'border-transparent text-ink-200'
              }`}
            >
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
