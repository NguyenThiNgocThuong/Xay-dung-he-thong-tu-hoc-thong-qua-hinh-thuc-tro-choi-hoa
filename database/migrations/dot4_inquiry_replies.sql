-- Đợt 4 (26/12): admin trả lời yêu cầu thuê quảng cáo bằng email ngay trong Quản trị > Liên hệ QC (gửi qua SMTP của hệ thống).
-- Mỗi thư đã gửi một dòng để xem lại lịch sử trao đổi. Chạy sau dot4_ad_inquiries.sql, một lần, không mất dữ liệu.
CREATE TABLE IF NOT EXISTS ad_inquiry_replies (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inquiry_id  INT UNSIGNED NOT NULL,
  admin_id    INT UNSIGNED NULL,                    -- admin đã gửi (xóa tài khoản admin thì giữ thư, để NULL)
  to_email    VARCHAR(150) NOT NULL,                -- địa chỉ đã gửi tới (đối tác có thể đổi email sau)
  subject     VARCHAR(200) NOT NULL,
  body        TEXT NOT NULL,
  sent_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inquiry_replies_inquiry FOREIGN KEY (inquiry_id) REFERENCES ad_inquiries(id) ON DELETE CASCADE,
  CONSTRAINT fk_inquiry_replies_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_inquiry_replies_inquiry (inquiry_id, sent_at)
) ENGINE=InnoDB;
