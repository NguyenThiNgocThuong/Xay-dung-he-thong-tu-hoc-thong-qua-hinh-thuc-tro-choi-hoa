/**
 * TẬP TIN: services/zalopay.service.js – gọi cổng thanh toán ZaloPay (API v2), mặc định là môi trường sandbox.
 * VAI TRÒ: createPayment tạo đơn và trả trang thanh toán; queryPayment hỏi trạng thái đơn (cùng giao diện với momo.service.js).
 * HOẠT ĐỘNG: yêu cầu ký HMAC-SHA256 bằng key1 trên chuỗi tham số nối bằng "|". Không dùng callback vì localhost không nhận được:
 *   kết quả luôn do server chủ động hỏi, không tin tham số trên URL khi người dùng quay về.
 */
import { APP_NAME } from '../config/brand.js';
import crypto from 'node:crypto';
import env from '../config/env.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { postGateway } from '../utils/gateway.js';

const { zalopay } = env;
const MIN_EXPIRE_SECONDS = 300; // ZaloPay không nhận hạn ngắn hơn

const sign = (...parts) => crypto.createHmac('sha256', zalopay.key1).update(parts.join('|')).digest('hex');
const call = (path, body) => postGateway('ZaloPay', `${zalopay.endpoint}${path}`, { body: new URLSearchParams(body) });

// Mã đơn gửi ZaloPay: bắt buộc mở đầu bằng ngày tạo yymmdd (giờ Việt Nam). Lấy từ created_at để lúc hỏi lại dựng ra đúng mã cũ
export const transIdOf = (topup) => `${String(topup.createdAt).slice(2, 10).replaceAll('-', '')}_${topup.code}-${topup.id}`;

// Tạo đơn, trả về URL trang thanh toán ZaloPay
export async function createPayment(topup) {
  const transId = transIdOf(topup);
  const time = Date.now();
  const user = APP_NAME.replace(/\s+/g, ''); // không gửi thông tin người học cho cổng thanh toán
  const item = '[]';
  const embedData = JSON.stringify({ redirecturl: `${env.clientUrl}/shop?topup=${topup.id}`, preferred_payment_method: [] });
  const data = await call('/create', {
    app_id: zalopay.appId,
    app_user: user,
    app_trans_id: transId,
    app_time: time,
    expire_duration_seconds: Math.max(MIN_EXPIRE_SECONDS, config.topup.expireMinutes * 60),
    amount: topup.amountVnd,
    item,
    embed_data: embedData,
    description: `Nap xu ${topup.code}`,
    bank_code: '', // để trống: cho chọn ví, thẻ ATM hoặc thẻ quốc tế
    mac: sign(zalopay.appId, transId, user, topup.amountVnd, time, embedData, item),
  });
  if (data.return_code !== 1 || !data.order_url) {
    console.error('[ZaloPay] Tạo đơn thất bại:', data.sub_return_code, data.sub_return_message);
    throw new ApiError(502, `ZaloPay từ chối tạo giao dịch: ${data.sub_return_message || data.return_message || 'không rõ lý do'}`);
  }
  return data.order_url;
}

// Lỗi do yêu cầu hỏi sai chữ ký, sai tham số, quá tải...: không nói lên đơn đã trả hay chưa nên không được hủy giao dịch
const INCONCLUSIVE = new Set([-401, -402, -429, -500]);

// Đổi phản hồi của ZaloPay thành { state: 'paid' | 'waiting' | 'failed' | 'unknown', transId, message }
export function readResult(data, { amount }) {
  const base = { transId: data.zp_trans_id ? String(data.zp_trans_id) : null, message: data.sub_return_message || data.return_message || '' };
  if (data.return_code === 1) return { ...base, state: Number(data.amount) === Number(amount) ? 'paid' : 'unknown' };
  if (data.return_code === 3) return { ...base, state: 'waiting' };
  return { ...base, state: data.return_code === 2 && !INCONCLUSIVE.has(data.sub_return_code) ? 'failed' : 'unknown' };
}

// Hỏi ZaloPay trạng thái của đơn
export async function queryPayment(topup) {
  const transId = transIdOf(topup);
  const data = await call('/query', { app_id: zalopay.appId, app_trans_id: transId, mac: sign(zalopay.appId, transId, zalopay.key1) });
  return readResult(data, { amount: topup.amountVnd });
}
