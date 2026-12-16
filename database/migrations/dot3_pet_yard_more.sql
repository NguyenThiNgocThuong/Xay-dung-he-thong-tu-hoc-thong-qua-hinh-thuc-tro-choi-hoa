-- =============================================================
-- Đợt 3: phong cảnh sân thú cưng gọn lại 5 cái (Anh đào miễn phí; Mùa thu, Sân tuyết, Hoa tím, Cầu vồng mua bằng xu).
--  - Thêm "Sân cầu vồng" (yard_rainbow), cập nhật mô tả các phong cảnh theo chi tiết mới.
--  - Bản trước của file này có thêm Rừng thông (yard_pine), Vườn cam (yard_orchard): ngừng bán, hoàn xu cho ai đã mua,
--    người đang dùng thì về Anh đào.
-- Chạy sau dot3_pet_yard.sql. Chạy lại được.
-- =============================================================
USE study_garden;

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT 'Sân cầu vồng', 'Cầu vồng trên trời, cây hoa bảy sắc, cánh hoa ngũ sắc bay', c.id, 300, 0, 'yard_rainbow'
FROM item_categories c
WHERE c.code = 'pet_theme' AND NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = 'yard_rainbow');

UPDATE items SET price = 300, description = 'Cầu vồng trên trời, cây hoa bảy sắc, cánh hoa ngũ sắc bay' WHERE model_key = 'yard_rainbow';
UPDATE items SET description = 'Cây phong đỏ cam, lá rơi, bí ngô và đống lá khô' WHERE model_key = 'yard_autumn';
UPDATE items SET description = 'Tuyết rơi khắp sân, cây sương giá, người tuyết' WHERE model_key = 'yard_winter';
UPDATE items SET description = 'Tử đinh hương, luống oải hương, bướm tím bay' WHERE model_key = 'yard_lilac';

-- Ngừng bán Rừng thông, Vườn cam (nếu có): hoàn xu, gỡ khỏi kho, ai đang dùng thì về Anh đào
UPDATE users u
  JOIN inventories inv ON inv.user_id = u.id
  JOIN items i ON i.id = inv.item_id AND i.model_key IN ('yard_pine', 'yard_orchard')
SET u.coins = u.coins + i.price * inv.quantity;
DELETE inv FROM inventories inv JOIN items i ON i.id = inv.item_id WHERE i.model_key IN ('yard_pine', 'yard_orchard');
UPDATE users SET pet_theme = 'sakura' WHERE pet_theme IN ('pine', 'orchard');
UPDATE items SET is_active = 0 WHERE model_key IN ('yard_pine', 'yard_orchard');
