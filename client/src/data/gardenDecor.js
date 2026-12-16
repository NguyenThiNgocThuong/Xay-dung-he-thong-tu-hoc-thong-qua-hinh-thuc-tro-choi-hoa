// Bản sao phía client của gardenDecor trong server/src/config/gamification.config.js (hai nơi phải khớp)
export const DECOR_FOOTPRINT = {
  garden_cottage: [2, 2],
  garden_windmill: [2, 2],
  garden_mushroom_house: [2, 2],
  garden_scarecrow: [1, 1],
  garden_bench: [1, 1],
  garden_lamp: [1, 1],
};
export const DEFAULT_THEME = 'spring';
export const THEME_PREFIX = 'theme_';

// Số ô [rộng, sâu] của công trình; món chưa khai báo chiếm 1 ô
export const footprintOf = (modelKey) => DECOR_FOOTPRINT[modelKey] ?? [1, 1];

// Các ô công trình chiếm khi đặt góc trên trái ở (x, y)
export function decorCells(modelKey, x, y) {
  const [w, h] = footprintOf(modelKey);
  const cells = [];
  for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) cells.push([x + dx, y + dy]);
  return cells;
}
