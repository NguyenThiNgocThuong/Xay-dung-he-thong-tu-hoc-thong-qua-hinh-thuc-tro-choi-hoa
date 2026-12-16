-- =============================================================
-- Đợt 3: chuẩn hóa phụ kiện "khăn choàng" (quản trị viên thêm tay với model_key 'seed_n', thiếu mô tả)
-- thành "Khăn choàng len" (acc_scarf) có icon 3D và mô hình đeo trên thú cưng. KHÔNG mất dữ liệu sở hữu.
-- CSDL chưa có món này thì thêm mới. Chạy: phpMyAdmin > tab SQL > dán file này > Go (chạy lại cũng không sao)
-- =============================================================
USE study_garden;

UPDATE items
SET name = 'Khăn choàng len',
    description = 'Khăn len sọc đỏ kem, tua rua mềm, quàng cổ ấm áp',
    model_key = 'acc_scarf',
    price = 50,
    category_id = (SELECT id FROM item_categories WHERE code = 'accessory')
WHERE model_key IN ('seed_n', 'acc_scarf');

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT 'Khăn choàng len', 'Khăn len sọc đỏ kem, tua rua mềm, quàng cổ ấm áp', c.id, 50, 0, 'acc_scarf'
FROM item_categories c
WHERE c.code = 'accessory' AND NOT EXISTS (SELECT 1 FROM items WHERE model_key = 'acc_scarf');
