-- =============================================================
-- Đợt 3: đổi hạt "Hạt thông xanh" (seed_pine) thành "Hạt hoa hồng" (seed_rose), KHÔNG xóa dữ liệu.
-- Cây đã trồng, kho đồ, giao dịch mua tham chiếu items.id nên giữ nguyên, chỉ đổi tên/mô tả/model_key.
-- Dùng cho CSDL đã tạo trước thay đổi này; CSDL tạo mới từ seed.sql hiện tại đã có sẵn.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chạy lại cũng không sao)
-- =============================================================
USE study_garden;

UPDATE items
SET name = 'Hạt hoa hồng',
    description = 'Bụi hoa hồng màu hồng cho đảo Xuân',
    model_key = 'seed_rose'
WHERE model_key = 'seed_pine';
