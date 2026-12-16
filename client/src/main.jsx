/**
 * TẬP TIN: main.jsx – VAI TRÒ: điểm khởi động của front-end React (index.html nạp file này).
 * HOẠT ĐỘNG: gắn ứng dụng vào <div id="root">, bọc các lớp theo thứ tự:
 *   BrowserRouter (điều hướng URL) -> AuthProvider (trạng thái đăng nhập dùng chung) -> App (bảng route).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
