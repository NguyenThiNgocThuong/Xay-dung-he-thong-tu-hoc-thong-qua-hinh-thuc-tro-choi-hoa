// Các khu vực mở rộng nằm ngoài khu vườn chính, mỗi khu bị khóa đến khi đủ cấp độ.
// level PHẢI khớp plant.zones trong server/src/config/gamification.config.js.
// side = hướng so với khu vườn chính; cols x rows = số ô của khu; top/tile = màu đất; kinds = loại cây mẫu.
export const ZONES = [
  { id: 'lake', label: 'Hồ nước', level: 10, side: 'left', cols: 5, rows: 7, top: '#bfe6dc', tile: '#cdeee6', kinds: ['seed_frost', 'seed_sakura'] },
  { id: 'forest', label: 'Rừng thông', level: 12, side: 'right', cols: 5, rows: 7, top: '#a8d98a', tile: '#b9e49c', kinds: ['seed_pine', 'seed_pine', 'seed_cactus'] },
  { id: 'meadow', label: 'Đồi hoa', level: 15, side: 'front', cols: 11, rows: 5, top: '#e1f2b0', tile: '#ecf8c6', kinds: ['seed_sunflower', 'seed_tulip'] },
  { id: 'mountain', label: 'Núi đá', level: 20, side: 'back', cols: 9, rows: 5, top: '#d4dccb', tile: '#e0e7d8', kinds: ['seed_maple', 'seed_orange'] },
];

export const isZoneUnlocked = (zone, level) => level >= zone.level;
