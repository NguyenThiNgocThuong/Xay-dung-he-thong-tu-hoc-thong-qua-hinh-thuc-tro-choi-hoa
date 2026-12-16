-- =============================================================
-- Đợt 3: thêm hạt giống oải hương (bán ở cửa hàng, 30 xu; thu hoạch 45 xu). Mô hình createLavender trong flora.js.
-- Chạy lại được: đã có thì bỏ qua.
-- =============================================================
USE study_garden;

INSERT INTO items (name, description, category_id, price, effect_value, model_key)
SELECT 'Hạt oải hương', 'Bụi oải hương lá bạc, nở những bông tím thơm hình bông lúa', c.id, 30, 0, 'seed_lavender'
FROM item_categories c
WHERE c.code = 'seed' AND NOT EXISTS (SELECT 1 FROM items WHERE model_key = 'seed_lavender');
