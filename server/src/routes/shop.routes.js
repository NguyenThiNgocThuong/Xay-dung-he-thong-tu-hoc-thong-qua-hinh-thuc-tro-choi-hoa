/**
 * TẬP TIN: routes/shop.routes.js – nhóm route cửa hàng, gắn tại /api/shop.
 * VAI TRÒ: xem vật phẩm đang bán, mua vật phẩm bằng xu, xem lịch sử mua.
 * HOẠT ĐỘNG: yêu cầu đăng nhập; kho đồ (inventory) xem tại /api/users/me/inventory.
 */
import { Router } from 'express';
import * as shop from '../controllers/shop.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/items', shop.listItems); // danh sách vật phẩm đang bán
router.post('/purchases', shop.createPurchase); // mua vật phẩm { itemId, quantity? } (trừ xu trong transaction)
router.get('/purchases', shop.listPurchases); // lịch sử mua hàng

export default router;
