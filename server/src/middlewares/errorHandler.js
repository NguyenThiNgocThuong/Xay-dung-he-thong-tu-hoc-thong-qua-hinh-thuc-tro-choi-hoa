/**
 * TẬP TIN: middlewares/errorHandler.js – VAI TRÒ: xử lý lỗi tập trung (middleware cuối cùng trong app.js).
 * HOẠT ĐỘNG: ApiError -> trả đúng mã HTTP + { message, details }; JSON hỏng -> 400; trùng UNIQUE/tranh khóa CSDL -> 409;
 *   lỗi khác -> in log, trả 500.
 */
import ApiError from '../utils/ApiError.js';

// Express 5 tự chuyển lỗi của hàm async vào đây, không cần try/catch trong controller
// eslint-disable-next-line no-unused-vars
export default function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ message: err.message, details: err.details });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Dữ liệu JSON không hợp lệ' });
  }

  // Hai thao tác cùng lúc tranh một dòng (bấm hai lần, mở hai tab): ràng buộc UNIQUE hoặc khóa của CSDL chặn lại.
  // Dữ liệu không hỏng, chỉ cần báo người dùng thử lại thay vì "Lỗi máy chủ"
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'Thao tác này vừa được thực hiện rồi, hãy tải lại trang để xem kết quả' });
  }
  if (err.code === 'ER_LOCK_DEADLOCK' || err.code === 'ER_LOCK_WAIT_TIMEOUT') {
    return res.status(409).json({ message: 'Hệ thống đang xử lý thao tác trước của bạn, hãy thử lại' });
  }

  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
}
