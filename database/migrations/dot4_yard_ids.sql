-- Đợt 4 (26/12): mã riêng cho vị trí trang trí sân và công trình sân, thay khóa chính ghép (người dùng + chỗ đặt)
-- để khớp CDM và đồng bộ với pets, plants, garden_decors. Mỗi chỗ vẫn chỉ một món nhờ UNIQUE.
-- Chạy sau dot3_pet_landmarks.sql, một lần, không mất dữ liệu.
ALTER TABLE pet_decors
  DROP PRIMARY KEY,
  ADD COLUMN id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST,
  ADD UNIQUE KEY uq_petdecor_spot (user_id, spot);

ALTER TABLE pet_landmarks
  DROP PRIMARY KEY,
  ADD COLUMN id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST,
  ADD UNIQUE KEY uq_plandmark_slot (user_id, slot);
