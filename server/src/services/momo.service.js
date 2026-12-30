/**
 * TẬP TIN: services/momo.service.js – gọi cổng thanh toán MoMo (API v2), mặc định là môi trường sandbox.
 * VAI TRÒ: createPayment tạo đơn và trả trang thanh toán; queryPayment hỏi trạng thái đơn.
 * HOẠT ĐỘNG: mỗi yêu cầu ký HMAC-SHA256 trên chuỗi tham số theo đúng thứ tự MoMo quy định.
 *   Máy dev chạy localhost nên MoMo không gọi ngược (IPN) được: kết quả luôn do server chủ động hỏi queryPayment,
 *   không tin tham số trên URL khi người dùng quay về vì có thể sửa được.
 */
import crypto from 'node:crypto';
import env from '../config/env.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { postGateway } from '../utils/gateway.js';

const { momo } = env;

const sign = (fields) =>
  crypto
    .createHmac('sha256', momo.secretKey)
    .update(Object.entries(fields).map(([k, v]) => `${k}=${v}`).join('&'))
    .digest('hex');

const call = (path, body) =>
  postGateway('MoMo', `${momo.endpoint}${path}`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Mã đơn gửi MoMo: thêm id để không trùng (sandbox dùng chung tài khoản đối tác với nhiều người thử)
export const orderIdOf = (topup) => `${topup.code}-${topup.id}`;

// Tạo đơn, trả về URL trang thanh toán MoMo
export async function createPayment(topup) {
  const orderId = orderIdOf(topup);
  const amount = topup.amountVnd;
  const orderInfo = `Nap xu ${topup.code}`;
  const redirectUrl = `${env.clientUrl}/shop?topup=${topup.id}`;
  const ipnUrl = redirectUrl; // bắt buộc phải có; không dùng IPN (xem đầu file)
  const requestType = 'payWithMethod'; // cho chọn ví MoMo, thẻ ATM hoặc thẻ quốc tế
  const { partnerCode, accessKey } = momo;
  const signature = sign({ accessKey, amount, extraData: '', ipnUrl, orderId, orderInfo, partnerCode, redirectUrl, requestId: orderId, requestType });
  const data = await call('/create', {
    partnerCode,
    requestId: orderId,
    amount,
    orderId,
    orderInfo,
    redirectUrl,
    ipnUrl,
    requestType,
    extraData: '',
    lang: 'vi',
    orderExpireTime: config.topup.expireMinutes,
    signature,
  });
  if (data.resultCode !== 0 || !data.payUrl) {
    console.error('[momo] Tạo đơn thất bại:', data.resultCode, data.message);
    throw new ApiError(502, `MoMo từ chối tạo giao dịch: ${data.message || 'không rõ lý do'}`);
  }
  return data.payUrl;
}

// Mã kết quả nghĩa là đơn còn đang chờ: 1000 chờ người dùng, 7000/7002 đang xử lý, 9000 đã giữ tiền chờ xác nhận
const WAITING = new Set([1000, 7000, 7002, 9000]);
// Đơn chắc chắn không thành công: hết hạn, bị từ chối, bị hủy... Mã khác (lỗi hệ thống, sai tham số) không kết luận được
const FAILED = new Set([1001, 1002, 1003, 1004, 1005, 1006, 1007, 1017, 1026, 4001, 4002, 4100]);

// Đổi phản hồi của MoMo thành { state: 'paid' | 'waiting' | 'failed' | 'unknown', transId, message }
export function readResult(data, { orderId, amount }) {
  const base = { transId: data.transId ? String(data.transId) : null, message: data.message || '' };
  if (data.resultCode === 0) {
    // đúng đơn và đúng số tiền mới coi là đã trả
    return { ...base, state: data.orderId === orderId && Number(data.amount) === Number(amount) ? 'paid' : 'unknown' };
  }
  if (WAITING.has(data.resultCode)) return { ...base, state: 'waiting' };
  return { ...base, state: FAILED.has(data.resultCode) ? 'failed' : 'unknown' };
}

// Hỏi MoMo trạng thái của đơn
export async function queryPayment(topup) {
  const orderId = orderIdOf(topup);
  const requestId = `${orderId}-${Date.now()}`;
  const { partnerCode, accessKey } = momo;
  const data = await call('/query', { partnerCode, requestId, orderId, lang: 'vi', signature: sign({ accessKey, orderId, partnerCode, requestId }) });
  return readResult(data, { orderId, amount: topup.amountVnd });
}
