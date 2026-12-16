/**
 * TẬP TIN: utils/tokens.js – ký và kiểm tra JWT.
 * VAI TRÒ: ba loại token phân biệt bằng trường `purpose`: access (đăng nhập), verify (xác minh email, 2 ngày),
 *   reset (đặt lại mật khẩu, 1 giờ, dùng một lần vì gắn đoạn băm mật khẩu hiện tại).
 */
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from './ApiError.js';

// CDM không có bảng phiên đăng nhập hay mã xác thực nên mọi token đều ký có hạn và không lưu CSDL.
// `purpose` ngăn dùng token loại này cho mục đích khác.
const sign = (purpose, payload, expiresIn) => jwt.sign({ purpose, ...payload }, env.jwt.secret, { expiresIn });

export const signAccessToken = (user) => sign('access', { sub: String(user.id) }, env.jwt.expiresIn);
export const signVerifyToken = (user) => sign('verify', { sub: String(user.id) }, '2d');

// `h` là một đoạn băm mật khẩu hiện tại: đổi mật khẩu xong thì token đặt lại cũ tự vô hiệu (dùng một lần)
export const signResetToken = (user) =>
  sign('reset', { sub: String(user.id), h: user.password_hash.slice(-10) }, '1h');

export function verifyToken(token, purpose) {
  try {
    const payload = jwt.verify(token, env.jwt.secret);
    if (payload.purpose !== purpose) throw new Error('wrong purpose');
    return payload;
  } catch {
    throw new ApiError(401, purpose === 'access' ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' : 'Liên kết không hợp lệ hoặc đã hết hạn');
  }
}
