/**
 * TẬP TIN: App.jsx – VAI TRÒ: bảng định tuyến (URL -> trang) của front-end.
 * HOẠT ĐỘNG: trang công khai (đăng nhập, đăng ký, quên mật khẩu...) đứng ngoài; các trang còn lại nằm trong
 *   RequireAuth (chưa đăng nhập thì về /login) và Layout (thanh chỉ số + thanh tab). Trang nạp lười bằng React.lazy.
 * SỬA KHI: thêm trang mới: tạo file trong pages/, khai báo lazy() và thêm <Route> ở đây (và tab trong Layout.jsx).
 */
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import RequireAuth, { LearnerOnly } from './components/RequireAuth.jsx';
import PageLoading from './components/PageLoading.jsx';

// Mỗi trang là một file JS riêng, chỉ tải khi mở tới: phần 3D nặng (three.js, cây cỏ, thú cưng) chỉ nạp ở
// trang Thú cưng, Khu vườn, Mục tiêu; đăng nhập, trang chủ, cửa hàng... mở nhanh hơn.
const HomePage = lazy(() => import('./pages/HomePage.jsx'));
const StudyPage = lazy(() => import('./pages/StudyPage.jsx'));
const PetPage = lazy(() => import('./pages/PetPage.jsx'));
const GardenPage = lazy(() => import('./pages/GardenPage.jsx'));
const StatsPage = lazy(() => import('./pages/StatsPage.jsx'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const ShopPage = lazy(() => import('./pages/ShopPage.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage.jsx'));
const AdvertisePage = lazy(() => import('./pages/AdvertisePage.jsx'));

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        {/* công khai: doanh nghiệp liên hệ thuê quảng cáo */}
        <Route path="advertise" element={<AdvertisePage />} />

        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route element={<LearnerOnly />}>
              <Route index element={<HomePage />} />
              <Route path="study" element={<StudyPage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              <Route path="pet" element={<PetPage />} />
              <Route path="garden" element={<GardenPage />} />
              <Route path="shop" element={<ShopPage />} />
              <Route path="coins" element={<Navigate to="/shop" replace />} />
            </Route>
            <Route path="profile" element={<ProfilePage />} />
            <Route path="admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
