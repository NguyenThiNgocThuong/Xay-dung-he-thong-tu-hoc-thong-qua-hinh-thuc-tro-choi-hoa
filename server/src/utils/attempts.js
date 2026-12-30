/**
 * TẬP TIN: utils/attempts.js – đếm số lần thử trong một khoảng thời gian (lưu trong bộ nhớ server).
 * VAI TRÒ: chống dò mật khẩu (đếm lần đăng nhập sai theo email) và chống gửi email tràn (đặt lại mật khẩu, xác minh).
 * Đủ cho một server đơn; khởi động lại server thì đếm lại từ đầu. Hàm thuần nhận `now` để test được.
 */

// Tạo bộ đếm: mỗi khóa giữ danh sách mốc thời gian các lần thử còn trong cửa sổ windowMs
export function createCounter(windowMs) {
  const hits = new Map();
  const recent = (key, now) => (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  return {
    // số lần thử còn tính của khóa
    count(key, now = Date.now()) {
      const list = recent(key, now);
      if (list.length) hits.set(key, list);
      else hits.delete(key);
      return list.length;
    },
    // ghi một lần thử
    add(key, now = Date.now()) {
      hits.set(key, [...recent(key, now), now]);
    },
    // xóa sạch (đăng nhập đúng thì bỏ đếm lần sai)
    reset(key) {
      hits.delete(key);
    },
    // còn bao nhiêu giây nữa lần thử cũ nhất hết hạn
    retryAfter(key, now = Date.now()) {
      const list = recent(key, now);
      return list.length ? Math.ceil((list[0] + windowMs - now) / 1000) : 0;
    },
  };
}
