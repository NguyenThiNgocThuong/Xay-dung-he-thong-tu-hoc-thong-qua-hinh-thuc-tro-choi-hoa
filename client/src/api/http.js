/**
 * TẬP TIN: api/http.js – VAI TRÒ: client HTTP (axios) dùng chung cho mọi file *.api.js.
 * HOẠT ĐỘNG: baseURL /api (Vite proxy sang :5000); interceptor request gắn "Bearer <token>" từ localStorage;
 *   interceptor response gặp 401 thì xóa token và phát sự kiện để AuthContext đăng xuất.
 *   errorMessage(err) rút thông báo tiếng Việt từ phản hồi lỗi của server để hiển thị.
 */
import axios from 'axios';

// Axios dùng chung. Vite proxy chuyển /api sang http://localhost:5000
const http = axios.create({
  baseURL: '/api',
  timeout: 10000, 
});

export const TOKEN_KEY = 'token';
export const UNAUTHORIZED_EVENT = 'sg:unauthorized';

// Gắn JWT vào mỗi request
http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Token hết hạn hoặc bị thu hồi: xóa token và báo cho AuthContext đưa về trang đăng nhập.
// Các route /auth/* tự báo lỗi 401 của riêng chúng (sai mật khẩu, liên kết hết hạn) nên không tính.
http.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthRoute = String(err.config?.url || '').startsWith('/auth/');
    if (err.response?.status === 401 && !isAuthRoute && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(err);
  },
);

// Lấy thông báo lỗi tiếng Việt từ phản hồi của server
export function errorMessage(err, fallback = 'Có lỗi xảy ra, vui lòng thử lại') {
  if (err.response?.data?.message) {
    const details = err.response.data.details;
    const first = details && typeof details === 'object' && !details.sessionId ? Object.values(details)[0] : null;
    return first || err.response.data.message;
  }
  if (err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED') return 'Không kết nối được máy chủ';
  return fallback;
}

export default http;
