import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPACING, hash } from './layout.js';
import { grassGroundTexture, grassMaterial, grassTuftGeometry } from './flora.js';

// Ô trồng kiểu nông trại: mỗi ô đã mở khóa là một ô cỏ nổi bo góc; gieo hạt thì ô đó thành luống đất xới có rãnh
// (thấp hơn ô cỏ một chút), màu đất theo độ ẩm của cây. Cả vườn vẽ bằng 3 InstancedMesh (ô cỏ, túm cỏ trên ô, luống đất).

export const GRASS_H = 0.16; // chiều cao ô cỏ
export const PLOT_TOP = 0.13; // mặt luống đất: cây đứng ở đây (Plant.jsx), vòng chọn ô vẽ ngay trên
const SIZE = SPACING - 0.1;

const GRASS_GEO = new RoundedBoxGeometry(SIZE, GRASS_H, SIZE, 3, 0.045).translate(0, GRASS_H / 2, 0);

// Luống đất: khối đất bo góc + 4 rãnh luống nổi (nửa trụ) chạy dọc, mép trên sáng, đáy sẫm
const SOIL_GEO = (() => {
  const base = new RoundedBoxGeometry(SIZE, PLOT_TOP - 0.02, SIZE, 3, 0.04).translate(0, (PLOT_TOP - 0.02) / 2, 0).toNonIndexed();
  const parts = [base];
  const n = 4;
  for (let i = 0; i < n; i++) {
    // rãnh luống: nửa trụ gồ ghề (đỉnh nhấp nhô theo chiều dài) nhô hẳn lên khỏi mặt đất
    const ridge = new THREE.CylinderGeometry(0.1, 0.11, SIZE - 0.1, 12, 8, false, 0, Math.PI);
    const p = ridge.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const wob = 1 + 0.12 * Math.sin(p.getY(k) * 23 + i * 1.7) * Math.sin(p.getX(k) * 40);
      p.setXYZ(k, p.getX(k) * wob, p.getY(k), p.getZ(k) * wob);
    }
    const g = ridge.toNonIndexed();
    g.rotateZ(Math.PI / 2).rotateY(Math.PI / 2); // nằm dọc trục z, nửa trên hướng lên
    g.scale(1, 0.75, 1);
    g.translate(-SIZE / 2 + 0.11 + (i * (SIZE - 0.22)) / (n - 1), PLOT_TOP - 0.045, 0);
    parts.push(g);
  }
  parts.forEach((g) => {
    const p = g.attributes.position;
    const C = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = 0.5 + 0.6 * Math.min(1, Math.max(0, p.getY(i) / (PLOT_TOP + 0.03))); // đỉnh luống sáng, rãnh giữa sẫm
      C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  });
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
})();
// Vân đất xám (màu thật lấy từ màu bản sao): lấm tấm hạt sáng tối và vài viên sỏi nhỏ
function soilNoise() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, 128, 128);
  let seed = 3;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const v = Math.round(120 + r() * 135);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(r() * 128, r() * 128, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  for (let i = 0; i < 14; i++) {
    g.fillStyle = r() > 0.5 ? '#eeeeee' : '#8a8a8a';
    g.beginPath();
    g.ellipse(r() * 128, r() * 128, 1.5 + r() * 2.5, 1 + r() * 2, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const SOIL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: soilNoise() });
SOIL_MAT.name = 'plot-soil';

// Màu đất theo độ ẩm (nhân với màu theo đỉnh): vừa tưới sẫm ướt, bình thường nâu, khát bạc khô, héo xám
export const SOIL_COLORS = { wet: '#4e3020', normal: '#7d5233', thirsty: '#a8865f', withered: '#857a70' };
const soilState = (p) => (p.withered ? 'withered' : p.moist ? 'wet' : p.thirsty ? 'thirsty' : 'normal');

// cells: [{ key, x, z, plant }] (x, z theo tọa độ của group chứa); plant = cây trồng ở ô (null = ô cỏ trống)
// look = { color, textured }: màu ô cỏ theo mùa (mùa đông phủ tuyết, không dùng texture cỏ)
export function PlotField({ cells, look }) {
  const grassRef = useRef();
  const tuftRef = useRef();
  const soilRef = useRef();
  const empty = cells.filter((c) => !c.plant);
  const sown = cells.filter((c) => c.plant);
  const TUFTS = 3;

  const grassMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: look.color, map: look.textured ? grassGroundTexture(1, 1) : null, roughness: 0.95 });
    m.name = 'plot-grass';
    return m;
  }, [look.color, look.textured]);
  useLayoutEffect(() => () => grassMat.dispose(), [grassMat]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    const grass = grassRef.current;
    if (grass) {
      empty.forEach((cell, i) => {
        // xoay ô 0/90/180/270 độ theo vị trí để texture cỏ không lặp đều tăm tắp
        q.setFromAxisAngle(up, Math.floor(hash(cell.x * 3.1 + cell.z * 7.7) * 4) * (Math.PI / 2));
        grass.setMatrixAt(i, m.compose(new THREE.Vector3(cell.x, 0, cell.z), q, new THREE.Vector3(1, 1, 1)));
      });
      grass.count = empty.length;
      grass.instanceMatrix.needsUpdate = true;
      grass.computeBoundingSphere();
    }
    const tufts = tuftRef.current;
    if (tufts) {
      let n = 0;
      empty.forEach((cell) => {
        for (let k = 0; k < TUFTS; k++) {
          const h = hash(cell.x * 13.1 + cell.z * 5.3 + k * 2.7);
          const a = h * Math.PI * 2;
          const r = 0.15 + hash(h * 91 + k) * 0.28;
          const s = 0.6 + hash(h * 37) * 0.5;
          q.setFromAxisAngle(up, h * 20);
          tufts.setMatrixAt(n++, m.compose(new THREE.Vector3(cell.x + Math.cos(a) * r, GRASS_H - 0.01, cell.z + Math.sin(a) * r), q, new THREE.Vector3(s, s * 0.8, s)));
        }
      });
      tufts.count = n;
      tufts.instanceMatrix.needsUpdate = true;
      tufts.computeBoundingSphere();
    }
    const soil = soilRef.current;
    if (soil) {
      sown.forEach((cell, i) => {
        soil.setMatrixAt(i, m.compose(new THREE.Vector3(cell.x, 0, cell.z), q.identity(), new THREE.Vector3(1, 1, 1)));
        soil.setColorAt(i, c.set(SOIL_COLORS[soilState(cell.plant)]));
      });
      soil.count = sown.length;
      soil.instanceMatrix.needsUpdate = true;
      if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
      soil.computeBoundingSphere();
    }
  });

  const max = Math.max(1, cells.length);
  return (
    <group>
      <instancedMesh ref={grassRef} args={[GRASS_GEO, grassMat, max]} castShadow receiveShadow />
      {look.textured && <instancedMesh ref={tuftRef} args={[grassTuftGeometry(), grassMaterial(look.tuft ?? '#6fc46a'), max * TUFTS]} receiveShadow />}
      <instancedMesh ref={soilRef} args={[SOIL_GEO, SOIL_MAT, max]} castShadow receiveShadow />
    </group>
  );
}
