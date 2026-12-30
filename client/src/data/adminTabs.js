// Các mục quản trị: thanh tab dưới của tài khoản admin (Layout) và nội dung trang /admin (AdminPage) dùng chung.
// Mục đầu tiên là mặc định nên không cần ?tab= trên URL.
export const ADMIN_TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'revenue', label: 'Doanh thu' },
  { key: 'users', label: 'Tài khoản' },
  { key: 'items', label: 'Vật phẩm' },
  { key: 'ads', label: 'Quảng cáo' },
  { key: 'inquiries', label: 'Liên hệ QC' },
  { key: 'topups', label: 'Nạp xu' },
  { key: 'gifts', label: 'Quà sự kiện' },
];

export const adminTabPath = (key) => (key === ADMIN_TABS[0].key ? '/admin' : `/admin?tab=${key}`);
export const findAdminTab = (key) => ADMIN_TABS.find((t) => t.key === key) ?? ADMIN_TABS[0];
