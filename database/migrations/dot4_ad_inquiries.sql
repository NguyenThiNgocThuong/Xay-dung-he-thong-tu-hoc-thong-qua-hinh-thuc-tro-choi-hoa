-- Đợt 4 (18/12): Liên hệ thuê quảng cáo. Đối tác gửi yêu cầu từ trang công khai /advertise (không cần đăng nhập),
-- admin xem và đánh dấu trạng thái ở Quản trị > Liên hệ QC. Chạy một lần, không mất dữ liệu.
CREATE TABLE IF NOT EXISTS ad_inquiries (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company       VARCHAR(150) NOT NULL,                -- công ty / thương hiệu
  contact_name  VARCHAR(100) NOT NULL,                -- người liên hệ
  email         VARCHAR(150) NOT NULL,
  phone         VARCHAR(20)  NULL,
  budget        VARCHAR(20)  NULL,                    -- khoảng ngân sách (khóa trong contact.budgets của config)
  message       TEXT NOT NULL,
  status        ENUM('new','contacted','closed') NOT NULL DEFAULT 'new',
  admin_note    VARCHAR(500) NULL,
  ip            VARCHAR(45) NULL,                     -- chỉ dùng để giới hạn số lần gửi
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ad_inquiries_status (status, created_at),
  INDEX idx_ad_inquiries_email (email, created_at),
  INDEX idx_ad_inquiries_ip (ip, created_at)
) ENGINE=InnoDB;
