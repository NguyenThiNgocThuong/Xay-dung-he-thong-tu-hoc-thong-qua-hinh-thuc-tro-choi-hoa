/**
 * TẬP TIN: routes/admin.routes.js – nhóm route quản trị, gắn tại /api/admin.
 * VAI TRÒ: vật phẩm (admin.controller.js); tài khoản, quảng cáo, gói nạp/giao dịch nạp xu,
 *   quà sự kiện, thống kê hệ thống (adminSystem.controller.js).
 * HOẠT ĐỘNG: mọi route phải qua authenticate (có token) và requireRole('admin') (đúng vai trò admin),
 *   nếu không sẽ bị trả 401/403 trước khi tới controller.
 */
import { Router } from 'express';
import * as admin from '../controllers/admin.controller.js';
import * as sys from '../controllers/adminSystem.controller.js';
import * as contact from '../controllers/contact.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.js';

// Route quản trị: chỉ tài khoản vai trò admin
const router = Router();
router.use(authenticate, requireRole('admin'));

// --- Vật phẩm: chỉ quản lý danh mục có sẵn (không thêm/xóa vì mô hình 3D nằm trong code) ---
router.get('/items', admin.listItems);
router.patch('/items/:id', admin.updateItem); // tên, mô tả, giá, độ no, mở/ngừng bán

// --- Thống kê hệ thống ---
router.get('/stats', sys.systemStats);
router.get('/revenue', sys.revenueStats); // ?range=7d|30d|90d|12m: doanh thu nạp xu theo kỳ

// --- Tài khoản ---
router.get('/users', sys.listUsers);
router.get('/users/:id', sys.getUser);
router.patch('/users/:id', sys.updateUser); // khóa/mở khóa, kích hoạt, đổi vai trò

// --- Quảng cáo (chiến dịch của đối tác) ---
router.get('/ads', sys.listAds);
router.post('/ads', sys.createAd);
router.patch('/ads/:id', sys.updateAd);
router.delete('/ads/:id', sys.deleteAd); // đã có lượt xem thì chỉ tắt

// --- Liên hệ thuê quảng cáo (gửi từ trang công khai /advertise) ---
router.get('/ad-inquiries', contact.listInquiries);
router.patch('/ad-inquiries/:id', contact.updateInquiry); // trạng thái, ghi chú
router.post('/ad-inquiries/:id/reply', contact.replyInquiry); // gửi email trả lời đối tác { subject, body }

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
