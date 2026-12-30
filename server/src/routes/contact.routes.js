/**
 * TẬP TIN: routes/contact.routes.js – nhóm route công khai, gắn tại /api/contact (không cần đăng nhập).
 * VAI TRÒ: trang liên hệ thuê quảng cáo: thông tin hình thức quảng cáo và gửi yêu cầu hợp tác.
 */
import { Router } from 'express';
import * as contact from '../controllers/contact.controller.js';

const router = Router();

router.get('/ads', contact.adInfo); // số người học, giới hạn lượt xem/ngày, các khoảng ngân sách
router.post('/ads', contact.submitInquiry); // { company, contactName, email, phone?, budget?, message }

export default router;
