/**
 * TẬP TIN: server.js – điểm khởi động của back-end (lệnh `npm run dev` trong server/ chạy file này).
 * VAI TRÒ: mở cổng HTTP cho ứng dụng Express (app.js), rồi kiểm tra kết nối MySQL và SMTP.
 * HOẠT ĐỘNG:
 *   1. app.listen(env.port) – bắt đầu nhận request tại http://localhost:<PORT>/api.
 *   2. pingDatabase() – chạy SELECT VERSION() để báo đã nối được CSDL hay chưa (lỗi chỉ in cảnh báo, server vẫn chạy).
 *   3. verifyMailer() – thử đăng nhập SMTP Gmail để biết sớm khi cấu hình email sai.
 */
import app from './app.js';
import env from './config/env.js';
import { pingDatabase } from './config/db.js';
import { verifyMailer } from './services/mail.service.js';

app.listen(env.port, async () => {
  console.log(`[server] API chạy tại http://localhost:${env.port}/api`);
  try {
    const version = await pingDatabase();
    console.log(`[db] Đã kết nối ${env.db.database} (${version})`);
  } catch (err) {
    console.error(`[db] Chưa kết nối được MySQL: ${err.code || err.message}`);
    console.error('[db] Kiểm tra XAMPP đã Start MySQL và đã import database/schema.sql chưa.');
  }
  await verifyMailer();
});
