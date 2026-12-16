/**
 * TẬP TIN: routes/garden.routes.js – nhóm route khu vườn, gắn tại /api/garden.
 * VAI TRÒ: xem vườn, trồng/di chuyển/xóa cây, tưới nước và thu hoạch.
 * HOẠT ĐỘNG: toàn bộ route yêu cầu đăng nhập (router.use(authenticate)); req.user xác định vườn của ai.
 */
import { Router } from 'express';
import * as garden from '../controllers/garden.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/', garden.getGarden); // lấy trạng thái vườn + danh sách cây
router.post('/plants', garden.createPlant); // { itemId, zone, x, y } gieo một hạt vào ô
router.post('/plants/batch', garden.createPlants); // trồng nhiều cây cùng lúc
router.put('/plants/:id/move', garden.move); // di chuyển cây sang ô khác
router.delete('/plants/:id', garden.deletePlant); // nhổ/xóa cây
router.post('/water', garden.water); // { plantId? } tưới một cây hoặc mọi cây cần nước
router.post('/plants/:id/harvest', garden.harvest); // thu hoạch một cây đã chín
router.post('/harvest', garden.harvestEverything); // thu hoạch tất cả
router.post('/decors', garden.createDecor); // { itemId, zone?, x, y } đặt công trình trang trí (ô góc trên trái)
router.put('/decors/:id/move', garden.moveDecor); // dời công trình
router.delete('/decors/:id', garden.deleteDecor); // cất công trình về kho đồ
router.put('/theme', garden.changeTheme); // { theme } đổi phong cảnh đã mua

export default router;
