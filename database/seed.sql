-- =============================================================
-- Dữ liệu danh mục ban đầu: vai trò, cấp độ, loại vật phẩm, vật phẩm cửa hàng
-- Chạy SAU schema.sql. Tài khoản demo tạo bằng: cd server && npm run seed:demo
-- =============================================================

USE study_garden;

INSERT INTO roles (name, description) VALUES
('learner', 'Người học'),
('admin',   'Quản trị viên: quản lý vật phẩm và loại vật phẩm');

-- Tổng XP để đạt cấp n = 50 * n * (n - 1), khớp gamification.config.js (level.base).
-- Xu thưởng khi lên cấp (5 * n) là giá trị đề xuất, chỉnh sau buổi kiểm thử.
INSERT INTO levels (name, min_xp, bonus_coins) VALUES
('Cấp 1',      0,  0),
('Cấp 2',    100, 10),
('Cấp 3',    300, 15),
('Cấp 4',    600, 20),
('Cấp 5',   1000, 25),
('Cấp 6',   1500, 30),
('Cấp 7',   2100, 35),
('Cấp 8',   2800, 40),
('Cấp 9',   3600, 45),
('Cấp 10',  4500, 50),
('Cấp 11',  5500, 55),
('Cấp 12',  6600, 60),
('Cấp 13',  7800, 65),
('Cấp 14',  9100, 70),
('Cấp 15', 10500, 75),
('Cấp 16', 12000, 80),
('Cấp 17', 13600, 85),
('Cấp 18', 15300, 90),
('Cấp 19', 17100, 95),
('Cấp 20', 19000, 100),
('Cấp 21', 21000, 105),
('Cấp 22', 23100, 110),
('Cấp 23', 25300, 115),
('Cấp 24', 27600, 120),
('Cấp 25', 30000, 125),
('Cấp 26', 32500, 130),
('Cấp 27', 35100, 135),
('Cấp 28', 37800, 140),
('Cấp 29', 40600, 145),
('Cấp 30', 43500, 150);

INSERT INTO item_categories (code, name, description) VALUES
('food',      'Thức ăn',   'Tăng độ no cho thú cưng'),
('accessory', 'Phụ kiện',  'Trang bị cho thú cưng'),
('seed',      'Hạt giống', 'Gieo trong khu vườn');

INSERT INTO items (name, description, category_id, price, effect_value, model_key) VALUES
-- Thức ăn: effect_value = số điểm độ no được cộng
('Bánh quy hạt',    'Món ăn vặt, +30 độ no',              (SELECT id FROM item_categories WHERE code = 'food'),      15, 30, 'food_cookie'),
('Táo đỏ',          'Trái cây tươi, +20 độ no',           (SELECT id FROM item_categories WHERE code = 'food'),      10, 20, 'food_apple'),
('Bữa tiệc lớn',    'No căng bụng, +60 độ no',            (SELECT id FROM item_categories WHERE code = 'food'),      35, 60, 'food_feast'),
-- Phụ kiện cho thú cưng
('Mũ len',          'Mũ len ấm áp cho thú cưng',          (SELECT id FROM item_categories WHERE code = 'accessory'), 60,  0, 'acc_beanie'),
('Nơ đỏ',           'Chiếc nơ xinh xắn',                  (SELECT id FROM item_categories WHERE code = 'accessory'), 40,  0, 'acc_bow'),
('Kính tròn',       'Trông thật thông thái',              (SELECT id FROM item_categories WHERE code = 'accessory'), 80,  0, 'acc_glasses'),
-- Hạt giống để trồng trong vườn
('Hạt hướng dương', 'Cây cao, ra hoa vàng',               (SELECT id FROM item_categories WHERE code = 'seed'),      20,  0, 'seed_sunflower'),
('Hạt tulip',       'Hoa tulip nhiều màu',                (SELECT id FROM item_categories WHERE code = 'seed'),      25,  0, 'seed_tulip'),
('Hạt xương rồng',  'Dễ sống, chịu được khô hạn',         (SELECT id FROM item_categories WHERE code = 'seed'),      30,  0, 'seed_cactus'),
('Hạt thông xanh',  'Cây thông xanh ngọc cho đảo Xuân',   (SELECT id FROM item_categories WHERE code = 'seed'),      35,  0, 'seed_pine'),
('Hạt phong đỏ',    'Cây lá đỏ cam cho đảo Thu',          (SELECT id FROM item_categories WHERE code = 'seed'),      35,  0, 'seed_maple'),
('Hạt cam',         'Cây cam sai quả cho đảo Thu',        (SELECT id FROM item_categories WHERE code = 'seed'),      40,  0, 'seed_orange'),
('Hạt anh đào',     'Cây hoa hồng phấn cho đảo Đông',     (SELECT id FROM item_categories WHERE code = 'seed'),      45,  0, 'seed_sakura'),
('Hạt cây sương',   'Cây xanh băng giá cho đảo Đông',     (SELECT id FROM item_categories WHERE code = 'seed'),      45,  0, 'seed_frost'),
('Hạt tử đinh hương','Cây hoa tím cho đảo Đông',          (SELECT id FROM item_categories WHERE code = 'seed'),      50,  0, 'seed_lilac');

-- Phụ kiện quà mốc thú cưng: không bán trong cửa hàng (is_active = 0, tức DangBan = false)
INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active) VALUES
('Nơ hồng',       'Quà đạt cấp 8 của thú cưng',  (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_ribbon_pink', 0),
('Vương miện vàng','Quà đạt cấp 20 của thú cưng', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_crown_gold', 0);
