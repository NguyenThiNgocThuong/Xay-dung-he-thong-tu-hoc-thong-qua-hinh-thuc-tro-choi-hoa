/**
 * TẬP TIN: controllers/auth.controller.js – API tài khoản (/api/auth/*).
 * VAI TRÒ: đăng ký (tạo user + cài đặt Pomodoro + trứng thỏ), đăng nhập (bcrypt so mật khẩu -> JWT), xác minh email,
 *   quên/đặt lại/đổi mật khẩu.
 * HOẠT ĐỘNG: validate body -> truy vấn CSDL -> ký token (utils/tokens.js) -> gửi email nếu cần -> trả JSON.
 */
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../config/db.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { signAccessToken, signResetToken, signVerifyToken, verifyToken } from '../utils/tokens.js';
import { validate } from '../utils/validate.js';
import { getProfile } from '../services/user.service.js';
import { createPet } from '../services/pet.service.js';
import config from '../config/gamification.config.js';
import { sendResetPasswordEmail, sendVerificationEmail } from '../services/mail.service.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const rules = {
  email: { type: 'string', label: 'Email', required: true, max: 255, pattern: EMAIL },
  password: { type: 'string', label: 'Mật khẩu', required: true, min: 6, max: 72 },
  displayName: { type: 'string', label: 'Tên hiển thị', required: true, min: 2, max: 100 },
};

// Chưa cấu hình SMTP và không phải môi trường thật: trả token trong phản hồi để vẫn thử được luồng
const exposeToken = (name, token) => (env.exposeTokens ? { [name]: token } : {});

// POST /api/auth/register
export async function register(req, res) {
  const { email, password, displayName } = validate(req.body, rules);
  const passwordHash = await bcrypt.hash(password, 10);

  const userId = await withTransaction(async (conn) => {
    const [exists] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
    if (exists.length > 0) throw new ApiError(409, 'Email này đã được đăng ký');

    const [[role]] = await conn.query("SELECT id FROM roles WHERE name = 'learner'");
    const [result] = await conn.query(
      'INSERT INTO users (role_id, email, password_hash, display_name) VALUES (?, ?, ?, ?)',
      [role.id, email, passwordHash, displayName],
    );
    await conn.query('INSERT INTO pomodoro_settings (user_id) VALUES (?)', [result.insertId]);
    await createPet(conn, result.insertId, config.pet.defaultSpecies, true); // bé đầu tiên trong bộ sưu tập, bắt đầu là trứng
    return result.insertId;
  });

  // Tài khoản đã tạo xong nên gửi email lỗi thì không hủy đăng ký; người dùng gửi lại được ở trang Hồ sơ
  const verificationToken = signVerifyToken({ id: userId });
  let emailSent = true;
  try {
    await sendVerificationEmail({ email, display_name: displayName }, verificationToken);
  } catch {
    emailSent = false;
  }

  res.status(201).json({
    token: signAccessToken({ id: userId }),
    user: await getProfile(userId),
    emailSent: emailSent && env.mail.enabled,
    ...exposeToken('verificationToken', verificationToken),
  });
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = validate(req.body, { email: rules.email, password: { ...rules.password, min: 1 } });
  const [rows] = await pool.query('SELECT id, password_hash, status FROM users WHERE email = ?', [email]);

  const ok = rows.length > 0 && (await bcrypt.compare(password, rows[0].password_hash));
  if (!ok) throw new ApiError(401, 'Email hoặc mật khẩu không đúng');
  if (rows[0].status === 'locked') throw new ApiError(403, 'Tài khoản đã bị khóa');

  res.json({ token: signAccessToken(rows[0]), user: await getProfile(rows[0].id) });
}

// POST /api/auth/verify-email
export async function verifyEmail(req, res) {
  const { token } = validate(req.body, { token: { type: 'string', label: 'Mã xác minh', required: true } });
  const { sub } = verifyToken(token, 'verify');

  const [result] = await pool.query("UPDATE users SET status = 'active' WHERE id = ? AND status = 'pending'", [sub]);
  if (result.affectedRows === 0) {
    const [rows] = await pool.query('SELECT status FROM users WHERE id = ?', [sub]);
    if (rows.length === 0) throw new ApiError(404, 'Tài khoản không tồn tại');
  }
  res.json({ message: 'Đã xác minh email', user: await getProfile(sub) });
}

// POST /api/auth/resend-verification (đã đăng nhập)
export async function resendVerification(req, res) {
  if (req.user.status !== 'pending') throw new ApiError(409, 'Email đã được xác minh');
  const [[user]] = await pool.query('SELECT id, email, display_name FROM users WHERE id = ?', [req.user.id]);
  const token = signVerifyToken(user);
  await sendVerificationEmail(user, token);
  res.json({ message: `Đã gửi lại email xác minh tới ${user.email}`, ...exposeToken('verificationToken', token) });
}

// POST /api/auth/forgot-password - luôn trả cùng một thông báo để không lộ email nào có tài khoản
export async function forgotPassword(req, res) {
  const { email } = validate(req.body, { email: rules.email });
  const [rows] = await pool.query("SELECT id, email, display_name, password_hash, status FROM users WHERE email = ?", [email]);
  let extra = {};
  // Tài khoản bị khóa thì không gửi, nhưng vẫn trả cùng thông báo
  if (rows.length > 0 && rows[0].status !== 'locked') {
    const token = signResetToken(rows[0]);
    await sendResetPasswordEmail(rows[0], token);
    extra = exposeToken('resetToken', token);
  }
  res.json({ message: 'Nếu email này đã đăng ký, liên kết đặt lại mật khẩu đã được gửi tới hộp thư. Hãy kiểm tra cả mục Thư rác.', ...extra });
}

// POST /api/auth/reset-password
export async function resetPassword(req, res) {
  const { token, password } = validate(req.body, {
    token: { type: 'string', label: 'Mã đặt lại', required: true },
    password: rules.password,
  });
  const { sub, h } = verifyToken(token, 'reset');

  const [rows] = await pool.query('SELECT id, password_hash FROM users WHERE id = ?', [sub]);
  if (rows.length === 0 || rows[0].password_hash.slice(-10) !== h) {
    throw new ApiError(401, 'Liên kết không hợp lệ hoặc đã được sử dụng');
  }
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, 10), sub]);
  res.json({ message: 'Đã đặt lại mật khẩu' });
}

// POST /api/auth/change-password (đã đăng nhập)
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = validate(req.body, {
    currentPassword: { ...rules.password, label: 'Mật khẩu hiện tại', min: 1 },
    newPassword: { ...rules.password, label: 'Mật khẩu mới' },
  });
  const [[user]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new ApiError(400, 'Mật khẩu hiện tại không đúng');
  }
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), req.user.id]);
  res.json({ message: 'Đã đổi mật khẩu' });
}
