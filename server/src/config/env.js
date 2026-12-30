/**
 * TẬP TIN: config/env.js – đọc cấu hình môi trường từ server/.env.
 * VAI TRÒ: một nơi duy nhất chứa cổng, URL client, thông tin CSDL, khóa JWT, SMTP; file khác chỉ import `env`.
 * HOẠT ĐỘNG: process.loadEnvFile() nạp .env vào process.env, thiếu biến nào thì dùng giá trị mặc định cho máy dev (XAMPP).
 * SỬA KHI: đổi mật khẩu DB, cổng, JWT_SECRET... thì sửa server/.env, không sửa file này.
 */
import { APP_NAME } from './brand.js';

// Đọc biến môi trường từ server/.env (tính năng có sẵn của Node >= 20.12, không cần dotenv)
try {
  process.loadEnvFile(new URL('../../.env', import.meta.url));
} catch {
  console.warn('[env] Không tìm thấy server/.env, dùng giá trị mặc định. Hãy copy .env.example thành .env');
}

const isProduction = process.env.NODE_ENV === 'production';

// Gửi email qua SMTP (mặc định Gmail). Thiếu SMTP_USER/SMTP_PASS thì coi như chưa cấu hình email.
const mail = {
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 465,
  user: process.env.SMTP_USER || '',
  // Mật khẩu ứng dụng của Gmail (16 ký tự), không phải mật khẩu đăng nhập Gmail; bỏ khoảng trắng khi dán
  pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
  from: '',
};
// Tên người gửi luôn là tên web (brand.json); MAIL_FROM chỉ cho biết địa chỉ, trống thì dùng SMTP_USER
const fromAddress = process.env.MAIL_FROM?.match(/<([^>]+)>/)?.[1] || process.env.MAIL_FROM || mail.user;
if (fromAddress) mail.from = `"${APP_NAME}" <${fromAddress}>`;
mail.enabled = Boolean(mail.user && mail.pass);

// Cổng MoMo: mặc định là môi trường sandbox với khóa thử công khai trong tài liệu MoMo (không có tiền thật).
// Có tài khoản đối tác riêng thì đặt MOMO_* trong server/.env
const momo = {
  endpoint: process.env.MOMO_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api',
  partnerCode: process.env.MOMO_PARTNER_CODE || 'MOMO',
  accessKey: process.env.MOMO_ACCESS_KEY || 'F8BBA842ECF85',
  secretKey: process.env.MOMO_SECRET_KEY || 'K951B6PE1waDMi640xX08PD3vg6EkVlz',
};

// Cổng ZaloPay: mặc định là sandbox với ứng dụng thử dùng chung "Merchant Trial V2" (không có tiền thật).
// Có ứng dụng riêng thì đặt ZALOPAY_* trong server/.env
const zalopay = {
  endpoint: process.env.ZALOPAY_ENDPOINT || 'https://sb-openapi.zalopay.vn/v2',
  appId: Number(process.env.ZALOPAY_APP_ID) || 2554,
  key1: process.env.ZALOPAY_KEY1 || 'sdngKKJmqEMzvh5QQcdD2A9XBSKUNaYn',
};

const env = {
  isProduction,
  mail,
  momo,
  zalopay,
  // Chưa cấu hình email và không phải môi trường thật: trả token xác minh/đặt lại mật khẩu trong phản hồi
  // và in link ra console để vẫn thử được luồng. Đã cấu hình email thì chỉ gửi qua email.
  exposeTokens: !isProduction && !mail.enabled,
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'study_garden',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
};

export default env;
