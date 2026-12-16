import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../utils/tokens.js';

// Xác thực JWT rồi nạp người dùng từ CSDL (để tài khoản bị khóa mất hiệu lực ngay), gắn vào req.user
export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new ApiError(401, 'Bạn chưa đăng nhập');

  const payload = verifyToken(header.slice(7), 'access');
  const [rows] = await pool.query(
    'SELECT u.id, u.status, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?',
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
