-- =============================================================
-- Đợt 3: trang trí sân thú cưng bằng xu.
--  - Loại `decor` (đổi tên thành "Trang trí sân"): ngoài chậu hoa nhận khi thu hoạch (không bán), thêm đồ mua ở cửa hàng
--    model_key decor_garden_* (đèn lồng, ghế gỗ, bù nhìn, nhà nấm mini, cối xay gió mini; client dùng mô hình công trình vườn).
--  - Loại `pet_theme` (Phong cảnh sân): mua một lần dùng mãi; sân anh đào miễn phí (mặc định).
--  - Cột users.pet_theme: phong cảnh sân đang dùng.
-- Chạy lại được: đã có thì bỏ qua.
-- =============================================================
USE study_garden;

UPDATE item_categories SET name = 'Trang trí sân', description = 'Đặt trang trí sân thú cưng: chậu hoa từ thu hoạch hoặc đồ mua bằng xu'
WHERE code = 'decor';

INSERT INTO item_categories (code, name, description)
SELECT 'pet_theme', 'Phong cảnh sân', 'Đổi phong cảnh sân thú cưng, mua một lần dùng mãi'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'pet_theme');

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Đèn lồng sân' AS name, 'Cột đèn lồng tỏa ánh vàng ấm cho sân thú cưng' AS description, 40 AS price, 'decor_garden_lamp' AS model_key
  UNION ALL SELECT 'Ghế gỗ sân', 'Ghế băng gỗ để bé ngồi ngắm sân', 50, 'decor_garden_bench'
  UNION ALL SELECT 'Bù nhìn rơm', 'Bù nhìn đội nón rơm đứng canh sân', 70, 'decor_garden_scarecrow'
  UNION ALL SELECT 'Nhà nấm mini', 'Ngôi nhà nấm đỏ chấm trắng nho nhỏ', 180, 'decor_garden_mushroom_house'
  UNION ALL SELECT 'Cối xay gió mini', 'Cối xay gió nhỏ cánh quạt quay theo gió', 220, 'decor_garden_windmill'
) v
JOIN item_categories c ON c.code = 'decor'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = v.model_key);

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Sân mùa thu' AS name, 'Cây phong lá đỏ cam, lá vàng rơi, trời hoàng hôn' AS description, 150 AS price, 'yard_autumn' AS model_key
  UNION ALL SELECT 'Sân tuyết', 'Sân phủ tuyết trắng, cây sương giá, bông tuyết rơi', 150, 'yard_winter'
  UNION ALL SELECT 'Sân hoa tím', 'Cây tử đinh hương tím, cánh hoa tím bay, trời lavender', 200, 'yard_lilac'
) v
JOIN item_categories c ON c.code = 'pet_theme'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = v.model_key);

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = 'study_garden' AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pet_theme');
SET @sql := IF(@has = 0, "ALTER TABLE users ADD COLUMN pet_theme VARCHAR(30) NOT NULL DEFAULT 'sakura'", 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
