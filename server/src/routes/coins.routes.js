/**
 * TẬP TIN: routes/coins.routes.js – "Thêm xu" (/api/coins): xem quảng cáo nhận xu, nạp xu (thanh toán giả lập).
 */
import { Router } from 'express';
import * as coins from '../controllers/coins.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/', coins.overview);
router.post('/ads/:id/start', coins.startAd);
router.post('/ads/views/:id/complete', coins.completeAd);
router.post('/topups', coins.createTopup);
router.post('/topups/:id/confirm', coins.confirmTopup);
router.post('/topups/:id/sync', coins.syncTopup); // giao dịch MoMo/ZaloPay: hỏi cổng thanh toán
router.post('/topups/:id/cancel', coins.cancelTopup);

export default router;
