-- =============================================================
-- Study Garden - Hệ thống khuyến khích tự học qua trò chơi hóa
-- Lược đồ CSDL theo CDM 13 thực thể (MySQL 8 / MariaDB 10.4+ trong XAMPP)
-- Thực thể: Vai Trò, Cấp Độ, Người Dùng, Cài Đặt Pomodoro, Mục Tiêu, Nhiệm Vụ,
--           Phiên Học, Phần Thưởng, Loại Vật Phẩm, Vật Phẩm, Thú Cưng, Cây Trồng, Giao Dịch Mua
-- Hai bảng nối: pet_items (Trang bị), inventories (Sở hữu)
-- Thêm ở Đợt 3: pet_decors (chậu hoa đặt trang trí sân thú cưng), garden_decors (công trình đặt trong khu vườn)
-- Chạy: mở phpMyAdmin > tab SQL > dán file này > Go
-- =============================================================

DROP DATABASE IF EXISTS study_garden;
CREATE DATABASE study_garden CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE study_garden;

-- -------------------------------------------------------------
-- 1. Vai trò (learner, admin)
-- -------------------------------------------------------------
CREATE TABLE roles (
  id          TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(50) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 2. Cấp độ: mốc XP và xu thưởng khi lên cấp (dữ liệu trong seed.sql)
-- -------------------------------------------------------------
CREATE TABLE levels (
  id          TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(50) NOT NULL,
  min_xp      INT UNSIGNED NOT NULL UNIQUE,
  bonus_coins INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 3. Người dùng (gồm cả XP, xu, chuỗi ngày theo CDM)
-- -------------------------------------------------------------
CREATE TABLE users (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id            TINYINT UNSIGNED NOT NULL,
  level_id           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  email              VARCHAR(255) NOT NULL UNIQUE,
  password_hash      VARCHAR(255) NOT NULL,
  display_name       VARCHAR(100) NOT NULL,
  avatar             VARCHAR(255) NULL,
  daily_goal_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 50,
  total_xp           INT UNSIGNED NOT NULL DEFAULT 0,
  coins              INT UNSIGNED NOT NULL DEFAULT 0,
  water              SMALLINT UNSIGNED NOT NULL DEFAULT 10, -- bình nước tưới cây (giọt), học thì có nước, tối đa plant.water.capacity
  garden_theme       VARCHAR(30) NOT NULL DEFAULT 'spring', -- phong cảnh khu vườn đang dùng (gardenDecor.themes)
  pet_theme          VARCHAR(30) NOT NULL DEFAULT 'sakura', -- phong cảnh sân thú cưng đang dùng (pet.yard.themes)
  current_streak     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  longest_streak     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_study_date    DATE NULL,
  status             ENUM('pending', 'active', 'locked') NOT NULL DEFAULT 'pending',
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id),
  CONSTRAINT fk_users_level FOREIGN KEY (level_id) REFERENCES levels(id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 4. Cài đặt Pomodoro (1-1 với người dùng)
-- -------------------------------------------------------------
CREATE TABLE pomodoro_settings (
  id                         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                    INT UNSIGNED NOT NULL UNIQUE,
  focus_minutes              TINYINT UNSIGNED NOT NULL DEFAULT 25,
  short_break_minutes        TINYINT UNSIGNED NOT NULL DEFAULT 5,
  long_break_minutes         TINYINT UNSIGNED NOT NULL DEFAULT 15,
  sessions_before_long_break TINYINT UNSIGNED NOT NULL DEFAULT 4,
  sound_enabled              TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 5. Mục tiêu học tập
-- -------------------------------------------------------------
CREATE TABLE goals (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  title          VARCHAR(200) NOT NULL,
  description    TEXT NULL,
  target_minutes INT UNSIGNED NOT NULL DEFAULT 0,
  deadline       DATE NULL,
  status         ENUM('active', 'completed', 'archived') NOT NULL DEFAULT 'active',
  completed_at   DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_goals_user_status (user_id, status)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 6. Nhiệm vụ thuộc mục tiêu
-- -------------------------------------------------------------
CREATE TABLE tasks (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  goal_id             INT UNSIGNED NOT NULL,
  title               VARCHAR(200) NOT NULL,
  estimated_pomodoros TINYINT UNSIGNED NOT NULL DEFAULT 1,
  done_pomodoros      TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status              ENUM('todo', 'done') NOT NULL DEFAULT 'todo',
  completed_at        DATETIME NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_goal FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 7. Phiên học Pomodoro - nguồn dữ liệu của mọi phần thưởng
--    task_id có thể NULL: học tự do không gắn nhiệm vụ (CDM: Học cho 0,1)
-- -------------------------------------------------------------
CREATE TABLE study_sessions (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED NOT NULL,
  task_id         INT UNSIGNED NULL,
  planned_minutes TINYINT UNSIGNED NOT NULL DEFAULT 25,
  actual_minutes  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  started_at      DATETIME NOT NULL,
  last_active_at  DATETIME NULL,                    -- lần người học xác nhận còn học gần nhất (bắt đầu/tiếp tục/xác nhận)
  paused_at       DATETIME NULL,                    -- đang tạm dừng từ lúc này
  paused_seconds  INT UNSIGNED NOT NULL DEFAULT 0,  -- tổng thời gian tạm dừng/không phản hồi, không được tính
  ended_at        DATETIME NULL,
  status          ENUM('running', 'completed', 'cancelled') NOT NULL DEFAULT 'running',
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sessions_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
  INDEX idx_sessions_user_started (user_id, started_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 8. Phần thưởng (UNIQUE chống thưởng trùng một nguồn)
-- -------------------------------------------------------------
CREATE TABLE rewards (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  source_type ENUM('session', 'task', 'goal', 'streak', 'level_up', 'pet_milestone', 'harvest', 'ad', 'event', 'market') NOT NULL,
  source_id   INT UNSIGNED NOT NULL,
  xp          INT UNSIGNED NOT NULL DEFAULT 0,
  coins       INT UNSIGNED NOT NULL DEFAULT 0,
  content     VARCHAR(255) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rewards_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_reward_source (user_id, source_type, source_id),
  INDEX idx_rewards_user_created (user_id, created_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 9. Loại vật phẩm (food, accessory, seed)
-- -------------------------------------------------------------
CREATE TABLE item_categories (
  id          TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(30) NOT NULL UNIQUE,
  name        VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 10. Vật phẩm cửa hàng
-- -------------------------------------------------------------
CREATE TABLE items (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id  TINYINT UNSIGNED NOT NULL,
  name         VARCHAR(100) NOT NULL,
  description  VARCHAR(255) NULL,
  price        INT UNSIGNED NOT NULL,
  effect_value SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  model_key    VARCHAR(50) NOT NULL,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES item_categories(id)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 11. Thú cưng ảo: bộ sưu tập, mỗi người dùng tối đa một con mỗi loài; is_carried = con đang mang theo
-- -------------------------------------------------------------
CREATE TABLE pets (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  name          VARCHAR(50) NOT NULL DEFAULT 'Bé Bông',
  species       VARCHAR(20) NOT NULL DEFAULT 'bunny', -- loài: bunny (Thỏ Cúc Họa Mi), dog (Cún Bông), hamster (Bé Hamster), cat (Mèo Bông Tuyết)
  is_carried    TINYINT(1) NOT NULL DEFAULT 0, -- con đang mang theo (đồng hành phiên học, lớn lên khi học)
  stage         ENUM('egg', 'baby', 'teen', 'adult') NOT NULL DEFAULT 'egg',
  growth_points INT UNSIGNED NOT NULL DEFAULT 0,
  satiety       TINYINT UNSIGNED NOT NULL DEFAULT 80,
  mood          ENUM('happy', 'normal', 'hungry', 'sad') NOT NULL DEFAULT 'normal',
  last_fed_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_pet_species (user_id, species)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 12. Trang bị: phụ kiện của thú cưng (thuộc tính DangSuDung)
-- -------------------------------------------------------------
CREATE TABLE pet_items (
  pet_id  INT UNSIGNED NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  in_use  TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (pet_id, item_id),
  CONSTRAINT fk_petitems_pet FOREIGN KEY (pet_id) REFERENCES pets(id) ON DELETE CASCADE,
  CONSTRAINT fk_petitems_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 13. Cây trồng trong khu vườn (Gieo từ: một vật phẩm hạt giống)
--     Tọa độ ô tính trong từng khu (zone), nên UNIQUE gồm cả zone
-- -------------------------------------------------------------
CREATE TABLE plants (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  seed_item_id     INT UNSIGNED NOT NULL,
  zone             VARCHAR(20) NOT NULL DEFAULT 'main', -- main = khu chính; lake/forest/meadow/mountain = khu mở rộng
  slot_x           TINYINT UNSIGNED NOT NULL,
  slot_y           TINYINT UNSIGNED NOT NULL,
  stage            ENUM('seed', 'sprout', 'young', 'mature', 'bloom') NOT NULL DEFAULT 'seed',
  watered_sessions SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- số lần tưới hợp lệ (quyết định giai đoạn)
  harvests         SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- số lần đã thu hoạch
  status           ENUM('growing', 'withered') NOT NULL DEFAULT 'growing',
  last_watered_at  DATETIME NULL,
  planted_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_plants_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_plants_seed FOREIGN KEY (seed_item_id) REFERENCES items(id),
  UNIQUE KEY uq_plant_slot (user_id, zone, slot_x, slot_y)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 14. Sở hữu: vật phẩm người dùng đang có (thuộc tính SoLuong)
-- -------------------------------------------------------------
CREATE TABLE inventories (
  user_id  INT UNSIGNED NOT NULL,
  item_id  INT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id),
  CONSTRAINT fk_inv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 15. Giao dịch mua (một giao dịch một vật phẩm)
-- -------------------------------------------------------------
CREATE TABLE purchases (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  item_id     INT UNSIGNED NOT NULL,
  quantity    SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unit_price  INT UNSIGNED NOT NULL,
  total_price INT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_purchases_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_purchases_item FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_purchases_user_created (user_id, created_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 16. Trang trí sân thú cưng (Đợt 3): chậu hoa (vật phẩm loại decor) đặt ở chỗ `spot` trên sân,
--     mỗi chỗ một chậu; đặt thì trừ khỏi kho đồ, cất thì trả lại kho
-- -------------------------------------------------------------
CREATE TABLE pet_decors (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id   INT UNSIGNED NOT NULL,
  spot      TINYINT UNSIGNED NOT NULL,
  item_id   INT UNSIGNED NOT NULL,
  placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_petdecor_spot (user_id, spot),
  CONSTRAINT fk_petdecors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_petdecors_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 18. Công trình sân thú cưng (Đợt 3): mẫu nhà / giếng / đài nước đang dùng (khóa trong pet.landmarks.slots của config);
-- chưa có dòng = mẫu gốc miễn phí; mẫu khác phải sở hữu vật phẩm pet_landmark tương ứng
CREATE TABLE pet_landmarks (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  slot       VARCHAR(20) NOT NULL,
  variant    VARCHAR(30) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_plandmark_slot (user_id, slot),
  CONSTRAINT fk_plandmark_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 17. Công trình trong khu vườn (Đợt 3): vật phẩm loại garden_decor đặt lên ô đất đã mở khóa; (slot_x, slot_y) là ô góc,
--     công trình chiếm footprint ô theo gardenDecor.footprint (config server); cất thì trả lại kho đồ
-- -------------------------------------------------------------
CREATE TABLE garden_decors (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id   INT UNSIGNED NOT NULL,
  item_id   INT UNSIGNED NOT NULL,
  zone      VARCHAR(20) NOT NULL DEFAULT 'main',
  slot_x    TINYINT UNSIGNED NOT NULL,
  slot_y    TINYINT UNSIGNED NOT NULL,
  placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gdecor_slot (user_id, zone, slot_x, slot_y),
  CONSTRAINT fk_gdecor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_gdecor_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 19. Chiến dịch quảng cáo (Đợt 4): đối tác, video, xu mỗi lượt xem, ngày chạy, giới hạn lượt; admin quản lý
-- -------------------------------------------------------------
CREATE TABLE ad_campaigns (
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
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 20. Lượt xem quảng cáo (Đợt 4): xem đủ thời lượng (giờ server) mới thưởng; thưởng ghi rewards loại ad, source_id = id
-- -------------------------------------------------------------
CREATE TABLE ad_views (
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
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 21. Gói nạp xu (Đợt 4): thanh toán giả lập
-- -------------------------------------------------------------
CREATE TABLE coin_packages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  price_vnd   INT UNSIGNED NOT NULL,
  coins       INT UNSIGNED NOT NULL,
  bonus_coins INT UNSIGNED NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 22. Giao dịch nạp xu (Đợt 4): pending -> paid (cộng xu) / cancelled; admin hoàn tiền -> refunded (trừ lại xu)
-- -------------------------------------------------------------
CREATE TABLE topups (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  package_id INT UNSIGNED NOT NULL,
  code       VARCHAR(20) NOT NULL UNIQUE,          -- mã giao dịch hiển thị cho người dùng
  amount_vnd INT UNSIGNED NOT NULL,                -- chép từ gói lúc tạo (gói đổi giá sau không ảnh hưởng)
  coins      INT UNSIGNED NOT NULL,                -- xu nhận được (gồm xu tặng thêm)
  status     ENUM('pending', 'paid', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending',
  method     ENUM('demo', 'momo', 'zalopay') NOT NULL DEFAULT 'demo', -- giả lập bấm xác nhận / cổng sandbox
  pay_url    VARCHAR(500) NULL,                    -- trang thanh toán của cổng cho giao dịch đang chờ
  gateway_trans_id VARCHAR(50) NULL,               -- mã giao dịch phía cổng khi đã thanh toán
  note       VARCHAR(255) NULL,                    -- ghi chú của admin (xác nhận tay, hoàn tiền...)
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at    DATETIME NULL,
  CONSTRAINT fk_topups_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_topups_package FOREIGN KEY (package_id) REFERENCES coin_packages(id),
  INDEX idx_topups_user (user_id, created_at),
  INDEX idx_topups_status (status, created_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 23. Quà sự kiện (Đợt 4): admin tặng xu/vật phẩm cho mọi người học đang hoạt động; xu ghi rewards loại event
-- -------------------------------------------------------------
CREATE TABLE gift_events (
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
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 24. Chợ nông sản: mỗi lần bán nông sản lấy xu (xu ghi rewards loại market, source_id = id)
-- -------------------------------------------------------------
CREATE TABLE produce_sales (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  item_id     INT UNSIGNED NOT NULL,                 -- nông sản đã bán (loại produce)
  quantity    SMALLINT UNSIGNED NOT NULL,
  unit_price  INT UNSIGNED NOT NULL,                 -- giá mỗi món lúc bán
  total_coins INT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_produce_sales_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_produce_sales_item FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_produce_sales_user_created (user_id, created_at)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- 25. Liên hệ thuê quảng cáo: đối tác gửi từ trang công khai /advertise, admin theo dõi trạng thái
-- -------------------------------------------------------------
CREATE TABLE ad_inquiries (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company       VARCHAR(150) NOT NULL,
  contact_name  VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  phone         VARCHAR(20)  NULL,
  budget        VARCHAR(20)  NULL,                    -- khóa trong contact.budgets của gamification.config.js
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

-- -------------------------------------------------------------
-- 26. Thư trả lời yêu cầu thuê quảng cáo: admin gửi email cho đối tác ngay trong trang quản trị, mỗi thư một dòng
-- -------------------------------------------------------------
CREATE TABLE ad_inquiry_replies (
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
