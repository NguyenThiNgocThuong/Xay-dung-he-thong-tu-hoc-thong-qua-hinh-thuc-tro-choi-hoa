/**
 * TẬP TIN: services/mail.service.js – gửi email qua SMTP (nodemailer, mặc định Gmail).
 * VAI TRÒ: gửi email xác minh tài khoản (mã 6 chữ số), email đặt lại mật khẩu (nút bấm chứa token)
 *   và thư admin trả lời đối tác thuê quảng cáo.
 * HOẠT ĐỘNG: chưa cấu hình SMTP_USER/SMTP_PASS thì không gửi; ở môi trường dev link được in ra console.
 */
import { lookup } from 'node:dns/promises';
import nodemailer from 'nodemailer';
import env from '../config/env.js';
import { APP_NAME } from '../config/brand.js';
import ApiError from '../utils/ApiError.js';

// Gửi email qua SMTP (cấu hình trong server/.env). Chưa cấu hình thì in liên kết ra console thay vì gửi.
// Tự tra địa chỉ bằng dns.lookup (bộ phân giải của hệ điều hành): nodemailer hỏi thẳng máy chủ DNS,
// trên máy có nhiều card mạng/VPN Node có thể lấy nhầm 127.0.0.1 và báo lỗi EDNS.
async function createTransporter() {
  const { address } = await lookup(env.mail.host);
  return nodemailer.createTransport({
    host: address,
    port: env.mail.port,
    secure: env.mail.port === 465, // 465 dùng SSL; 587 dùng STARTTLS
    auth: { user: env.mail.user, pass: env.mail.pass },
    tls: { servername: env.mail.host }, // kết nối bằng IP nhưng vẫn kiểm chứng chỉ theo tên máy chủ
    // Mạng chặn cổng SMTP thì báo lỗi sau ~20 giây thay vì treo yêu cầu
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

// Kiểm tra đăng nhập SMTP lúc khởi động để biết sớm khi sai mật khẩu ứng dụng
export async function verifyMailer() {
  if (!env.mail.enabled) {
    console.warn('[mail] Chưa cấu hình SMTP_USER/SMTP_PASS: email không được gửi, liên kết sẽ in ra console');
    return;
  }
  try {
    const transporter = await createTransporter();
    await transporter.verify();
    console.log(`[mail] Sẵn sàng gửi email từ ${env.mail.user}`);
  } catch (err) {
    console.error(`[mail] Không đăng nhập được SMTP (${err.code || err.message}). Kiểm tra SMTP_USER/SMTP_PASS trong server/.env`);
  }
}

// Thoát ký tự HTML để tên người dùng không chèn được mã vào nội dung email
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Email chỉ có mã (không nút bấm): mã to ở giữa để người dùng chép vào trang xác minh
function codeLayout({ name, intro, code, note }) {
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f6f3fc;padding:24px">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;color:#1d1535">
      <h2 style="margin:0 0 16px;color:#58a700">${APP_NAME}</h2>
      <p>Chào ${escapeHtml(name)},</p>
      <p>${intro}</p>
      <p style="text-align:center;margin:28px 0">
        <span style="display:inline-block;background:#f6f3fc;border:2px solid #58cc02;border-radius:12px;padding:12px 24px;font-size:32px;font-weight:bold;letter-spacing:10px;color:#1d1535">${code}</span>
      </p>
      <p style="font-size:13px;color:#6e6690">${note}</p>
    </div>
  </div>`;
  const text = `Chào ${name},\n\n${intro.replace(/<[^>]+>/g, '')}\n\nMã xác minh: ${code}\n\n${note}`;
  return { html, text };
}

// Khung email chung: lời chào, đoạn giải thích, một nút bấm và liên kết dự phòng
function layout({ name, intro, button, link, note }) {
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f6f3fc;padding:24px">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;color:#1d1535">
      <h2 style="margin:0 0 16px;color:#58a700">${APP_NAME}</h2>
      <p>Chào ${escapeHtml(name)},</p>
      <p>${intro}</p>
      <p style="text-align:center;margin:28px 0">
        <a href="${link}" style="background:#58cc02;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:12px;display:inline-block">${button}</a>
      </p>
      <p style="font-size:13px;color:#6e6690">Nếu nút không bấm được, hãy mở liên kết sau:<br><a href="${link}" style="color:#1899d6;word-break:break-all">${link}</a></p>
      <p style="font-size:13px;color:#6e6690">${note}</p>
    </div>
  </div>`;
  const text = `Chào ${name},\n\n${intro.replace(/<[^>]+>/g, '')}\n\n${button}: ${link}\n\n${note}`;
  return { html, text };
}

// Gửi một email (HTML + bản chữ thường); ném lỗi để controller trả 503 khi gửi thất bại
async function send(to, subject, content, link) {
  if (!env.mail.enabled) {
    console.log(`[mail] (chưa cấu hình SMTP) ${subject} -> ${to}: ${link}`);
    return;
  }
  try {
    const transporter = await createTransporter();
    await transporter.sendMail({ from: env.mail.from || env.mail.user, to, subject, ...content });
  } catch (err) {
    console.error(`[mail] Gửi "${subject}" tới ${to} thất bại:`, err.code || err.message);
    throw new ApiError(503, 'Không gửi được email lúc này, vui lòng thử lại sau');
  }
}

// Email đặt lại mật khẩu: link /reset-password?token=... (hạn 1 giờ)
export function sendResetPasswordEmail(user, token) {
  const link = `${env.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return send(
    user.email,
    `Đặt lại mật khẩu ${APP_NAME}`,
    layout({
      name: user.display_name,
      intro: `Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản ${APP_NAME}. Bấm nút bên dưới để đặt mật khẩu mới.`,
      button: 'Đặt lại mật khẩu',
      link,
      note: 'Liên kết có hiệu lực trong 1 giờ và chỉ dùng được một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này, mật khẩu của bạn vẫn giữ nguyên.',
    }),
    link,
  );
}

// Email xác minh tài khoản: mã 6 chữ số, người dùng nhập ở trang /verify-email (hiệu lực ít nhất `minutes` phút)
export function sendVerificationEmail(user, code, minutes) {
  return send(
    `${user.email}`,
    `Mã xác minh ${APP_NAME}: ${code}`,
    codeLayout({
      name: user.display_name,
      intro: `Cảm ơn bạn đã đăng ký ${APP_NAME}. Nhập mã dưới đây ở trang xác minh email để hoàn tất.`,
      code,
      note: `Mã có hiệu lực trong ${minutes} phút. Không chia sẻ mã này cho ai. Nếu bạn không đăng ký, hãy bỏ qua email này.`,
    }),
    `mã ${code}`,
  );
}

// Thư admin trả lời yêu cầu thuê quảng cáo: nội dung do admin viết (đã gồm lời chào), giữ xuống dòng, thoát HTML
export function sendInquiryReply({ to, subject, body }) {
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f6f3fc;padding:24px">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;color:#1d1535;line-height:1.55">
      <h2 style="margin:0 0 16px;color:#58a700">${APP_NAME}</h2>
      <div>${escapeHtml(body).replace(/\r?\n/g, '<br>')}</div>
      <p style="margin-top:24px;font-size:13px;color:#6e6690">Thư này trả lời yêu cầu hợp tác quảng cáo bạn đã gửi tại trang liên hệ của ${APP_NAME}. Bạn có thể trả lời trực tiếp thư này.</p>
    </div>
  </div>`;
  return send(to, subject, { html, text: body }, subject);
}
