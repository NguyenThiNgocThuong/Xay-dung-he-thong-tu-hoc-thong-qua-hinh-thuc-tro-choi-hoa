/**
 * TẬP TIN: routes/pet.routes.js – nhóm route thú cưng, gắn tại /api/pet.
 * VAI TRÒ: xem/đổi thông tin thú cưng, cho ăn, trang bị vật phẩm, nhận thưởng mốc cấp độ.
 * HOẠT ĐỘNG: yêu cầu đăng nhập; mỗi người dùng có một thú cưng nên không cần :id.
 */
import { Router } from 'express';
import * as pet from '../controllers/pet.controller.js';
import { authenticate, learnerOnly } from '../middlewares/auth.js';

const router = Router();
router.use(authenticate, learnerOnly); // tài khoản admin bị từ chối (403)

router.get('/', pet.getPet); // lấy thông tin thú cưng (cấp, kinh nghiệm, độ no, ...)
router.patch('/', pet.patchPet); // { name?, species? } đổi tên / đổi loài
router.post('/feed', pet.feed); // { itemId } cho ăn bằng thức ăn trong kho
router.post('/equip', pet.equip); // { itemId | null, wear? } đeo / tháo phụ kiện (null = tháo hết)
router.post('/milestones/:level/claim', pet.claimMilestone); // nhận thưởng khi đạt mốc cấp :level
router.put('/landmark/:slot', pet.changeLandmark); // { variant } đổi mẫu nhà / giếng / đài nước
router.put('/theme', pet.changeTheme); // { theme } đổi phong cảnh sân
router.put('/decor/:spot', pet.setDecor); // { itemId | null } đặt / cất chậu hoa trang trí ở chỗ :spot trên sân

export default router;
