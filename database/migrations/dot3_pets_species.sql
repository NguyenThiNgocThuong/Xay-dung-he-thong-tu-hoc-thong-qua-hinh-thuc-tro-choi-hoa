-- =============================================================
-- Đợt 3: thêm loài (species) cho thú cưng, KHÔNG xóa dữ liệu. Thú cưng cũ mặc định là thỏ.
-- Dùng cho CSDL đã tạo từ schema.sql cũ. CSDL tạo mới từ schema.sql hiện tại đã có cột này.
-- Chạy: phpMyAdmin > tab SQL > dán file này > Go (chỉ chạy một lần)
-- =============================================================
USE study_garden;

ALTER TABLE pets ADD COLUMN species VARCHAR(20) NOT NULL DEFAULT 'bunny' AFTER name;
