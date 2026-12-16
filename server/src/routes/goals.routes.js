import { Router } from 'express';
import * as goals from '../controllers/goals.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', goals.listGoals);
router.post('/', goals.createGoal);
router.patch('/:id', goals.updateGoal);
router.delete('/:id', goals.deleteGoal);
router.post('/:goalId/tasks', goals.createTask);

export default router;
