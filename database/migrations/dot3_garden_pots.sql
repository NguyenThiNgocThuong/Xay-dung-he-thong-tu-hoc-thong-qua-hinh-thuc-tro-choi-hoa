-- =============================================================
-- Đợt 3: chậu cây đặc biệt (mua ở cửa hàng, mỗi chậu một cây, nâng cấp theo loại), KHÔNG xóa dữ liệu.
--  - item_categories thêm loại 'pot' và 7 vật phẩm chậu (lợi thế ở pot.types trong gamification.config.js)
--  - plants.pot_item_id: chậu của cây (NULL = chậu đất nung mặc định)
--  - inventories.level: cấp nâng cấp của loại chậu
-- Chạy sau dot3_garden_water.sql. phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

INSERT INTO item_categories (code, name, description) VALUES
('pot', 'Chậu cây', 'Chậu trồng cây có lợi thế riêng, nâng cấp được');

INSERT INTO items (name, description, category_id, price, effect_value, model_key) VALUES
('Chậu Rêu Ngọc',   'Hũ men ngọc phủ rêu: cây khát và héo muộn hơn',          (SELECT id FROM item_categories WHERE code = 'pot'), 60,  0, 'pot_moss'),
('Chậu Pha Lê Băng','Chậu băng trong suốt: thu hoạch được thêm nước tưới',     (SELECT id FROM item_categories WHERE code = 'pot'), 70,  0, 'pot_crystal'),
('Chậu Trăng Bạc',  'Bát ánh trăng: có cơ hội tưới không tốn nước',            (SELECT id FROM item_categories WHERE code = 'pot'), 80,  0, 'pot_moon'),
('Chậu San Hô',     'Vỏ sò san hô: thu hoạch xong cây ra hoa lại nhanh hơn',   (SELECT id FROM item_categories WHERE code = 'pot'), 90,  0, 'pot_coral'),
('Chậu Mặt Trời',   'Vành lửa rực rỡ: có cơ hội một lần tưới tính gấp đôi',    (SELECT id FROM item_categories WHERE code = 'pot'), 120, 0, 'pot_sun'),
('Chậu Hoàng Kim',  'Bình vàng múi xoắn: thu hoạch được thêm xu',              (SELECT id FROM item_categories WHERE code = 'pot'), 150, 0, 'pot_gold'),
('Chậu Hồng Ngọc',  'Hũ hồng ngọc trái tim vàng: có cơ hội nhận lại hạt giống', (SELECT id FROM item_categories WHERE code = 'pot'), 200, 0, 'pot_ruby');

ALTER TABLE plants
  ADD COLUMN pot_item_id INT UNSIGNED NULL AFTER harvests,
  ADD CONSTRAINT fk_plants_pot FOREIGN KEY (pot_item_id) REFERENCES items(id);

ALTER TABLE inventories
  ADD COLUMN level TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER quantity;
