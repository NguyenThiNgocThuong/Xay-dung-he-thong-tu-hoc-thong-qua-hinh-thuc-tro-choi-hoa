-- =============================================================
-- Đợt 4: đổi "Táo đỏ" (food_apple) thành "Sữa ấm" (food_milk), KHÔNG xóa dữ liệu.
-- Bé thú cưng còn non (Sơ sinh, Bé con) chỉ uống được sữa, xem pet.youngFood trong gamification.config.js.
-- Táo đang có trong kho của người học thành sữa với cùng số lượng (kho đồ, giao dịch tham chiếu items.id).
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chạy lại cũng không sao)
-- =============================================================
USE study_garden;

UPDATE items
SET name = 'Sữa ấm',
    description = 'Bình sữa cho bé còn non, bé lớn cũng uống được, +20 độ no',
    model_key = 'food_milk'
WHERE model_key = 'food_apple';
