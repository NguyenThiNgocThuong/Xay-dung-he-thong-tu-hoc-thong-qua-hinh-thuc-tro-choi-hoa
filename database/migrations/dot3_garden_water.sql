-- =============================================================
-- Đợt 3: bình nước tưới cây và thu hoạch, KHÔNG xóa dữ liệu.
--  - users.water: số giọt nước trong bình (học xong phiên/nhiệm vụ/mục tiêu thì có nước, tưới mỗi cây tốn 1 giọt)
--  - plants.harvests: số lần đã thu hoạch cây
--  - rewards.source_type thêm 'harvest' (xu nhận khi thu hoạch cây ra hoa)
--  - Ngưỡng giai đoạn đổi (Nảy mầm 1, Cây non 3, Trưởng thành 6, Ra hoa 10 lần tưới): đưa số lần tưới của cây cũ về
--    đúng mốc giai đoạn hiện tại để cây không nhảy giai đoạn.
-- Dùng cho CSDL đã tạo trước thay đổi này. Chạy: phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

ALTER TABLE users
  ADD COLUMN water SMALLINT UNSIGNED NOT NULL DEFAULT 10 AFTER coins;

ALTER TABLE plants
  ADD COLUMN harvests SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER watered_sessions;

ALTER TABLE rewards
  MODIFY source_type ENUM('session', 'task', 'goal', 'streak', 'level_up', 'pet_milestone', 'harvest') NOT NULL;

UPDATE plants
SET watered_sessions = CASE stage
  WHEN 'seed' THEN 0
  WHEN 'sprout' THEN 1
  WHEN 'young' THEN 3
  WHEN 'mature' THEN 6
  ELSE 10
END;
