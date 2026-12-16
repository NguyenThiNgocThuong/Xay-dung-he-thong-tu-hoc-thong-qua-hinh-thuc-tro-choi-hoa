-- =============================================================
-- Đợt 3: trang trí khu vườn bằng xu.
--  - Loại vật phẩm `garden_decor` (Công trình vườn): nhà, cối xay gió, ... mua ở cửa hàng, đặt lên ô đất đã mở khóa
--    (bảng garden_decors, mỗi công trình chiếm footprint ô khai báo ở gardenDecor.footprint trong config server).
--  - Loại vật phẩm `garden_theme` (Phong cảnh vườn): mua một lần dùng mãi; Xuân miễn phí (mặc định).
--  - Cột users.garden_theme: phong cảnh đang dùng.
-- Chạy lại được: đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO item_categories (code, name, description)
SELECT 'garden_decor', 'Công trình vườn', 'Nhà và đồ trang trí đặt lên ô đất trong khu vườn'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'garden_decor');
INSERT INTO item_categories (code, name, description)
SELECT 'garden_theme', 'Phong cảnh vườn', 'Đổi phong cảnh khu vườn, mua một lần dùng mãi'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'garden_theme');

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Nhà gỗ nhỏ' AS name, 'Căn nhà gỗ mái đỏ có ống khói, cửa sổ hoa (chiếm 2 x 2 ô)' AS description, 300 AS price, 'garden_cottage' AS model_key
  UNION ALL SELECT 'Cối xay gió', 'Cối xay gió cánh quạt quay theo gió (chiếm 2 x 2 ô)', 400, 'garden_windmill'
  UNION ALL SELECT 'Nhà nấm', 'Ngôi nhà trong cây nấm đỏ chấm trắng (chiếm 2 x 2 ô)', 350, 'garden_mushroom_house'
  UNION ALL SELECT 'Bù nhìn', 'Bù nhìn rơm đội nón giữ vườn (1 ô)', 80, 'garden_scarecrow'
  UNION ALL SELECT 'Ghế gỗ', 'Ghế băng gỗ ngồi ngắm vườn (1 ô)', 60, 'garden_bench'
  UNION ALL SELECT 'Đèn lồng', 'Cột đèn lồng tỏa ánh vàng ấm (1 ô)', 50, 'garden_lamp'
) v
JOIN item_categories c ON c.code = 'garden_decor'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = v.model_key);

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Phong cảnh mùa thu' AS name, 'Khu vườn lá vàng cam, bầu trời hoàng hôn' AS description, 200 AS price, 'theme_autumn' AS model_key
  UNION ALL SELECT 'Phong cảnh mùa đông', 'Khu vườn phủ tuyết trắng, tinh thể băng', 200, 'theme_winter'
  UNION ALL SELECT 'Phong cảnh anh đào', 'Thảm cỏ hồng phấn, bụi hoa anh đào, trời hồng', 300, 'theme_sakura'
) v
JOIN item_categories c ON c.code = 'garden_theme'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = v.model_key);

CREATE TABLE IF NOT EXISTS garden_decors (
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

-- Phong cảnh đang dùng (khóa trong gardenDecor.themes của config); thêm cột nếu chưa có
SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = 'study_garden' AND TABLE_NAME = 'users' AND COLUMN_NAME = 'garden_theme');
SET @sql := IF(@has = 0, "ALTER TABLE users ADD COLUMN garden_theme VARCHAR(30) NOT NULL DEFAULT 'spring'", 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
