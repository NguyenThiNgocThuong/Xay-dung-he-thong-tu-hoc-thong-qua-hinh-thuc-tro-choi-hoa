/**
 * TẬP TIN: routes/leaderboard.routes.js – bảng xếp hạng người học, gắn tại /api/leaderboard (Đợt 4).
 */
import { Router } from 'express';
import { getLeaderboard } from '../controllers/leaderboard.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.get('/', authenticate, learnerOnly, getLeaderboard);

export default router;
