/**
 * TẬP TIN: components/RequireAuth.jsx – VAI TRÒ: "người gác cổng" cho các trang cần đăng nhập (dùng trong App.jsx).
 */
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';

// Bọc các trang cần đăng nhập; chưa đăng nhập thì chuyển sang /login và nhớ trang định vào
export default function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-ink-900 font-bold text-ink-200">Đang tải…</div>;
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

// Bọc các trang của người học: tài khoản quản trị không học, không nuôi thú cưng nên được đưa về trang Quản trị
export function LearnerOnly() {
  const { user } = useAuth();
  return user.role === 'admin' ? <Navigate to="/admin" replace /> : <Outlet />;
}
