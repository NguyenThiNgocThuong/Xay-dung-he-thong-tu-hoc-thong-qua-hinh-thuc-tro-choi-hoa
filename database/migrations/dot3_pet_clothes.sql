-- =============================================================
-- Đợt 3: quần áo/đồ mặc từ cổ cho thú cưng (mô hình ở client/src/three/accessories3d.js): Áo poncho len, Vòng cổ chuông,
-- Balo nhỏ. Bản trước của file này thêm "Áo choàng siêu nhân" (acc_cape) và "Cổ áo thủy thủ" (acc_sailor) đã bỏ: nếu CSDL
-- còn hai món đó thì đổi thẳng thành món mới (giữ id nên ai đã mua vẫn có món tương ứng). Chạy lại cũng không sao.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go
-- =============================================================
USE study_garden;

UPDATE items SET name = 'Vòng cổ chuông', description = 'Dây da hồng đính đinh vàng, chuông vàng leng keng và trái tim nhỏ', price = 60, model_key = 'acc_bell'
WHERE model_key = 'acc_cape';
UPDATE items SET name = 'Balo nhỏ', description = 'Balo vàng chanh nắp cam, túi trước hình bông hoa, đeo sau lưng', price = 85, model_key = 'acc_backpack'
WHERE model_key = 'acc_sailor';

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT v.name, v.description, c.id, v.price, 0, v.model_key
FROM (
  SELECT 'Áo poncho len' AS name, 'Poncho len sọc ấm áp, gấu tua rua, quả bông trước ngực' AS description, 75 AS price, 'acc_poncho' AS model_key
  UNION ALL SELECT 'Vòng cổ chuông', 'Dây da hồng đính đinh vàng, chuông vàng leng keng và trái tim nhỏ', 60, 'acc_bell'
  UNION ALL SELECT 'Balo nhỏ', 'Balo vàng chanh nắp cam, túi trước hình bông hoa, đeo sau lưng', 85, 'acc_backpack'
) v
JOIN item_categories c ON c.code = 'accessory'
WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.model_key = v.model_key);
