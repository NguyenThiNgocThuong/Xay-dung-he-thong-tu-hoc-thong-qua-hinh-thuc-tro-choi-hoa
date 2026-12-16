-- =============================================================
-- Đợt 3: bỏ hệ thống chậu cây (khu vườn chuyển sang luống đất kiểu nông trại), KHÔNG mất cây trồng.
-- Chạy sau dot3_garden_pots.sql (CSDL chưa từng chạy file đó thì KHÔNG cần chạy file này).
--  1. Hoàn lại toàn bộ xu đã chi cho chậu (mua ở cửa hàng, quay nâng cấp ngẫu nhiên, nâng cấp cấp chậu) vào users.coins
--  2. Gỡ chậu khỏi cây, xóa chậu trong kho đồ, bỏ cột plants.pot_item_id và inventories.level
--  3. Ngừng bán các vật phẩm chậu (is_active = 0); giữ lại vật phẩm và lịch sử purchases để không mất lịch sử giao dịch
-- phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

UPDATE users u
JOIN (
  SELECT p.user_id, SUM(p.total_price) AS spent
  FROM purchases p
  JOIN items i ON i.id = p.item_id
  JOIN item_categories c ON c.id = i.category_id AND c.code = 'pot'
  GROUP BY p.user_id
) s ON s.user_id = u.id
SET u.coins = u.coins + s.spent;

-- Hoàn cả xu đã nâng cấp chậu (không ghi purchases): tính lại theo cấp đạt được và bảng giá nâng cấp cũ
UPDATE users u
JOIN (
  SELECT inv.user_id,
         SUM(CASE i.model_key
               WHEN 'pot_moss'    THEN (inv.level >= 2) * 80  + (inv.level >= 3) * 150
               WHEN 'pot_crystal' THEN (inv.level >= 2) * 90  + (inv.level >= 3) * 160
               WHEN 'pot_moon'    THEN (inv.level >= 2) * 100 + (inv.level >= 3) * 180
               WHEN 'pot_coral'   THEN (inv.level >= 2) * 110 + (inv.level >= 3) * 200
               WHEN 'pot_sun'     THEN (inv.level >= 2) * 150 + (inv.level >= 3) * 250
               WHEN 'pot_gold'    THEN (inv.level >= 2) * 180 + (inv.level >= 3) * 300
               WHEN 'pot_ruby'    THEN (inv.level >= 2) * 220 + (inv.level >= 3) * 350
               ELSE 0
             END) AS spent
  FROM inventories inv
  JOIN items i ON i.id = inv.item_id
  JOIN item_categories c ON c.id = i.category_id AND c.code = 'pot'
  GROUP BY inv.user_id
) s ON s.user_id = u.id
SET u.coins = u.coins + s.spent;

ALTER TABLE plants
  DROP FOREIGN KEY fk_plants_pot,
  DROP COLUMN pot_item_id;

DELETE inv FROM inventories inv
JOIN items i ON i.id = inv.item_id
JOIN item_categories c ON c.id = i.category_id AND c.code = 'pot';

ALTER TABLE inventories DROP COLUMN level;

UPDATE items i
JOIN item_categories c ON c.id = i.category_id AND c.code = 'pot'
SET i.is_active = 0;
