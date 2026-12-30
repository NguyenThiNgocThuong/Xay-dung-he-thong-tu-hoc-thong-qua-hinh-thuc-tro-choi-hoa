import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { findAdminTab } from '../data/adminTabs.js';

// Trang Quản trị (chỉ vai trò admin; server cũng kiểm tra quyền ở /api/admin): các tab Tổng quan, Tài khoản, Quảng cáo,
// Nạp xu, Quà sự kiện, Vật phẩm (pages/admin/*). Tab đang mở lưu trên URL (?tab=).
const OverviewTab = lazy(() => import('./admin/OverviewTab.jsx'));
const UsersTab = lazy(() => import('./admin/UsersTab.jsx'));
const AdsTab = lazy(() => import('./admin/AdsTab.jsx'));
const TopupsTab = lazy(() => import('./admin/TopupsTab.jsx'));
const GiftsTab = lazy(() => import('./admin/GiftsTab.jsx'));
const ItemsTab = lazy(() => import('./admin/ItemsTab.jsx'));
const InquiriesTab = lazy(() => import('./admin/InquiriesTab.jsx'));
const RevenueTab = lazy(() => import('./admin/RevenueTab.jsx'));

// Nội dung từng mục; tên và thứ tự mục ở data/adminTabs.js, nút chuyển mục là thanh tab dưới của Layout
const TAB_CONTENT = { overview: OverviewTab, users: UsersTab, ads: AdsTab, topups: TopupsTab, gifts: GiftsTab, items: ItemsTab, inquiries: InquiriesTab, revenue: RevenueTab };

export default function AdminPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [message, setMessage] = useState(null); // { text, error }
  const active = findAdminTab(params.get('tab'));

  // chuyển mục thì bỏ thông báo của mục trước
  useEffect(() => setMessage(null), [active.key]);

  // thông báo tự ẩn sau vài giây
  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(id);
  }, [message]);

  if (user?.role !== 'admin') return <Navigate to="/" replace />;
  const Tab = TAB_CONTENT[active.key];

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-black">{active.label}</h1>
      {message && (
        <p role="status" className={`card p-3 text-sm font-bold ${message.error ? 'border-berry-500 text-berry-500' : 'border-grass-500 text-grass-500'}`}>
          {message.text}
        </p>
      )}
      <Suspense fallback={<p className="card p-4 font-bold text-ink-200">Đang tải...</p>}>
        <Tab key={active.key} notify={setMessage} />
      </Suspense>
    </div>
  );
}
