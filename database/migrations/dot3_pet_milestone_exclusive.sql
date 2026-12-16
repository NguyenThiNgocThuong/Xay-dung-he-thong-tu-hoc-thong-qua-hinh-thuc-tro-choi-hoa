-- =============================================================
-- Đợt 3: mọi quà mốc thú cưng là vật phẩm độc quyền (không bán ở cửa hàng, is_active = 0). Thêm 7 món thay cho các mốc
-- trước là xu hoặc hạt giống đang bán. Chạy lại được: món đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active)
SELECT v.name, v.description, c.id, 0, v.effect_value, v.model_key, 0
FROM (
  SELECT 'Bánh quy dấu chân' AS name, 'Quà đạt cấp 3: bánh quy bơ hình dấu chân phủ đường hồng, +40 độ no' AS description, 'food' AS cat, 40 AS effect_value, 'food_paw_cookie' AS model_key
  UNION ALL SELECT 'Hạt hồng vàng', 'Quà đạt cấp 5: bụi hồng cánh vàng ánh kim, chỉ có qua quà thú cưng', 'seed', 0, 'seed_rose_gold'
  UNION ALL SELECT 'Bánh macaron cầu vồng', 'Quà đạt cấp 10: tháp macaron bảy sắc, +70 độ no', 'food', 70, 'food_macaron'
  UNION ALL SELECT 'Hạt cây cầu vồng', 'Quà đạt cấp 15: cây ra hoa đủ bảy sắc cầu vồng, chỉ có qua quà thú cưng', 'seed', 0, 'seed_rainbow'
  UNION ALL SELECT 'Kính ngôi sao', 'Quà đạt cấp 30: gọng sao vàng hồng, tròng hồng trong', 'accessory', 0, 'acc_star_glasses'
  UNION ALL SELECT 'Hạt tulip ánh trăng', 'Quà đạt cấp 35: khóm tulip tím nhạt, xanh băng, trắng ngà', 'seed', 0, 'seed_moon_tulip'
  UNION ALL SELECT 'Vòng hoa cầu vồng', 'Quà đạt cấp 50: vòng hoa mười bông đủ sắc đội trên đầu', 'accessory', 0, 'acc_flower_crown'
) v
JOIN item_categories c ON c.code = v.cat
WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.model_key = v.model_key);

-- Hạt độc quyền không bán nhưng cần giá trị để tính xu khi thu hoạch (giá x 1.5): hồng vàng 60, tulip ánh trăng 70, cầu vồng 80
UPDATE items SET price = CASE model_key WHEN 'seed_rose_gold' THEN 60 WHEN 'seed_moon_tulip' THEN 70 WHEN 'seed_rainbow' THEN 80 END
WHERE model_key IN ('seed_rose_gold', 'seed_moon_tulip', 'seed_rainbow') AND price = 0;
