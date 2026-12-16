/**
 * TẬP TIN: app.js – tạo và cấu hình đối tượng ứng dụng Express.
 * VAI TRÒ: nơi gắn toàn bộ middleware và route; tách khỏi server.js để test có thể import app mà không mở cổng.
 * HOẠT ĐỘNG (thứ tự middleware quan trọng, request đi từ trên xuống):
 *   cors -> express.json -> /api/* (routes/index.js) -> notFound (404) -> errorHandler (bắt mọi lỗi ném ra).
 */
import express from 'express';
import cors from 'cors';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import notFound from './middlewares/notFound.js';
import errorHandler from './middlewares/errorHandler.js';

// Khởi tạo ứng dụng Express
const app = express();

// Chỉ cho phép front-end (CLIENT_URL, mặc định http://localhost:5173) gọi API từ trình duyệt
app.use(cors({ origin: env.clientUrl }));
// Đọc body JSON của request vào req.body (giới hạn 1MB)
app.use(express.json({ limit: '1mb' }));

// Mọi API nằm dưới tiền tố /api, danh sách route con ở routes/index.js
app.use('/api', apiRoutes);

// Không route nào khớp -> trả 404; lỗi ném ra từ controller -> errorHandler trả JSON { message, details }
app.use(notFound);
app.use(errorHandler);

export default app;
