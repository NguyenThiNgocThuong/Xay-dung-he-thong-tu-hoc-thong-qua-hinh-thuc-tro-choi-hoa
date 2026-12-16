/**
 * TẬP TIN: routes/tasks.routes.js – nhóm route nhiệm vụ, gắn tại /api/tasks.
 * VAI TRÒ: sửa / xóa một nhiệm vụ theo id (tạo nhiệm vụ nằm ở POST /api/goals/:goalId/tasks).
 * HOẠT ĐỘNG: yêu cầu đăng nhập; controller dùng chung goals.controller.js.
 */
import { Router } from 'express';
import * as goals from '../controllers/goals.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.patch('/:id', goals.updateTask); // sửa nhiệm vụ (tên, trạng thái hoàn thành, ...)
router.delete('/:id', goals.deleteTask); // xóa nhiệm vụ

export default router;
