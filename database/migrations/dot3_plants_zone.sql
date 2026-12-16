-- =============================================================
-- Đợt 3: thêm khu vực (zone) cho cây trồng, KHÔNG xóa dữ liệu.
-- Dùng cho CSDL đã tạo từ schema.sql cũ (trước Đợt 3). CSDL tạo mới từ schema.sql hiện tại đã có cột này.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

-- Bỏ index cũ và thêm index mới trong cùng một câu ALTER để khóa ngoại fk_plants_user không bị thiếu index
ALTER TABLE plants
  ADD COLUMN zone VARCHAR(20) NOT NULL DEFAULT 'main' AFTER seed_item_id,
  DROP INDEX uq_plant_slot,
  ADD UNIQUE KEY uq_plant_slot (user_id, zone, slot_x, slot_y);
