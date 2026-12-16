import { Router } from 'express';
import * as sessions from '../controllers/sessions.controller.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', sessions.listSessions);
router.get('/current', sessions.getCurrentSession);
router.post('/', sessions.createSession);
router.post('/:id/finish', sessions.finish);
router.post('/:id/cancel', sessions.cancel);

export default router;
