/**
 * TẬP TIN: controllers/contact.controller.js – liên hệ thuê quảng cáo.
 * VAI TRÒ:
 *   - Công khai (/api/contact, không cần đăng nhập): xem thông tin hình thức quảng cáo, gửi yêu cầu hợp tác.
 *   - Quản trị (/api/admin/ad-inquiries): xem danh sách yêu cầu kèm thư đã trả lời, đổi trạng thái, ghi chú,
 *     trả lời đối tác bằng email (gửi qua SMTP của hệ thống, lưu bảng ad_inquiry_replies).
 * Chống gửi tràn: giới hạn số yêu cầu theo email/ngày và tổng số yêu cầu/giờ (nhóm contact trong config), ô bẫy `website`
 * mà người thật không thấy (bot điền vào thì giả vờ đã nhận, không lưu).
 */
import pool from '../config/db.js';
import env from '../config/env.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { sendInquiryReply } from '../services/mail.service.js';

const BUDGET_KEYS = config.contact.budgets.map((b) => b.key);
const STATUSES = ['new', 'contacted', 'closed'];

const inquiryRules = {
  company: { type: 'string', label: 'Công ty / thương hiệu', required: true, min: 2, max: 150 },
  contactName: { type: 'string', label: 'Người liên hệ', required: true, min: 2, max: 100 },
  email: { type: 'string', label: 'Email', required: true, max: 150, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  phone: { type: 'string', label: 'Số điện thoại', max: 20, pattern: /^[0-9+().\s-]{8,20}$/ },
  budget: { type: 'enum', label: 'Ngân sách', values: BUDGET_KEYS },
  message: { type: 'string', label: 'Nội dung', required: true, min: 10, max: 2000 },
};

const toReply = (r) => ({ id: r.id, toEmail: r.to_email, subject: r.subject, body: r.body, sentAt: r.sent_at, adminName: r.admin_name ?? null });

// Thư đã trả lời của các yêu cầu (mới nhất trước), gom theo id yêu cầu
async function repliesOf(ids) {
  if (!ids.length) return {};
  const [rows] = await pool.query(
    `SELECT r.*, u.display_name AS admin_name FROM ad_inquiry_replies r LEFT JOIN users u ON u.id = r.admin_id
      WHERE r.inquiry_id IN (?) ORDER BY r.sent_at DESC, r.id DESC`,
    [ids],
  );
  const by = {};
  for (const r of rows) (by[r.inquiry_id] ??= []).push(toReply(r));
  return by;
}

const toInquiry = (r) => ({
  id: r.id,
  company: r.company,
  contactName: r.contact_name,
  email: r.email,
  phone: r.phone,
  budget: r.budget,
  message: r.message,
  status: r.status,
  adminNote: r.admin_note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

// GET /api/contact/ads – thông tin cho trang liên hệ: số người học, giới hạn lượt xem, các khoảng ngân sách
export async function adInfo(req, res) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS learners FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'learner' AND u.status = 'active'`,
  );
  res.json({ learners: Number(row.learners) || 0, adsPerDay: config.ads.maxViewsPerDay, budgets: config.contact.budgets });
}

// POST /api/contact/ads – đối tác gửi yêu cầu thuê quảng cáo
export async function submitInquiry(req, res) {
  // ô bẫy: người dùng thật không thấy ô này nên luôn để trống
  if (req.body?.website) return res.status(201).json({ ok: true });

  const data = validate(req.body, inquiryRules);
  const email = data.email.toLowerCase();
  const ip = req.ip ?? null;

  const [[counts]] = await pool.query(
    `SELECT SUM(email = ?) AS by_email, SUM(created_at > NOW() - INTERVAL 1 HOUR) AS last_hour
       FROM ad_inquiries WHERE created_at > NOW() - INTERVAL 1 DAY`,
    [email],
  );
  if (Number(counts.by_email) >= config.contact.maxPerEmailPerDay) {
    throw new ApiError(429, 'Email này đã gửi khá nhiều yêu cầu hôm nay, vui lòng chờ chúng tôi phản hồi');
  }
  if (Number(counts.last_hour) >= config.contact.maxPerHour) {
    throw new ApiError(429, 'Hệ thống đang nhận quá nhiều yêu cầu, vui lòng thử lại sau ít phút');
  }

  await pool.query(
    'INSERT INTO ad_inquiries (company, contact_name, email, phone, budget, message, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [data.company, data.contactName, email, data.phone ?? null, data.budget ?? null, data.message, ip],
  );
  res.status(201).json({ ok: true });
}

// GET /api/admin/ad-inquiries?status=&page=
export async function listInquiries(req, res) {
  const status = STATUSES.includes(req.query.status) ? req.query.status : null;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const size = config.admin.pageSize;
  const where = status ? 'WHERE status = ?' : '';
  const args = status ? [status] : [];
  const [rows] = await pool.query(
    `SELECT * FROM ad_inquiries ${where} ORDER BY (status = 'new') DESC, created_at DESC LIMIT ? OFFSET ?`,
    [...args, size, (page - 1) * size],
  );
  const [[total]] = await pool.query(`SELECT COUNT(*) AS n FROM ad_inquiries ${where}`, args);
  const [[fresh]] = await pool.query(`SELECT COUNT(*) AS n FROM ad_inquiries WHERE status = 'new'`);
  const replies = await repliesOf(rows.map((r) => r.id));
  res.json({
    inquiries: rows.map((r) => ({ ...toInquiry(r), replies: replies[r.id] ?? [] })),
    mailEnabled: env.mail.enabled, // chưa cấu hình SMTP thì giao diện báo không gửi được thư
    total: Number(total.n),
    newCount: Number(fresh.n),
    page,
    pageSize: size,
    budgets: config.contact.budgets,
  });
}

// PATCH /api/admin/ad-inquiries/:id { status?, adminNote? }
export async function updateInquiry(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body, {
    status: { type: 'enum', label: 'Trạng thái', values: STATUSES },
    adminNote: { type: 'string', label: 'Ghi chú', max: 500, nullable: true },
  });
  const sets = [];
  const args = [];
  if (data.status !== undefined) {
    sets.push('status = ?');
    args.push(data.status);
  }
  if ('adminNote' in data) {
    sets.push('admin_note = ?');
    args.push(data.adminNote || null);
  }
  if (sets.length) await pool.query(`UPDATE ad_inquiries SET ${sets.join(', ')} WHERE id = ?`, [...args, id]);
  const [[row]] = await pool.query('SELECT * FROM ad_inquiries WHERE id = ?', [id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy yêu cầu liên hệ');
  res.json({ inquiry: toInquiry(row) });
}

// POST /api/admin/ad-inquiries/:id/reply { subject, body } – gửi email trả lời đối tác rồi lưu lại thư đã gửi.
// Gửi được mới lưu; yêu cầu đang "Mới" tự chuyển sang "Đã liên hệ".
export async function replyInquiry(req, res) {
  const id = parseId(req.params.id);
  const rules = config.contact.reply;
  const data = validate(req.body, {
    subject: { type: 'string', label: 'Tiêu đề', required: true, min: 3, max: rules.subjectMax },
    body: { type: 'string', label: 'Nội dung', required: true, min: rules.bodyMin, max: rules.bodyMax },
  });
  const [[row]] = await pool.query('SELECT * FROM ad_inquiries WHERE id = ?', [id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy yêu cầu liên hệ');
  if (!env.mail.enabled) throw new ApiError(503, 'Hệ thống chưa cấu hình SMTP nên không gửi được email');

  // Bấm Gửi hai lần liền hoặc gửi dồn dập cho cùng một đối tác
  const [[sent]] = await pool.query(
    `SELECT SUM(body = ? AND sent_at > NOW() - INTERVAL ? MINUTE) AS dup, SUM(sent_at > NOW() - INTERVAL 1 DAY) AS today
       FROM ad_inquiry_replies WHERE inquiry_id = ?`,
    [data.body, rules.duplicateWindowMinutes, id],
  );
  if (Number(sent.dup) > 0) throw new ApiError(409, 'Thư này vừa được gửi, không gửi lại lần nữa');
  if (Number(sent.today) >= rules.maxPerInquiryPerDay) throw new ApiError(429, `Mỗi yêu cầu chỉ gửi tối đa ${rules.maxPerInquiryPerDay} thư mỗi ngày`);

  await sendInquiryReply({ to: row.email, subject: data.subject, body: data.body }); // lỗi gửi: 503, không lưu gì
  const [ins] = await pool.query('INSERT INTO ad_inquiry_replies (inquiry_id, admin_id, to_email, subject, body) VALUES (?, ?, ?, ?, ?)', [
    id, req.user.id, row.email, data.subject, data.body,
  ]);
  if (row.status === 'new') await pool.query("UPDATE ad_inquiries SET status = 'contacted' WHERE id = ?", [id]);
  const [[reply]] = await pool.query(
    'SELECT r.*, u.display_name AS admin_name FROM ad_inquiry_replies r LEFT JOIN users u ON u.id = r.admin_id WHERE r.id = ?',
    [ins.insertId],
  );
  res.status(201).json({ reply: toReply(reply), status: row.status === 'new' ? 'contacted' : row.status });
}
