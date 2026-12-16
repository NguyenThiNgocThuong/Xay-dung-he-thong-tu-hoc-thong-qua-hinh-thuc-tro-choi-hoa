import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import goalsRoutes from './goals.routes.js';
import tasksRoutes from './tasks.routes.js';
import sessionsRoutes from './sessions.routes.js';

// Gom tất cả route của API. Các đợt sau thêm: pet, garden, shop, stats.
const router = Router();

// GET /api - thông tin chung và danh sách endpoint hiện có
router.get('/', (req, res) => {
  res.json({
    name: 'Study Garden API',
    version: '0.2.0',
    endpoints: ['/api/health', '/api/auth', '/api/users/me', '/api/goals', '/api/tasks', '/api/sessions'],
  });
});

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/goals', goalsRoutes);
router.use('/tasks', tasksRoutes);
router.use('/sessions', sessionsRoutes);

export default router;
