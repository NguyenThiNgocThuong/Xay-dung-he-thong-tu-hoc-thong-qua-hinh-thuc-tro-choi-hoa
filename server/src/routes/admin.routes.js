/**
 * TẬP TIN: routes/admin.routes.js – nhóm route quản trị, gắn tại /api/admin.
 * VAI TRÒ: vật phẩm và loại vật phẩm (admin.controller.js); tài khoản, quảng cáo, gói nạp/giao dịch nạp xu,
 *   quà sự kiện, thống kê hệ thống (adminSystem.controller.js).
 * HOẠT ĐỘNG: mọi route phải qua authenticate (có token) và requireRole('admin') (đúng vai trò admin),
 *   nếu không sẽ bị trả 401/403 trước khi tới controller.
 */
import { Router } from 'express';
import * as admin from '../controllers/admin.controller.js';
import * as sys from '../controllers/adminSystem.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.js';

// Route quản trị: chỉ tài khoản vai trò admin
const router = Router();
router.use(authenticate, requireRole('admin'));

// --- Vật phẩm cửa hàng ---
router.get('/items', admin.listItems); // danh sách toàn bộ vật phẩm (kể cả đang ẩn)
router.post('/items', admin.createItem); // thêm vật phẩm mới
router.patch('/items/:id', admin.updateItem); // sửa một phần thông tin vật phẩm
router.delete('/items/:id', admin.deleteItem); // xóa vật phẩm

// --- Danh mục vật phẩm ---
router.get('/categories', admin.listCategories);
router.post('/categories', admin.createCategory);
router.patch('/categories/:id', admin.updateCategory);
router.delete('/categories/:id', admin.deleteCategory);

// --- Thống kê hệ thống ---
router.get('/stats', sys.systemStats);

// --- Tài khoản ---
router.get('/users', sys.listUsers);
router.get('/users/:id', sys.getUser);
router.patch('/users/:id', sys.updateUser); // khóa/mở khóa, kích hoạt, đổi vai trò

// --- Quảng cáo (chiến dịch của đối tác) ---
router.get('/ads', sys.listAds);
router.post('/ads', sys.createAd);
router.patch('/ads/:id', sys.updateAd);
router.delete('/ads/:id', sys.deleteAd); // đã có lượt xem thì chỉ tắt

// --- Nạp xu: gói nạp và giao dịch ---
router.get('/coin-packages', sys.listPackages);
router.post('/coin-packages', sys.createPackage);
router.patch('/coin-packages/:id', sys.updatePackage);
router.delete('/coin-packages/:id', sys.deletePackage); // đã có giao dịch thì chỉ ngừng bán
router.get('/topups', sys.listTopups);
router.post('/topups/:id/confirm', sys.confirmTopup);
router.post('/topups/:id/refund', sys.refundTopup);

// --- Quà sự kiện ---
router.get('/gifts', sys.listGifts);
router.post('/gifts', sys.createGift);

export default router;
