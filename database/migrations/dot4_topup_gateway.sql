-- =============================================================
-- Đợt 4: nạp xu qua cổng thanh toán sandbox của MoMo và ZaloPay (môi trường thử, không có tiền thật)
--  * topups.method: cách thanh toán (demo = giả lập bấm xác nhận, momo, zalopay)
--  * topups.pay_url: trang thanh toán của cổng, để mở lại giao dịch đang chờ
--  * topups.gateway_trans_id: mã giao dịch phía cổng khi đã thanh toán (đối soát)
-- Chạy một lần sau dot4_admin_coins.sql, không mất dữ liệu. CSDL dựng từ schema.sql mới thì không cần chạy.
-- =============================================================
USE study_garden;

ALTER TABLE topups
  ADD COLUMN IF NOT EXISTS method ENUM('demo', 'momo', 'zalopay') NOT NULL DEFAULT 'demo' AFTER status,
  ADD COLUMN IF NOT EXISTS pay_url VARCHAR(500) NULL AFTER method,
  ADD COLUMN IF NOT EXISTS gateway_trans_id VARCHAR(50) NULL AFTER pay_url;

ALTER TABLE topups MODIFY COLUMN method ENUM('demo', 'momo', 'zalopay') NOT NULL DEFAULT 'demo';
