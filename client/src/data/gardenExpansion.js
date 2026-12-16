// Cấp độ mở khóa khu vườn hình chữ nhật. PHẢI khớp plant.expansion trong server/src/config/gamification.config.js.
// cols x rows = vùng ô đang mở, nằm giữa khu vườn; phần còn lại bị hàng rào và bụi gai ngăn lại đến khi đủ cấp.
export const EXPANSION = [
  { level: 1, cols: 7, rows: 5 },
  { level: 3, cols: 9, rows: 7 },
  { level: 5, cols: 13, rows: 7 },
  { level: 8, cols: 15, rows: 9 },
];

// Kích thước đầy đủ của khu vườn (cỡ mở lớn nhất)
export const MAX_COLS = EXPANSION[EXPANSION.length - 1].cols;
export const MAX_ROWS = EXPANSION[EXPANSION.length - 1].rows;

// Trả về { cols, rows } ứng với cấp độ
export function sizeForLevel(level) {
  const e = [...EXPANSION].reverse().find((x) => level >= x.level) ?? EXPANSION[0];
  return { cols: e.cols, rows: e.rows };
}

// Mốc mở khóa kế tiếp, hoặc null nếu khu vườn đã mở hết
export function nextExpansion(level) {
  return EXPANSION.find((e) => e.level > level) ?? null;
}
