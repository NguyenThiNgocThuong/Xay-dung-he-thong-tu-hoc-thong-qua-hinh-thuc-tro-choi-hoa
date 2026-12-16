import { Router } from 'express';
import * as users from '../controllers/users.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/me', users.getMe);
router.patch('/me', users.updateMe);
router.get('/me/settings', users.getSettings);
router.put('/me/settings', users.updateSettings);
router.get('/me/rewards', users.getRewards);

export default router;
