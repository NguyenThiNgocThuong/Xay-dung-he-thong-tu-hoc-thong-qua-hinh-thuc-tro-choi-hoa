-- =============================================================
-- Đợt 3: trang trí sân thú cưng bằng chậu hoa thu hoạch từ khu vườn.
--  - Loại vật phẩm mới `decor` (Chậu hoa trang trí); mỗi loại hạt có một chậu hoa tương ứng,
--    model_key = 'decor_' + model_key của hạt, không bán (is_active = 0), chỉ nhận khi thu hoạch cây.
--  - Bảng pet_decors: chậu đang đặt ở chỗ nào trên sân (mỗi chỗ một chậu). Đặt chậu thì trừ khỏi kho đồ,
--    cất chậu thì trả lại kho.
-- Chạy lại được: đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO item_categories (code, name, description)
SELECT 'decor', 'Chậu hoa trang trí', 'Nhận khi thu hoạch cây, đặt trang trí sân thú cưng'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'decor');

INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active)
SELECT REPLACE(s.name, 'Hạt ', 'Chậu '), CONCAT('Chậu hoa trang trí sân thú cưng, nhận khi thu hoạch ', LOWER(s.name)),
       d.id, 0, 0, CONCAT('decor_', s.model_key), 0
FROM items s
JOIN item_categories sc ON sc.id = s.category_id AND sc.code = 'seed'
JOIN item_categories d ON d.code = 'decor'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = CONCAT('decor_', s.model_key));

CREATE TABLE IF NOT EXISTS pet_decors (
  user_id   INT UNSIGNED NOT NULL,
  spot      TINYINT UNSIGNED NOT NULL,
  item_id   INT UNSIGNED NOT NULL,
  placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, spot),
  CONSTRAINT fk_petdecors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_petdecors_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;
