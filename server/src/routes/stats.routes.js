/**
 * TẬP TIN: routes/stats.routes.js – nhóm route thống kê học tập, gắn tại /api/stats (Đợt 4).
 * VAI TRÒ: thống kê ngày/tuần tính từ study_sessions và rewards (không có bảng thống kê riêng).
 * HOẠT ĐỘNG: yêu cầu đăng nhập; chỉ đọc dữ liệu của người dùng hiện tại.
 */
import { Router } from 'express';
import * as stats from '../controllers/stats.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/overview', stats.getOverview); // tổng từ trước tới nay
router.get('/week', stats.getWeek); // ?date= tuần T2–CN chứa ngày đó, so với tuần trước, phút theo mục tiêu
router.get('/day', stats.getDay); // ?date= chi tiết một ngày
router.get('/days', stats.getDays); // ?from=&to= từng ngày trong khoảng (lịch tháng)

export default router;
