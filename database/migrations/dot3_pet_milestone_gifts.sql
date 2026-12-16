-- =============================================================
-- Đợt 3: thêm quà mốc thú cưng độc quyền (không bán ở cửa hàng, is_active = 0): bánh kem sinh nhật (cấp 12),
-- đôi cánh thiên thần (cấp 25), vầng hào quang (cấp 40). Chạy lại được: món đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active)
SELECT v.name, v.description, c.id, 0, v.effect_value, v.model_key, 0
FROM (
  SELECT 'Bánh kem sinh nhật' AS name, 'Quà đạt cấp 12 của thú cưng: bánh kem dâu hai tầng, no căng +100' AS description, 'food' AS cat, 100 AS effect_value, 'food_cake' AS model_key
  UNION ALL SELECT 'Đôi cánh thiên thần', 'Quà đạt cấp 25 của thú cưng: đôi cánh lông vũ trắng hồng đeo sau lưng', 'accessory', 0, 'acc_wings'
  UNION ALL SELECT 'Vầng hào quang', 'Quà đạt cấp 40 của thú cưng: vòng vàng lấp lánh lơ lửng trên đầu', 'accessory', 0, 'acc_halo'
) v
JOIN item_categories c ON c.code = v.cat
WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.model_key = v.model_key);
