-- =============================================================
-- Đợt 3: phiên học dài (chế độ Dòng chảy), hỏi "còn học không" và tạm dừng được ghi nhận trên server.
-- Thêm 3 cột cho study_sessions; không đổi dữ liệu cũ. Chạy một lần (phpMyAdmin > SQL).
-- =============================================================
USE study_garden;

ALTER TABLE study_sessions
  ADD COLUMN last_active_at DATETIME NULL AFTER started_at,
  ADD COLUMN paused_at DATETIME NULL AFTER last_active_at,
  ADD COLUMN paused_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER paused_at;
