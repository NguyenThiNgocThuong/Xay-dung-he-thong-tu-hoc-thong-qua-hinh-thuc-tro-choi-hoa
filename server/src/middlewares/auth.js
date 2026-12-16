/**
 * TẬP TIN: middlewares/auth.js – xác thực và phân quyền.
 * VAI TRÒ: bảo vệ các route cần đăng nhập và các route quản trị.
 * HOẠT ĐỘNG:
 *   authenticate: đọc header "Authorization: Bearer <JWT>" -> verifyToken(purpose = access) -> nạp user từ CSDL
 *     (để tài khoản bị khóa mất quyền ngay dù token còn hạn) -> gắn req.user = { id, email, status, role }.
 *   requireRole(...roles): đặt sau authenticate, từ chối 403 nếu req.user.role không nằm trong danh sách.
 */
import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../utils/tokens.js';

// Xác thực JWT rồi nạp người dùng từ CSDL (để tài khoản bị khóa mất hiệu lực ngay), gắn vào req.user
export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new ApiError(401, 'Bạn chưa đăng nhập');

  const payload = verifyToken(header.slice(7), 'access');
  const [rows] = await pool.query(
    'SELECT u.id, u.email, u.status, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?',
    [payload.sub],
  );
  if (rows.length === 0) throw new ApiError(401, 'Tài khoản không tồn tại');
  if (rows[0].status === 'locked') throw new ApiError(403, 'Tài khoản đã bị khóa');

  req.user = rows[0];
  next();
}

// Dùng sau authenticate, ví dụ router.use(requireRole('admin')) cho các route quản trị
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new ApiError(403, 'Bạn không có quyền thực hiện thao tác này');
  next();
};

// Các route học tập, thú cưng, khu vườn, cửa hàng, xu: quản trị viên không tham gia học nên không được gọi
export const learnerOnly = (req, res, next) => {
  if (req.user.role !== 'learner') throw new ApiError(403, 'Chức năng này chỉ dành cho người học');
  next();
};
