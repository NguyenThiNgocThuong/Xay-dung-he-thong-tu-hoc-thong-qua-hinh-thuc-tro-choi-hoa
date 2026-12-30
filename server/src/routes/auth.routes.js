/**
 * TẬP TIN: routes/auth.routes.js – nhóm route xác thực, gắn tại /api/auth.
 * VAI TRÒ: đăng ký, đăng nhập, xác minh email, quên/đặt lại/đổi mật khẩu.
 * HOẠT ĐỘNG: phần lớn route công khai (chưa có token); chỉ resend-verification và change-password
 *   cần đăng nhập nên đi qua middleware authenticate trước khi vào controller.
 */
import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();

// --- Route công khai ---
router.post('/register', auth.register); // tạo tài khoản mới { email, password, displayName } + gửi mail xác minh
router.post('/login', auth.login); // đăng nhập { email, password } -> trả token JWT
router.post('/forgot-password', auth.forgotPassword); // gửi mail chứa mã đặt lại mật khẩu
router.post('/reset-password', auth.resetPassword); // đặt mật khẩu mới { token, password }

// --- Route cần đăng nhập ---
router.post('/verify-email', authenticate, auth.verifyEmail); // xác minh email { code }: mã 6 chữ số gửi qua mail
router.post('/resend-verification', authenticate, auth.resendVerification); // gửi lại mail chứa mã xác minh
router.post('/change-password', authenticate, auth.changePassword); // đổi mật khẩu { currentPassword, newPassword }

export default router;
