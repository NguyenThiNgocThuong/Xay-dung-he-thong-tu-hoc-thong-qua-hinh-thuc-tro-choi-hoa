-- Đợt 4: mở rộng quyền admin và nguồn xu ngoài việc học (theo yêu cầu, ngoài CDM gốc, cần bổ sung vào sơ đồ)
--  * Quảng cáo: admin quản lý chiến dịch của đối tác (ad_campaigns); người học xem hết video thì được xu (ad_views,
--    thưởng ghi vào rewards loại 'ad', source_id = ad_views.id).
--  * Nạp xu (thanh toán GIẢ LẬP, không có tiền thật): gói nạp (coin_packages), giao dịch nạp (topups).
--  * Quà sự kiện: admin tặng xu/vật phẩm cho mọi tài khoản đang hoạt động (gift_events, rewards loại 'event').
-- Chạy một lần, sau các migration Đợt 3. Không mất dữ liệu.

ALTER TABLE rewards
  MODIFY source_type ENUM('session', 'task', 'goal', 'streak', 'level_up', 'pet_milestone', 'harvest', 'ad', 'event') NOT NULL;

UPDATE roles SET description = 'Quản trị viên: tài khoản, vật phẩm, quảng cáo, nạp xu, quà sự kiện, thống kê hệ thống'
 WHERE name = 'admin';

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  partner          VARCHAR(100) NOT NULL,          -- đối tác đặt quảng cáo
  title            VARCHAR(150) NOT NULL,
  video_url        VARCHAR(500) NOT NULL,          -- đường dẫn video (mp4/webm), ví dụ /ads/<tên>.webm trong client/public
  duration_seconds SMALLINT UNSIGNED NOT NULL,     -- phải xem đủ bấy nhiêu giây mới được xu (server kiểm theo giờ server)
  coins_per_view   SMALLINT UNSIGNED NOT NULL,
  max_views        INT UNSIGNED NULL,              -- tổng lượt xem có thưởng tối đa của chiến dịch; NULL = không giới hạn
  starts_on        DATE NULL,
  ends_on          DATE NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ad_views (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  campaign_id  INT UNSIGNED NOT NULL,
  started_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,                      -- NULL = bắt đầu xem nhưng chưa xem hết (không thưởng)
  coins        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_ad_views_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ad_views_campaign FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id),
  INDEX idx_ad_views_user (user_id, completed_at),
  INDEX idx_ad_views_campaign (campaign_id, completed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coin_packages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  price_vnd   INT UNSIGNED NOT NULL,
  coins       INT UNSIGNED NOT NULL,
  bonus_coins INT UNSIGNED NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS topups (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  package_id INT UNSIGNED NOT NULL,
  code       VARCHAR(20) NOT NULL UNIQUE,          -- mã giao dịch hiển thị cho người dùng
  amount_vnd INT UNSIGNED NOT NULL,                -- chép từ gói lúc tạo (gói đổi giá sau không ảnh hưởng)
  coins      INT UNSIGNED NOT NULL,                -- xu nhận được (gồm xu tặng thêm)
  status     ENUM('pending', 'paid', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending',
  note       VARCHAR(255) NULL,                    -- ghi chú của admin (xác nhận tay, hoàn tiền...)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at    DATETIME NULL,
  CONSTRAINT fk_topups_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_topups_package FOREIGN KEY (package_id) REFERENCES coin_packages(id),
  INDEX idx_topups_user (user_id, created_at),
  INDEX idx_topups_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gift_events (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(150) NOT NULL,
  coins      INT UNSIGNED NOT NULL DEFAULT 0,
  item_id    INT UNSIGNED NULL,
  quantity   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  recipients INT UNSIGNED NOT NULL DEFAULT 0,      -- số tài khoản đã nhận
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gift_events_item FOREIGN KEY (item_id) REFERENCES items(id),
  CONSTRAINT fk_gift_events_admin FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Gói nạp mẫu
INSERT INTO coin_packages (name, price_vnd, coins, bonus_coins)
SELECT v.name, v.price_vnd, v.coins, v.bonus_coins FROM (
  SELECT 'Túi xu nhỏ' AS name, 10000 AS price_vnd, 100 AS coins, 0 AS bonus_coins
  UNION ALL SELECT 'Túi xu vừa', 50000, 500, 50
  UNION ALL SELECT 'Rương xu', 100000, 1000, 150
) v
WHERE NOT EXISTS (SELECT 1 FROM coin_packages);

-- Chiến dịch mẫu: đối tác hư cấu, video demo tự dựng nằm trong client/public/ads/
INSERT INTO ad_campaigns (partner, title, video_url, duration_seconds, coins_per_view, max_views)
SELECT v.partner, v.title, v.video_url, v.duration_seconds, v.coins_per_view, v.max_views FROM (
  SELECT 'Nhà sách Hạt Đậu (đối tác mẫu)' AS partner, 'Sách hay mùa thi' AS title, '/ads/demo-books.webm' AS video_url,
         15 AS duration_seconds, 5 AS coins_per_view, 1000 AS max_views
  UNION ALL SELECT 'Bút Chì Vàng (đối tác mẫu)', 'Góc học tập xinh xắn', '/ads/demo-stationery.webm', 15, 5, NULL
) v
WHERE NOT EXISTS (SELECT 1 FROM ad_campaigns);
