-- =============================================================
-- Study Garden - Hệ thống khuyến khích tự học qua trò chơi hóa
-- Lược đồ CSDL theo CDM 13 thực thể (MySQL 8 / MariaDB 10.4+ trong XAMPP)
-- Thực thể: Vai Trò, Cấp Độ, Người Dùng, Cài Đặt Pomodoro, Mục Tiêu, Nhiệm Vụ,
--           Phiên Học, Phần Thưởng, Loại Vật Phẩm, Vật Phẩm, Thú Cưng, Cây Trồng, Giao Dịch Mua
-- Hai bảng nối: pet_items (Trang bị), inventories (Sở hữu)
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
  source_type ENUM('session', 'task', 'goal', 'streak', 'level_up', 'pet_milestone') NOT NULL,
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
-- 11. Thú cưng ảo (mỗi người dùng một con)
-- -------------------------------------------------------------
CREATE TABLE pets (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL UNIQUE,
  name          VARCHAR(50) NOT NULL DEFAULT 'Bé Mầm',
  stage         ENUM('egg', 'baby', 'teen', 'adult') NOT NULL DEFAULT 'egg',
  growth_points INT UNSIGNED NOT NULL DEFAULT 0,
  satiety       TINYINT UNSIGNED NOT NULL DEFAULT 80,
  mood          ENUM('happy', 'normal', 'hungry', 'sad') NOT NULL DEFAULT 'normal',
  last_fed_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
-- -------------------------------------------------------------
CREATE TABLE plants (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  seed_item_id     INT UNSIGNED NOT NULL,
  slot_x           TINYINT UNSIGNED NOT NULL,
  slot_y           TINYINT UNSIGNED NOT NULL,
  stage            ENUM('seed', 'sprout', 'young', 'mature', 'bloom') NOT NULL DEFAULT 'seed',
  watered_sessions SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status           ENUM('growing', 'withered') NOT NULL DEFAULT 'growing',
  last_watered_at  DATETIME NULL,
  planted_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_plants_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_plants_seed FOREIGN KEY (seed_item_id) REFERENCES items(id),
  UNIQUE KEY uq_plant_slot (user_id, slot_x, slot_y)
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
