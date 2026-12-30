/**
 * TẬP TIN: routes/market.routes.js – nhóm route Chợ nông sản, gắn tại /api/market.
 * VAI TRÒ: xem nông sản trong kho kèm giá, bán nông sản lấy xu. Chỉ người học (admin nhận 403).
 */
import { Router } from 'express';
import * as market from '../controllers/market.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly);

router.get('/', market.getMarket); // nông sản trong kho kèm giá bán
router.post('/sell', market.sell); // { itemId, quantity } bán lấy xu

export default router;
