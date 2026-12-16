-- =============================================================
-- Đợt 3: bộ sưu tập thú cưng, mỗi bé (loài) một dòng pets riêng có tên, cấp trưởng thành riêng. KHÔNG xóa dữ liệu.
-- Chạy SAU dot3_pets_species.sql. CSDL tạo mới từ schema.sql hiện tại đã có sẵn thay đổi này.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

-- Con thú cưng đang có của mỗi người trở thành con đang mang theo; bỏ UNIQUE(user_id), thay bằng UNIQUE(user_id, species)
ALTER TABLE pets
  ADD COLUMN is_carried TINYINT(1) NOT NULL DEFAULT 0 AFTER species,
  DROP INDEX user_id,
  ADD UNIQUE KEY uq_pet_species (user_id, species);
UPDATE pets SET is_carried = 1;

-- Quà mốc thú cưng giờ tính riêng từng con: rewards.source_id = pets.id * 1000 + cấp (trước đây chỉ là cấp)
UPDATE rewards r
  JOIN pets p ON p.user_id = r.user_id
   SET r.source_id = p.id * 1000 + r.source_id
 WHERE r.source_type = 'pet_milestone' AND r.source_id < 1000;
