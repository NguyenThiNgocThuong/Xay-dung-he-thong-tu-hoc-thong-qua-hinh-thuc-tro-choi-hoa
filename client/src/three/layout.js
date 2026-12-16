import { Color } from 'three';

// Hằng số và hàm dùng chung cho các cảnh 3D của khu vườn
export const SPACING = 1.2; // khoảng cách giữa tâm hai ô
export const RIM = 1; // phần đất từ ô ngoài cùng ra tới mép

// Số ngẫu nhiên cố định theo chỉ số để cảnh không nhảy mỗi lần vẽ lại
export function hash(i) {
  const v = Math.sin(i * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

// Pha màu về xám xanh cho ô/khu vực bị khóa
export function lockedTint(hex) {
  return `#${new Color(hex).lerp(new Color('#8796a3'), 0.4).getHexString()}`;
}

// Khối băng/cỏ dọc bốn mép một mảnh đất rộng w x d.
// gaps = chỗ chừa lối vào đầu cầu: [{ side: 'front'|'back'|'left'|'right', at: tọa độ dọc cạnh, half: nửa bề rộng lối }]
export function makeRimBlocks(w, d, seed = 0, gaps = []) {
  const blocks = [];
  const step = 0.85;
  const open = (side, at) => gaps.some((g) => g.side === side && Math.abs(at - g.at) < g.half);
  const add = (x, z, i, side, at) => {
    if (open(side, at)) return;
    const s = 0.55 + hash(i + seed) * 0.35;
    blocks.push({ id: blocks.length, x, z, s, h: 0.8 + hash(i + seed + 50) * 0.9 });
  };
  let i = 0;
  for (let x = -w / 2; x <= w / 2; x += step) {
    add(x, -d / 2 + 0.1, (i += 1), 'back', x);
    add(x, d / 2 - 0.1, (i += 1), 'front', x);
  }
  for (let z = -d / 2 + step; z < d / 2 - 0.1; z += step) {
    add(-w / 2 + 0.1, z, (i += 1), 'left', z);
    add(w / 2 - 0.1, z, (i += 1), 'right', z);
  }
  return blocks;
}

// Khối viền -> bụi cây cho flora.createShrubs (cùng vị trí, kích thước với khối băng cũ; thấp hơn một chút cho tròn bụi)
export const rimBushes = (blocks) => blocks.map(({ x, z, s, h }) => ({ x, y: 0.2, z, rx: 0.7 * s, ry: 0.7 * h * s * 0.75, rz: 0.7 * s }));
