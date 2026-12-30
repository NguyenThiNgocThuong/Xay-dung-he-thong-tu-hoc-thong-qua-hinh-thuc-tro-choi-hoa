/**
 * TẬP TIN: utils/tokens.js – ký và kiểm tra JWT.
 * VAI TRÒ: hai loại token phân biệt bằng trường `purpose`: access (đăng nhập), reset (đặt lại mật khẩu, 1 giờ, dùng
 *   một lần vì gắn đoạn băm mật khẩu hiện tại); và mã xác minh email 6 chữ số (verifyCode/checkVerifyCode).
 */
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from './ApiError.js';

// CDM không có bảng phiên đăng nhập hay mã xác thực nên mọi token đều ký có hạn và không lưu CSDL.
// `purpose` ngăn dùng token loại này cho mục đích khác.
const sign = (purpose, payload, expiresIn) => jwt.sign({ purpose, ...payload }, env.jwt.secret, { expiresIn });

export const signAccessToken = (user) => sign('access', { sub: String(user.id) }, env.jwt.expiresIn);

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

// Mã xác minh email 6 chữ số, không lưu CSDL: băm HMAC (khóa bí mật của server) của id + email + khung thời gian
// `minutes` phút. Mã của khung hiện tại và khung liền trước đều nhận, nên mã dùng được ít nhất `minutes` phút
// (tối đa gấp đôi). Gắn email nên đổi email thì mã cũ hết hiệu lực.
const codeWindow = (now, minutes) => Math.floor(now / (minutes * 60 * 1000));
function codeFor(user, window) {
  const mac = crypto.createHmac('sha256', env.jwt.secret).update(`verify:${user.id}:${String(user.email).toLowerCase()}:${window}`).digest();
  return String(mac.readUInt32BE(0) % 1000000).padStart(6, '0');
}
export const verifyCode = (user, minutes, now = Date.now()) => codeFor(user, codeWindow(now, minutes));
export function checkVerifyCode(user, code, minutes, now = Date.now()) {
  const given = String(code).trim();
  if (!/^\d{6}$/.test(given)) return false;
  const w = codeWindow(now, minutes);
  return [w, w - 1].some((k) => crypto.timingSafeEqual(Buffer.from(codeFor(user, k)), Buffer.from(given)));
}
