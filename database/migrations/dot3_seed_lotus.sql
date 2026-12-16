-- =============================================================
-- Đợt 3: đổi "Hạt cam" (seed_orange) thành "Hạt sen" (seed_lotus), KHÔNG xóa dữ liệu.
-- Cây đã trồng, kho đồ, giao dịch tham chiếu items.id nên giữ nguyên, chỉ đổi tên/mô tả/model_key.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chạy lại cũng không sao)
-- =============================================================
USE study_garden;

UPDATE items
SET name = 'Hạt sen',
    description = 'Hoa sen hồng nở trên vũng nước nhỏ',
    model_key = 'seed_lotus'
WHERE model_key = 'seed_orange';
