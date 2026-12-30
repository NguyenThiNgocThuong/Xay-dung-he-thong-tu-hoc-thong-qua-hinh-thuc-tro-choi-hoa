/**
 * TẬP TIN: routes/index.js – bộ định tuyến gốc của API.
 * VAI TRÒ: gom các nhóm route (auth, users, goals, tasks, sessions, pet, garden, shop, admin) dưới /api.
 * HOẠT ĐỘNG: mỗi file *.routes.js khai báo đường dẫn + middleware (authenticate, requireRole) + hàm controller.
 *   Luồng một request: route -> controller (kiểm tra dữ liệu, mở transaction) -> service (nghiệp vụ, SQL) -> JSON trả về.*/
import { Router } from 'express';
import { APP_NAME } from '../config/brand.js';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import goalsRoutes from './goals.routes.js';
import tasksRoutes from './tasks.routes.js';
import sessionsRoutes from './sessions.routes.js';
import petRoutes from './pet.routes.js';
import gardenRoutes from './garden.routes.js';
import marketRoutes from './market.routes.js';
import shopRoutes from './shop.routes.js';
import adminRoutes from './admin.routes.js';
import statsRoutes from './stats.routes.js';
import coinsRoutes from './coins.routes.js';
import leaderboardRoutes from './leaderboard.routes.js';
import contactRoutes from './contact.routes.js';

// Gom tất cả route của API (Đợt 4: stats)
const router = Router();

// GET /api - thông tin chung và danh sách endpoint hiện có
router.get('/', (req, res) => {
  res.json({
    name: `${APP_NAME} API`,
    version: '0.4.0',
    endpoints: ['/api/health', '/api/auth', '/api/users/me', '/api/goals', '/api/tasks', '/api/sessions', 
      '/api/pet', '/api/garden', '/api/market', '/api/shop', '/api/stats', '/api/leaderboard', '/api/contact', '/api/admin'], 
  }); 
});

router.use('/health', healthRoutes);// kiểm tra tình trạng server, DB, Redis
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/goals', goalsRoutes);
router.use('/tasks', tasksRoutes);
router.use('/sessions', sessionsRoutes);// thống kê phiên học, tính XP, nước tưới, độ no thú cưng
router.use('/pet', petRoutes);
router.use('/garden', gardenRoutes);
router.use('/market', marketRoutes); // chợ nông sản: bán nông sản lấy xu
router.use('/shop', shopRoutes);
router.use('/stats', statsRoutes); // thống kê ngày/tuần
router.use('/leaderboard', leaderboardRoutes); // bảng xếp hạng người học
router.use('/coins', coinsRoutes); // thêm xu: xem quảng cáo, nạp xu (giả lập)
router.use('/contact', contactRoutes); // công khai: liên hệ thuê quảng cáo
router.use('/admin', adminRoutes);

export default router;
