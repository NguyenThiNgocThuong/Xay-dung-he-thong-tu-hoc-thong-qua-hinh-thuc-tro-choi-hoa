// Các khu vực mở rộng nằm ngoài khu vườn chính, mỗi khu bị khóa đến khi đủ cấp độ.
// level, cols, rows PHẢI khớp plant.zones trong server/src/config/gamification.config.js.
// side = hướng so với khu vườn chính; cols x rows = số ô của khu; top/tile = màu đất.
export const ZONES = [
  { id: 'lake', label: 'Hồ nước', level: 10, side: 'left', cols: 5, rows: 7, top: '#8fd0b8', tile: '#a0dbc6' },
  { id: 'forest', label: 'Rừng thông', level: 12, side: 'right', cols: 5, rows: 7, top: '#7cc35e', tile: '#8ccf6c' },
  { id: 'meadow', label: 'Đồi hoa', level: 15, side: 'front', cols: 11, rows: 5, top: '#b9dc7a', tile: '#c6e58c' },
  { id: 'mountain', label: 'Núi đá', level: 20, side: 'back', cols: 9, rows: 5, top: '#b3bfa6', tile: '#c1ccb4' },
];

export const isZoneUnlocked = (zone, level) => level >= zone.level;
