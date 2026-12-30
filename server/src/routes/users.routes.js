/**
 * TẬP TIN: routes/users.routes.js – nhóm route người dùng hiện tại, gắn tại /api/users.
 * VAI TRÒ: hồ sơ, cài đặt, phần thưởng, kho đồ và tiện ích tài khoản demo.
 * HOẠT ĐỘNG: yêu cầu đăng nhập; "me" luôn là người dùng lấy từ token (req.user).
 */
import { Router } from 'express';
import * as users from '../controllers/users.controller.js';
import { getInventory } from '../controllers/shop.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/me', users.getMe); // thông tin hồ sơ
router.patch('/me', users.updateMe); // { displayName?, avatar?, dailyGoalMinutes? } cập nhật hồ sơ

// Từ đây trở xuống chỉ dành cho người học: admin chỉ xem/sửa được hồ sơ ở trên
router.use(learnerOnly);
router.get('/me/settings', users.getSettings); // cài đặt Pomodoro (số phút học/nghỉ, âm thanh)
router.put('/me/settings', users.updateSettings); // ghi đè cài đặt
router.get('/me/rewards', users.getRewards); // lịch sử phần thưởng (XP, xu)
router.post('/me/demo/skip-day', users.demoSkipDay); // tài khoản demo: tua 1 ngày
router.post('/me/demo/rewind-day', users.demoRewindDay); // tài khoản demo: tua về 1 ngày
router.get('/me/inventory', getInventory); // kho đồ đã mua

export default router;
