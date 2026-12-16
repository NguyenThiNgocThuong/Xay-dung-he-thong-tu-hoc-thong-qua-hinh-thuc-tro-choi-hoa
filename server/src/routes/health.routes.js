/**
 * TẬP TIN: routes/health.routes.js – route kiểm tra sức khỏe server, gắn tại /api/health.
 * VAI TRÒ: cho front-end / người vận hành biết API và CSDL còn hoạt động. Không cần đăng nhập.
 */
import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';

const router = Router();

router.get('/', getHealth); // GET /api/health -> trạng thái server

export default router;
