/**
 * TẬP TIN: routes/goals.routes.js – nhóm route mục tiêu học tập, gắn tại /api/goals.
 * VAI TRÒ: CRUD mục tiêu và tạo nhiệm vụ (task) bên trong một mục tiêu.
 * HOẠT ĐỘNG: yêu cầu đăng nhập; sửa/xóa task riêng lẻ nằm ở tasks.routes.js (/api/tasks).
 * LƯU Ý: '/delete' phải khai báo trước '/:id' để không bị hiểu nhầm là id = "delete".
 */
import { Router } from 'express';
import * as goals from '../controllers/goals.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/', goals.listGoals); // danh sách mục tiêu (kèm task) của người dùng
router.post('/', goals.createGoal); // tạo mục tiêu mới
router.post('/delete', goals.deleteGoals); // xóa nhiều mục tiêu { ids }
router.patch('/:id', goals.updateGoal); // sửa mục tiêu
router.delete('/:id', goals.deleteGoal); // xóa một mục tiêu
router.post('/:goalId/tasks', goals.createTask); // thêm nhiệm vụ vào mục tiêu

export default router;
