-- =============================================================
-- Dữ liệu danh mục ban đầu: vai trò, cấp độ, loại vật phẩm, vật phẩm cửa hàng
-- Chạy SAU schema.sql. Tài khoản demo tạo bằng: cd server && npm run seed:demo
-- =============================================================

USE study_garden;

INSERT INTO roles (name, description) VALUES
('learner', 'Người học'),
('admin',   'Quản trị viên: tài khoản, vật phẩm, quảng cáo, nạp xu, quà sự kiện, thống kê hệ thống');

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
('seed',      'Hạt giống', 'Gieo trong khu vườn'),
('decor',     'Trang trí sân', 'Đặt trang trí sân thú cưng: chậu hoa từ thu hoạch hoặc đồ mua bằng xu'),
('garden_decor', 'Công trình vườn', 'Nhà và đồ trang trí đặt lên ô đất trong khu vườn'),
('garden_theme', 'Phong cảnh vườn', 'Đổi phong cảnh khu vườn, mua một lần dùng mãi'),
('pet_theme', 'Phong cảnh sân', 'Đổi phong cảnh sân thú cưng, mua một lần dùng mãi'),
('pet_landmark', 'Công trình sân', 'Đổi mẫu nhà, giếng, đài nước trên sân thú cưng, mua một lần dùng mãi'),
('produce', 'Nông sản', 'Thu hoạch từ khu vườn, bán ở Chợ hoặc giao đơn hàng');

INSERT INTO items (name, description, category_id, price, effect_value, model_key) VALUES
-- Thức ăn: effect_value = số điểm độ no được cộng
('Bánh quy hạt',    'Món ăn vặt, +30 độ no',              (SELECT id FROM item_categories WHERE code = 'food'),      15, 30, 'food_cookie'),
('Sữa ấm',          'Bình sữa cho bé còn non, bé lớn cũng uống được, +20 độ no', (SELECT id FROM item_categories WHERE code = 'food'),      10, 20, 'food_milk'),
('Bữa tiệc lớn',    'No căng bụng, +60 độ no',            (SELECT id FROM item_categories WHERE code = 'food'),      35, 60, 'food_feast'),
('Cà rốt tươi', 'Món khoái khẩu của Thỏ: cà rốt giòn ngọt còn lá, +35 độ no (chỉ Thỏ ăn)', (SELECT id FROM item_categories WHERE code = 'food'), 15, 35, 'food_carrot'),
('Xương gặm', 'Món khoái khẩu của Cún: xương sữa thơm giòn, +40 độ no (chỉ Cún ăn)', (SELECT id FROM item_categories WHERE code = 'food'), 20, 40, 'food_bone'),
('Hạt hướng dương', 'Món khoái khẩu của Hamster: túi hạt rang bùi, +30 độ no (chỉ Hamster ăn)', (SELECT id FROM item_categories WHERE code = 'food'), 12, 30, 'food_seeds'),
('Cá nướng', 'Món khoái khẩu của Mèo: cá nướng thơm lừng, +45 độ no (chỉ Mèo ăn)', (SELECT id FROM item_categories WHERE code = 'food'), 22, 45, 'food_fish'),
-- Phụ kiện cho thú cưng
('Mũ len',          'Mũ len ấm áp cho thú cưng',          (SELECT id FROM item_categories WHERE code = 'accessory'), 60,  0, 'acc_beanie'),
('Nơ đỏ',           'Chiếc nơ xinh xắn',                  (SELECT id FROM item_categories WHERE code = 'accessory'), 40,  0, 'acc_bow'),
('Kính tròn',       'Trông thật thông thái',              (SELECT id FROM item_categories WHERE code = 'accessory'), 80,  0, 'acc_glasses'),
('Khăn choàng len', 'Khăn len sọc đỏ kem, tua rua mềm, quàng cổ ấm áp', (SELECT id FROM item_categories WHERE code = 'accessory'), 50,  0, 'acc_scarf'),
('Vòng cổ chuông',      'Dây da hồng đính đinh vàng, chuông vàng leng keng và trái tim nhỏ', (SELECT id FROM item_categories WHERE code = 'accessory'), 60,  0, 'acc_bell'),
('Áo poncho len',       'Poncho len sọc ấm áp, gấu tua rua, quả bông trước ngực',       (SELECT id FROM item_categories WHERE code = 'accessory'), 75,  0, 'acc_poncho'),
('Balo nhỏ',            'Balo vàng chanh nắp cam, túi trước hình bông hoa, đeo sau lưng', (SELECT id FROM item_categories WHERE code = 'accessory'), 85,  0, 'acc_backpack'),
-- Hạt giống để trồng trong vườn
('Hạt hướng dương', 'Cây cao, ra hoa vàng',               (SELECT id FROM item_categories WHERE code = 'seed'),      20,  0, 'seed_sunflower'),
('Hạt tulip',       'Hoa tulip nhiều màu',                (SELECT id FROM item_categories WHERE code = 'seed'),      25,  0, 'seed_tulip'),
('Hạt xương rồng',  'Dễ sống, chịu được khô hạn',         (SELECT id FROM item_categories WHERE code = 'seed'),      30,  0, 'seed_cactus'),
('Hạt hoa hồng',    'Bụi hoa hồng màu hồng cho đảo Xuân', (SELECT id FROM item_categories WHERE code = 'seed'),      35,  0, 'seed_rose'),
('Hạt phong đỏ',    'Cây lá đỏ cam cho đảo Thu',          (SELECT id FROM item_categories WHERE code = 'seed'),      35,  0, 'seed_maple'),
('Hạt sen',         'Hoa sen hồng nở trên vũng nước nhỏ', (SELECT id FROM item_categories WHERE code = 'seed'),      40,  0, 'seed_lotus'),
('Hạt anh đào',     'Cây hoa hồng phấn cho đảo Đông',     (SELECT id FROM item_categories WHERE code = 'seed'),      45,  0, 'seed_sakura'),
('Hạt cây sương',   'Cây xanh băng giá cho đảo Đông',     (SELECT id FROM item_categories WHERE code = 'seed'),      45,  0, 'seed_frost'),
('Hạt tử đinh hương','Cây hoa tím cho đảo Đông',          (SELECT id FROM item_categories WHERE code = 'seed'),      50,  0, 'seed_lilac'),
('Hạt oải hương', 'Bụi oải hương lá bạc, nở những bông tím thơm hình bông lúa', (SELECT id FROM item_categories WHERE code = 'seed'), 30, 0, 'seed_lavender');

-- Phụ kiện quà mốc thú cưng: không bán trong cửa hàng (is_active = 0, tức DangBan = false)
INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active) VALUES
('Nơ hồng',       'Quà đạt cấp 8 của thú cưng',  (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_ribbon_pink', 0),
('Vương miện vàng','Quà đạt cấp 20 của thú cưng', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_crown_gold', 0),
('Bánh kem sinh nhật', 'Quà đạt cấp 12 của thú cưng: bánh kem dâu hai tầng, no căng +100', (SELECT id FROM item_categories WHERE code = 'food'), 0, 100, 'food_cake', 0),
('Đôi cánh thiên thần', 'Quà đạt cấp 25 của thú cưng: đôi cánh lông vũ trắng hồng đeo sau lưng', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_wings', 0),
('Vầng hào quang', 'Quà đạt cấp 40 của thú cưng: vòng vàng lấp lánh lơ lửng trên đầu', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_halo', 0),
('Bánh quy dấu chân', 'Quà đạt cấp 3: bánh quy bơ hình dấu chân phủ đường hồng, +40 độ no', (SELECT id FROM item_categories WHERE code = 'food'), 0, 40, 'food_paw_cookie', 0),
('Hạt hồng vàng', 'Quà đạt cấp 5: bụi hồng cánh vàng ánh kim, chỉ có qua quà thú cưng', (SELECT id FROM item_categories WHERE code = 'seed'), 60, 0, 'seed_rose_gold', 0),
('Bánh macaron cầu vồng', 'Quà đạt cấp 10: tháp macaron bảy sắc, +70 độ no', (SELECT id FROM item_categories WHERE code = 'food'), 0, 70, 'food_macaron', 0),
('Hạt cây cầu vồng', 'Quà đạt cấp 15: cây ra hoa đủ bảy sắc cầu vồng, chỉ có qua quà thú cưng', (SELECT id FROM item_categories WHERE code = 'seed'), 80, 0, 'seed_rainbow', 0),
('Kính ngôi sao', 'Quà đạt cấp 30: gọng sao vàng hồng, tròng hồng trong', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_star_glasses', 0),
('Hạt tulip ánh trăng', 'Quà đạt cấp 35: khóm tulip tím nhạt, xanh băng, trắng ngà', (SELECT id FROM item_categories WHERE code = 'seed'), 70, 0, 'seed_moon_tulip', 0),
('Vòng hoa cầu vồng', 'Quà đạt cấp 50: vòng hoa mười bông đủ sắc đội trên đầu', (SELECT id FROM item_categories WHERE code = 'accessory'), 0, 0, 'acc_flower_crown', 0);

-- Chậu hoa trang trí sân thú cưng: mỗi loại hạt một chậu (model_key = 'decor_' + khóa hạt), không bán,
-- nhận một chậu mỗi lần thu hoạch cây loại đó
INSERT INTO items (name, description, category_id, price, effect_value, model_key, is_active)
SELECT REPLACE(s.name, 'Hạt ', 'Chậu '), CONCAT('Chậu hoa trang trí sân thú cưng, nhận khi thu hoạch ', LOWER(s.name)),
       (SELECT id FROM item_categories WHERE code = 'decor'), 0, 0, CONCAT('decor_', s.model_key), 0
FROM items s
WHERE s.category_id = (SELECT id FROM item_categories WHERE code = 'seed');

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

-- Công trình vườn (đặt lên ô đất, cỡ theo gardenDecor.footprint) và phong cảnh vườn (Xuân miễn phí, không có vật phẩm)
INSERT INTO items (name, description, category_id, price, effect_value, model_key) VALUES
('Nhà gỗ nhỏ',  'Căn nhà gỗ mái đỏ có ống khói, cửa sổ hoa (chiếm 2 x 2 ô)', (SELECT id FROM item_categories WHERE code = 'garden_decor'), 300, 0, 'garden_cottage'),
('Cối xay gió', 'Cối xay gió cánh quạt quay theo gió (chiếm 2 x 2 ô)',       (SELECT id FROM item_categories WHERE code = 'garden_decor'), 400, 0, 'garden_windmill'),
('Nhà nấm',     'Ngôi nhà trong cây nấm đỏ chấm trắng (chiếm 2 x 2 ô)',      (SELECT id FROM item_categories WHERE code = 'garden_decor'), 350, 0, 'garden_mushroom_house'),
('Bù nhìn',     'Bù nhìn rơm đội nón giữ vườn (1 ô)',                        (SELECT id FROM item_categories WHERE code = 'garden_decor'), 80,  0, 'garden_scarecrow'),
('Ghế gỗ',      'Ghế băng gỗ ngồi ngắm vườn (1 ô)',                          (SELECT id FROM item_categories WHERE code = 'garden_decor'), 60,  0, 'garden_bench'),
('Đèn lồng',    'Cột đèn lồng tỏa ánh vàng ấm (1 ô)',                        (SELECT id FROM item_categories WHERE code = 'garden_decor'), 50,  0, 'garden_lamp'),
('Phong cảnh mùa thu',  'Khu vườn lá vàng cam, bầu trời hoàng hôn',          (SELECT id FROM item_categories WHERE code = 'garden_theme'), 200, 0, 'theme_autumn'),
('Phong cảnh mùa đông', 'Khu vườn phủ tuyết trắng, tinh thể băng',           (SELECT id FROM item_categories WHERE code = 'garden_theme'), 200, 0, 'theme_winter'),
('Phong cảnh anh đào',  'Thảm cỏ hồng phấn, bụi hoa anh đào, trời hồng',     (SELECT id FROM item_categories WHERE code = 'garden_theme'), 300, 0, 'theme_sakura'),
-- Trang trí sân thú cưng mua bằng xu (dùng mô hình công trình vườn) và phong cảnh sân
('Đèn lồng sân',     'Cột đèn lồng tỏa ánh vàng ấm cho sân thú cưng', (SELECT id FROM item_categories WHERE code = 'decor'), 40, 0, 'decor_garden_lamp'),
('Ghế gỗ sân',       'Ghế băng gỗ để bé ngồi ngắm sân',               (SELECT id FROM item_categories WHERE code = 'decor'), 50, 0, 'decor_garden_bench'),
('Bù nhìn rơm',      'Bù nhìn đội nón rơm đứng canh sân',             (SELECT id FROM item_categories WHERE code = 'decor'), 70, 0, 'decor_garden_scarecrow'),
('Nhà nấm mini',     'Ngôi nhà nấm đỏ chấm trắng nho nhỏ',            (SELECT id FROM item_categories WHERE code = 'decor'), 180, 0, 'decor_garden_mushroom_house'),
('Cối xay gió mini', 'Cối xay gió nhỏ cánh quạt quay theo gió',       (SELECT id FROM item_categories WHERE code = 'decor'), 220, 0, 'decor_garden_windmill'),
('Sân mùa thu', 'Cây phong đỏ cam, lá rơi, bí ngô và đống lá khô',       (SELECT id FROM item_categories WHERE code = 'pet_theme'), 150, 0, 'yard_autumn'),
('Sân tuyết',   'Tuyết rơi khắp sân, cây sương giá, người tuyết',        (SELECT id FROM item_categories WHERE code = 'pet_theme'), 150, 0, 'yard_winter'),
('Sân hoa tím', 'Tử đinh hương, luống oải hương, bướm tím bay',          (SELECT id FROM item_categories WHERE code = 'pet_theme'), 200, 0, 'yard_lilac'),
('Sân cầu vồng','Cầu vồng trên trời, cây hoa bảy sắc, cánh hoa ngũ sắc bay', (SELECT id FROM item_categories WHERE code = 'pet_theme'), 300, 0, 'yard_rainbow'),
-- Mẫu nhà / giếng / đài nước của sân thú cưng (mẫu gốc miễn phí, không có vật phẩm)
('Nhà nấm',         'Ngôi nhà nấm đỏ chấm trắng, cửa tròn, ống khói nhỏ',    (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 250, 0, 'lm_house_mushroom'),
('Nhà tuyết igloo', 'Nhà băng tròn xếp gạch tuyết, cửa hầm, chăn len bên trong', (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 250, 0, 'lm_house_igloo'),
('Lều cắm trại',    'Lều vải sọc pastel, dây cờ đuôi nheo, đèn lồng trước cửa', (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 300, 0, 'lm_house_teepee'),
('Giếng đá',        'Giếng xây đá, mái gỗ, gàu và tay quay',                  (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 120, 0, 'lm_well_stone'),
('Giếng hoa',       'Giếng cũ hóa bồn hoa rực rỡ, vòm hoa leo',               (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 150, 0, 'lm_well_flower'),
('Ao cá koi',       'Ao tròn viền đá, lá súng, cá koi bơi lượn',              (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 300, 0, 'lm_fountain_koi'),
('Bồn tắm chim',    'Bồn đá cho chim tắm giữa vòng hoa, chim nhỏ nhảy nhót',  (SELECT id FROM item_categories WHERE code = 'pet_landmark'), 200, 0, 'lm_fountain_birdbath');

-- Gói nạp xu mẫu (thanh toán giả lập, Đợt 4)
INSERT INTO coin_packages (name, price_vnd, coins, bonus_coins) VALUES
('Túi xu nhỏ', 10000, 100, 0),
('Túi xu vừa', 50000, 500, 50),
('Rương xu', 100000, 1000, 150);

-- Chiến dịch quảng cáo mẫu: đối tác hư cấu, video demo tự dựng trong client/public/ads/ (scripts/demo-ads)
INSERT INTO ad_campaigns (partner, title, video_url, duration_seconds, coins_per_view, max_views) VALUES
('Nhà sách Hạt Đậu (đối tác mẫu)', 'Sách hay mùa thi', '/ads/demo-books.webm', 15, 5, 1000),
('Bút Chì Vàng (đối tác mẫu)', 'Góc học tập xinh xắn', '/ads/demo-stationery.webm', 15, 5, NULL);
