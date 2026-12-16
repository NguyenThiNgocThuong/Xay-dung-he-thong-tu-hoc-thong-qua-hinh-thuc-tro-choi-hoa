import { Router } from 'express';
import * as goals from '../controllers/goals.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.patch('/:id', goals.updateTask);
router.delete('/:id', goals.deleteTask);

export default router;
