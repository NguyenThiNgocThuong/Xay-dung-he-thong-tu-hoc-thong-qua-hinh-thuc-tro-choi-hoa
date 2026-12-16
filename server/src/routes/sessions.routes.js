/**
 * TẬP TIN: routes/sessions.routes.js – nhóm route phiên học (Pomodoro), gắn tại /api/sessions.
 * VAI TRÒ: tạo, theo dõi và kết thúc phiên học; khi hoàn thành sẽ cộng thưởng (gamification).
 * HOẠT ĐỘNG: yêu cầu đăng nhập. Vòng đời một phiên:
 *   POST / (bắt đầu) -> pause/resume (tạm dừng/tiếp tục) -> checkin (xác nhận còn học) -> finish hoặc cancel.
 * LƯU Ý: '/current' phải đứng trước các route có ':id'.
 */
import { Router } from 'express';
import * as sessions from '../controllers/sessions.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/', sessions.listSessions); // lịch sử phiên học
router.get('/current', sessions.getCurrentSession); // phiên đang chạy (nếu có)
router.post('/', sessions.createSession); // bắt đầu phiên mới
router.post('/:id/finish', sessions.finish); // hoàn thành phiên -> tính thưởng
router.post('/:id/cancel', sessions.cancel); // hủy phiên (không nhận thưởng)
router.post('/:id/pause', sessions.pause); // tạm dừng
router.post('/:id/resume', sessions.resume); // tiếp tục sau khi tạm dừng
router.post('/:id/task', sessions.changeTask); // { taskId | null } đổi nhiệm vụ của phiên đang chạy
router.post('/:id/checkin', sessions.checkIn); // { flow? } xác nhận còn học / học tiếp sau khi hết giờ

export default router;
