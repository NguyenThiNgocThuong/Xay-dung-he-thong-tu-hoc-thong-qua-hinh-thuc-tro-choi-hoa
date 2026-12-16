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

// Khối băng/cỏ dọc bốn mép một mảnh đất rộng w x d
export function makeRimBlocks(w, d, seed = 0) {
  const blocks = [];
  const step = 0.85;
  const add = (x, z, i) => {
    const s = 0.55 + hash(i + seed) * 0.35;
    blocks.push({ id: blocks.length, x, z, s, h: 0.8 + hash(i + seed + 50) * 0.9 });
  };
  let i = 0;
  for (let x = -w / 2; x <= w / 2; x += step) {
    add(x, -d / 2 + 0.1, (i += 1));
    add(x, d / 2 - 0.1, (i += 1));
  }
  for (let z = -d / 2 + step; z < d / 2 - 0.1; z += step) {
    add(-w / 2 + 0.1, z, (i += 1));
    add(w / 2 - 0.1, z, (i += 1));
  }
  return blocks;
}
