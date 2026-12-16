// Công trình trang trí khu vườn (vật phẩm loại garden_decor, mua bằng xu ở cửa hàng), dựng thủ tục bằng three.js thuần.
// Gốc tọa độ ở tâm đáy; cỡ vừa footprint ô của món (1 ô = SPACING 1.2): món 2 x 2 rộng ~2.1, món 1 ô rộng ~1.
// Vật liệu dùng chung (cached) như flora.js, không dispose; mỗi công trình chỉ tạo Mesh mới.
// Bộ phận chuyển động (cánh quạt cối xay) gắn userData.spin = tốc độ quay quanh trục z (rad/giây), GardenDecor quay mỗi khung.
import * as THREE from 'three';
import { plankTex, shingleTex } from './textures.js';

const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
const mat = (color, opts = {}) =>
  cached(`m:${color}:${JSON.stringify(opts)}`, () => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });
    m.name = `decor-${color}`;
    return m;
  });
const woodMat = (color) => cached(`wood:${color}`, () => new THREE.MeshStandardMaterial({ map: plankTex(), color, roughness: 0.9, name: `decor-wood-${color}` }));
const roofMat = (color, key) => cached(`roof:${key}`, () => new THREE.MeshStandardMaterial({ map: shingleTex(color, key), roughness: 0.85, name: `decor-roof-${key}` }));

function add(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Mái hai dốc: lăng trụ tam giác rộng w, cao h, dài d (đỉnh chạy dọc trục z)
function gableGeometry(w, h, d) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

// Cửa sổ có khung trắng, kính xanh nhạt và bồn hoa nhỏ bên dưới
function windowBox(parent, pos, flowers = true) {
  const g = new THREE.Group();
  g.position.set(...pos);
  parent.add(g);
  add(g, box(0.36, 0.36, 0.04), mat('#ffffff'));
  add(g, box(0.28, 0.28, 0.05), mat('#a9dcf2', { roughness: 0.25, metalness: 0.1 }));
  add(g, box(0.03, 0.3, 0.06), mat('#ffffff'));
  add(g, box(0.3, 0.03, 0.06), mat('#ffffff'));
  if (flowers) {
    add(g, box(0.42, 0.09, 0.12), woodMat('#9a6a45'), [0, -0.24, 0.05]);
    ['#ff6f91', '#ffd23a', '#ff9ec0', '#ffffff'].forEach((c, i) => add(g, new THREE.SphereGeometry(0.045, 8, 6), mat(c), [-0.15 + i * 0.1, -0.17, 0.07]));
  }
  return g;
}

// Nhà gỗ nhỏ (2 x 2 ô): tường ván kem, mái ngói đỏ hai dốc, ống khói đá, cửa gỗ có tay nắm, cửa sổ hoa, bậc thềm
export function createCottage() {
  const g = new THREE.Group();
  const W = 1.7;
  const D = 1.4;
  const H = 1.0;
  add(g, box(W + 0.16, 0.14, D + 0.16), mat('#b8a48c'), [0, 0.07, 0]); // nền đá
  add(g, box(W, H, D), woodMat('#fff1dc'), [0, 0.14 + H / 2, 0]);
  // nẹp góc
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, box(0.08, H, 0.08), mat('#fffaf2'), [sx * W / 2, 0.14 + H / 2, sz * D / 2]);
  // mái: lăng trụ nhô ra hai đầu, đỉnh chạy dọc trục x
  const roof = add(g, gableGeometry(D + 0.4, 0.8, W + 0.3), roofMat('#e0584a', 'cottage-roof'), [0, 0.14 + H, 0], [0, Math.PI / 2, 0]);
  roof.castShadow = true;
  add(g, box(0.26, 0.6, 0.26), mat('#9c8f86'), [0.45, 0.14 + H + 0.55, -0.25]); // ống khói
  add(g, box(0.32, 0.06, 0.32), mat('#7d726b'), [0.45, 0.14 + H + 0.87, -0.25]);
  // mặt tiền (+z): cửa, hai cửa sổ, bậc thềm
  add(g, box(0.38, 0.62, 0.05), woodMat('#a8643c'), [0, 0.14 + 0.31, D / 2 + 0.02]);
  add(g, new THREE.SphereGeometry(0.03, 8, 6), mat('#ffd23a', { metalness: 0.6, roughness: 0.3 }), [0.12, 0.45, D / 2 + 0.06]);
  add(g, box(0.56, 0.08, 0.24), mat('#c9b8a0'), [0, 0.04, D / 2 + 0.14]);
  windowBox(g, [-0.55, 0.72, D / 2 + 0.02]);
  windowBox(g, [0.55, 0.72, D / 2 + 0.02]);
  windowBox(g, [W / 2 + 0.02, 0.72, 0], false).rotation.y = Math.PI / 2;
  // tam giác hồi trước mái: tròn nhỏ (cửa sổ áp mái)
  add(g, new THREE.CircleGeometry(0.13, 20), mat('#a9dcf2', { roughness: 0.25 }), [0, 0.14 + H + 0.3, D / 2 + 0.205]);
  return g;
}

// Cối xay gió (2 x 2 ô): tháp gỗ thon tám cạnh, mái nón, cánh quạt bốn cánh khung lưới quay chậm, cửa vòm
export function createWindmill() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.95, 1.0, 0.16, 8), mat('#b8a48c'), [0, 0.08, 0]);
  add(g, new THREE.CylinderGeometry(0.5, 0.8, 2.1, 8), woodMat('#f3e2c6'), [0, 0.16 + 1.05, 0]);
  add(g, new THREE.ConeGeometry(0.66, 0.75, 8), roofMat('#5f7fc2', 'windmill-roof'), [0, 0.16 + 2.1 + 0.37, 0]);
  add(g, new THREE.SphereGeometry(0.07, 10, 8), mat('#ffd23a'), [0, 0.16 + 2.1 + 0.78, 0]);
  // cửa vòm và hai ô cửa sổ
  add(g, box(0.34, 0.5, 0.06), woodMat('#9a5a34'), [0, 0.16 + 0.25, 0.76]);
  add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16, 1, false, 0, Math.PI), woodMat('#9a5a34'), [0, 0.16 + 0.5, 0.76], [Math.PI / 2, 0, Math.PI / 2]);
  windowBox(g, [0, 1.45, 0.62], false);
  // cánh quạt trước mặt tháp, trục nghiêng nhẹ
  const hub = new THREE.Group();
  hub.position.set(0, 1.85, 0.68);
  hub.userData.spin = 0.9;
  g.add(hub);
  add(hub, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12), mat('#7d5a3a'), [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + 0.3;
    hub.add(arm);
    add(arm, box(0.06, 1.25, 0.05), woodMat('#8a6040'), [0, 0.66, 0.06]);
    add(arm, box(0.34, 0.95, 0.02), mat('#fffaf0', { side: THREE.DoubleSide }), [0.19, 0.78, 0.07]); // cánh buồm vải
    for (let k = 0; k < 4; k++) add(arm, box(0.36, 0.025, 0.03), woodMat('#8a6040'), [0.19, 0.38 + k * 0.26, 0.09]);
  }
  return g;
}

// Nhà nấm (2 x 2 ô): thân nấm trắng kem có cửa tròn và cửa sổ, mũ nấm đỏ chấm trắng, ống khói nhỏ, bậc đá
export function createMushroomHouse() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.62, 0.7, 1.2, 24), mat('#fbf1dc'), [0, 0.6, 0]);
  // mũ nấm: bán cầu dẹt có vành cong
  const cap = add(g, new THREE.SphereGeometry(1.0, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8413c', { roughness: 0.6 }), [0, 1.08, 0], [0, 0, 0], [1, 0.72, 1]);
  cap.castShadow = true;
  add(g, new THREE.CylinderGeometry(1.0, 0.92, 0.1, 32), mat('#f5e6c8'), [0, 1.06, 0]); // mặt dưới mũ
  // chấm trắng rải trên mũ
  const dots = [
    [0, 0.98], [0.6, 0.55], [-0.6, 0.55], [0.3, 0.3], [-0.35, 0.28], [0.85, 0.15], [-0.82, 0.12], [0.1, 0.75], [-0.15, 0.6], [0.55, 0.85],
  ];
  dots.forEach(([a, b], i) => {
    const phi = b * (Math.PI / 2);
    const th = a * Math.PI + i;
    const p = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi) * 0.72, Math.sin(phi) * Math.sin(th));
    const n = new THREE.Vector3(p.x, p.y / 0.52, p.z).normalize();
    const d = add(g, new THREE.CircleGeometry(0.11 + (i % 3) * 0.03, 16), mat('#ffffff'), [p.x, 1.08 + p.y + 0.005, p.z]);
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    d.castShadow = false;
  });
  // cửa tròn trước mặt (+z) và cửa sổ
  add(g, new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), woodMat('#a8643c'), [0, 0.42, 0.66], [Math.PI / 2, 0, 0], [1, 1, 1.3]);
  add(g, new THREE.SphereGeometry(0.03, 8, 6), mat('#ffd23a', { metalness: 0.6, roughness: 0.3 }), [0.1, 0.42, 0.71]);
  add(g, new THREE.TorusGeometry(0.11, 0.025, 8, 20), mat('#ffffff'), [-0.38, 0.82, 0.53], [0, -0.6, 0]);
  add(g, new THREE.CircleGeometry(0.1, 20), mat('#a9dcf2', { roughness: 0.25 }), [-0.38, 0.82, 0.53], [0, -0.6, 0]);
  add(g, new THREE.CylinderGeometry(0.08, 0.1, 0.4, 10), mat('#9c8f86'), [0.45, 1.75, -0.2]); // ống khói
  for (const [x, z] of [[0, 0.95], [0.25, 1.1], [-0.2, 1.15]]) add(g, new THREE.CylinderGeometry(0.13, 0.15, 0.06, 10), mat('#c9b8a0'), [x, 0.03, z]);
  return g;
}

// Bù nhìn (1 ô): cọc gỗ, áo kẻ caro, đầu bao bố, nón rơm, rơm thò ra ở tay áo và cổ
export function createScarecrow() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.04, 0.05, 1.3, 8), woodMat('#8a6040'), [0, 0.65, 0]);
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), woodMat('#8a6040'), [0, 0.95, 0], [0, 0, Math.PI / 2]);
  add(g, box(0.36, 0.42, 0.2), mat('#d9534f'), [0, 0.82, 0]); // áo
  add(g, box(0.38, 0.05, 0.22), mat('#3d6fb5'), [0, 0.74, 0]);
  add(g, box(0.82, 0.14, 0.16), mat('#d9534f'), [0, 0.95, 0]); // tay áo
  const straw = mat('#e8c35a');
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(g, new THREE.ConeGeometry(0.03, 0.16, 5), straw, [s * 0.47, 0.95 + (k - 1) * 0.04, 0], [0, 0, -s * (Math.PI / 2 + (k - 1) * 0.3)]);
  add(g, new THREE.SphereGeometry(0.17, 16, 12), mat('#d8b98a'), [0, 1.2, 0]); // đầu bao bố
  for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.025, 8, 6), mat('#3a2a22'), [s * 0.06, 1.23, 0.15]);
  add(g, box(0.1, 0.015, 0.01), mat('#3a2a22'), [0, 1.15, 0.165]);
  add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.03, 20), straw, [0, 1.33, 0]); // vành nón
  add(g, new THREE.ConeGeometry(0.17, 0.2, 16), straw, [0, 1.44, 0]);
  add(g, new THREE.CylinderGeometry(0.175, 0.175, 0.04, 16), mat('#d9534f'), [0, 1.36, 0]);
  return g;
}

// Ghế gỗ (1 ô): ghế băng ba thanh ngồi, tựa lưng, chân sắt đen uốn
export function createBench() {
  const g = new THREE.Group();
  const seat = woodMat('#b9824f');
  for (let i = 0; i < 3; i++) add(g, box(0.95, 0.04, 0.09), seat, [0, 0.38, -0.1 + i * 0.1]);
  for (let i = 0; i < 2; i++) add(g, box(0.95, 0.08, 0.035), seat, [0, 0.55 + i * 0.13, -0.2], [-0.15, 0, 0]);
  const iron = mat('#3a3a40', { metalness: 0.5, roughness: 0.4 });
  for (const s of [-1, 1]) {
    add(g, box(0.04, 0.38, 0.04), iron, [s * 0.42, 0.19, 0.1]);
    add(g, box(0.04, 0.72, 0.04), iron, [s * 0.42, 0.36, -0.2], [-0.15, 0, 0]);
    add(g, box(0.04, 0.04, 0.32), iron, [s * 0.42, 0.34, -0.05]);
  }
  return g;
}

// Đèn lồng (1 ô): cột sắt đen, đèn lồng kính tỏa ánh vàng (vật liệu tự phát sáng, không thêm đèn thật cho nhẹ)
export function createLamp() {
  const g = new THREE.Group();
  const iron = mat('#2f3036', { metalness: 0.6, roughness: 0.35 });
  add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.12, 12), iron, [0, 0.06, 0]);
  add(g, new THREE.CylinderGeometry(0.035, 0.045, 1.3, 10), iron, [0, 0.75, 0]);
  add(g, box(0.26, 0.04, 0.26), iron, [0, 1.42, 0]);
  const glow = mat('#ffd76a', { emissive: '#ffb02e', emissiveIntensity: 1.4, roughness: 0.3 });
  add(g, box(0.2, 0.26, 0.2), glow, [0, 1.57, 0]).castShadow = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, box(0.025, 0.28, 0.025), iron, [sx * 0.11, 1.57, sz * 0.11]);
  add(g, new THREE.ConeGeometry(0.2, 0.16, 4), iron, [0, 1.78, 0], [0, Math.PI / 4, 0]);
  add(g, new THREE.TorusGeometry(0.04, 0.012, 6, 12), iron, [0, 1.89, 0]);
  return g;
}

export const DECOR_MODELS = {
  garden_cottage: createCottage,
  garden_windmill: createWindmill,
  garden_mushroom_house: createMushroomHouse,
  garden_scarecrow: createScarecrow,
  garden_bench: createBench,
  garden_lamp: createLamp,
};
