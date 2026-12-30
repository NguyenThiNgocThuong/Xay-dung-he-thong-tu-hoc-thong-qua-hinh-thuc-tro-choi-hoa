/**
 * TẬP TIN: utils/gateway.js – gửi yêu cầu POST tới cổng thanh toán bên ngoài (MoMo, ZaloPay).
 * VAI TRÒ: giới hạn thời gian chờ và đổi mọi lỗi mạng thành một thông báo dễ hiểu.
 */
import config from '../config/gamification.config.js';
import ApiError from './ApiError.js';

export async function postGateway(name, url, init) {
  try {
    const res = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(config.topup.gatewayTimeoutSeconds * 1000), ...init });
    return await res.json();
  } catch (err) {
    console.error(`[${name}] Không gọi được cổng thanh toán:`, err.cause?.code || err.message);
    throw new ApiError(503, `Không kết nối được ${name} lúc này, hãy thử lại hoặc chọn cách khác`);
  }
}
