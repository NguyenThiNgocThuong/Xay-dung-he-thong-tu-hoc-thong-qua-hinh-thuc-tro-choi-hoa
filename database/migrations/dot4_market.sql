-- =============================================================
-- Đợt 4: Chợ nông sản, KHÔNG xóa dữ liệu.
-- Thu hoạch cây không còn cộng xu ngay mà được nông sản (loại vật phẩm 'produce'); nông sản bán ở Chợ lấy xu theo
-- items.price (ban đầu bằng xu thu hoạch cũ, admin chỉnh ở trang Quản trị > Vật phẩm). Mỗi lần bán ghi produce_sales,
-- xu ghi rewards với source_type 'market'. Xem nhóm market trong gamification.config.js.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chạy lại cũng không sao)
-- =============================================================
USE study_garden;

INSERT INTO item_categories (code, name, description)
SELECT 'produce', 'Nông sản', 'Thu hoạch từ khu vườn, bán ở Chợ hoặc giao đơn hàng'
WHERE NOT EXISTS (SELECT 1 FROM item_categories WHERE code = 'produce');

-- Nông sản thu hoạch (loại produce, không bán ở cửa hàng): mỗi loại hạt một món, model_key = 'crop_' + tên hạt bỏ 'seed_',
-- giá bán lẻ ở Chợ = giá hạt x 1.5 (tối thiểu 10 xu, khớp plant.harvest trong gamification.config.js)
INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active)
SELECT c.name, c.description, (SELECT id FROM item_categories WHERE code = 'produce'),
       GREATEST(10, ROUND(s.price * 1.5)), 0, CONCAT('crop_', SUBSTRING(s.model_key, 6)), 0
FROM items s
JOIN (
  SELECT 'seed_sunflower' AS seed, 'Hoa hướng dương' AS name, 'Bông hướng dương vàng rực vừa cắt từ vườn' AS description
  UNION ALL SELECT 'seed_tulip', 'Bó tulip', 'Bó tulip nhiều màu buộc ruy băng'
  UNION ALL SELECT 'seed_cactus', 'Hoa xương rồng', 'Bông hoa hồng tím nở trên đỉnh xương rồng'
  UNION ALL SELECT 'seed_rose', 'Bó hoa hồng', 'Bó hồng phấn thơm ngát'
  UNION ALL SELECT 'seed_maple', 'Lá phong đỏ', 'Chùm lá phong đỏ cam để ép khô, trang trí'
  UNION ALL SELECT 'seed_lotus', 'Đài sen', 'Bông sen hồng và đài sen non'
  UNION ALL SELECT 'seed_sakura', 'Cành anh đào', 'Cành hoa anh đào hồng phấn'
  UNION ALL SELECT 'seed_frost', 'Quả thông sương', 'Quả thông phủ sương trắng lấp lánh'
  UNION ALL SELECT 'seed_lilac', 'Chùm tử đinh hương', 'Chùm hoa tím thơm dịu'
  UNION ALL SELECT 'seed_lavender', 'Bó oải hương', 'Bó oải hương tím khô thơm nồng'
  UNION ALL SELECT 'seed_rose_gold', 'Hồng vàng ánh kim', 'Bông hồng cánh vàng hiếm có'
  UNION ALL SELECT 'seed_rainbow', 'Hoa cầu vồng', 'Chùm hoa đủ bảy sắc cầu vồng'
  UNION ALL SELECT 'seed_moon_tulip', 'Tulip ánh trăng', 'Bó tulip tím nhạt, xanh băng, trắng ngà'
) c ON c.seed = s.model_key
WHERE NOT EXISTS (SELECT 1 FROM items x WHERE x.model_key = CONCAT('crop_', SUBSTRING(s.model_key, 6)));

ALTER TABLE rewards
  MODIFY source_type ENUM('session', 'task', 'goal', 'streak', 'level_up', 'pet_milestone', 'harvest', 'ad', 'event', 'market') NOT NULL;

-- Bản đầu có đơn hàng của dân làng (bảng market_orders), đã bỏ cho gọn: chỉ còn bán nông sản theo giá cố định
DROP TABLE IF EXISTS market_orders;

CREATE TABLE IF NOT EXISTS produce_sales (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  item_id     INT UNSIGNED NOT NULL,                 -- nông sản đã bán (loại produce)
  quantity    SMALLINT UNSIGNED NOT NULL,
  unit_price  INT UNSIGNED NOT NULL,                 -- giá mỗi món lúc bán
  total_coins INT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_produce_sales_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_produce_sales_item FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_produce_sales_user_created (user_id, created_at)
) ENGINE=InnoDB;
