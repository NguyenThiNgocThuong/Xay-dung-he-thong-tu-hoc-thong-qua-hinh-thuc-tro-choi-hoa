-- =============================================================
-- Đợt 3: thức ăn riêng từng loài thú cưng (bán ở cửa hàng): cà rốt (Thỏ), xương gặm (Cún), hạt hướng dương (Hamster),
-- cá nướng (Mèo). Món riêng chỉ đúng loài ăn được (pet.speciesFood trong gamification.config.js).
-- Chạy lại được: món đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, v.effect_value, v.model_key
FROM (
  SELECT 'Cà rốt tươi' AS name, 'Món khoái khẩu của Thỏ: cà rốt giòn ngọt còn lá, +35 độ no (chỉ Thỏ ăn)' AS description, 15 AS price, 35 AS effect_value, 'food_carrot' AS model_key
  UNION ALL SELECT 'Xương gặm', 'Món khoái khẩu của Cún: xương sữa thơm giòn, +40 độ no (chỉ Cún ăn)', 20, 40, 'food_bone'
  UNION ALL SELECT 'Hạt hướng dương', 'Món khoái khẩu của Hamster: túi hạt rang bùi, +30 độ no (chỉ Hamster ăn)', 12, 30, 'food_seeds'
  UNION ALL SELECT 'Cá nướng', 'Món khoái khẩu của Mèo: cá nướng thơm lừng, +45 độ no (chỉ Mèo ăn)', 22, 45, 'food_fish'
) v
JOIN item_categories c ON c.code = 'food'
WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.model_key = v.model_key);
