-- =============================================================
-- Đợt 3: đổi mẫu nhà, giếng, đài nước trên sân thú cưng bằng xu.
--  - Loại vật phẩm `pet_landmark` (Công trình sân): mỗi mẫu mua một lần; mẫu gốc (chuồng gỗ, giếng mái hồng,
--    đài phun nước ba tầng) miễn phí, không có vật phẩm.
--  - Bảng pet_landmarks: mẫu đang dùng ở từng chỗ (house / well / fountain), chưa có dòng = mẫu gốc.
-- Chạy lại được: đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO item_categories (code, name, description)
SELECT 'pet_landmark', 'Công trình sân', 'Đổi mẫu nhà, giếng, đài nước trên sân thú cưng, mua một lần dùng mãi'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'pet_landmark');

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Nhà nấm' AS name, 'Ngôi nhà nấm đỏ chấm trắng, cửa tròn, ống khói nhỏ' AS description, 250 AS price, 'lm_house_mushroom' AS model_key
  UNION ALL SELECT 'Nhà tuyết igloo', 'Nhà băng tròn xếp gạch tuyết, cửa hầm, chăn len bên trong', 250, 'lm_house_igloo'
  UNION ALL SELECT 'Lều cắm trại', 'Lều vải sọc pastel, dây cờ đuôi nheo, đèn lồng trước cửa', 300, 'lm_house_teepee'
  UNION ALL SELECT 'Giếng đá', 'Giếng xây đá, mái gỗ, gàu và tay quay', 120, 'lm_well_stone'
  UNION ALL SELECT 'Giếng hoa', 'Giếng cũ hóa bồn hoa rực rỡ, vòm hoa leo', 150, 'lm_well_flower'
  UNION ALL SELECT 'Ao cá koi', 'Ao tròn viền đá, lá súng, cá koi bơi lượn', 300, 'lm_fountain_koi'
  UNION ALL SELECT 'Bồn tắm chim', 'Bồn đá cho chim tắm giữa vòng hoa, chim nhỏ nhảy nhót', 200, 'lm_fountain_birdbath'
) v
JOIN item_categories c ON c.code = 'pet_landmark'
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = v.model_key);

CREATE TABLE IF NOT EXISTS pet_landmarks (
  user_id    INT UNSIGNED NOT NULL,
  slot       VARCHAR(20) NOT NULL,
  variant    VARCHAR(30) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, slot),
  CONSTRAINT fk_plandmark_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
