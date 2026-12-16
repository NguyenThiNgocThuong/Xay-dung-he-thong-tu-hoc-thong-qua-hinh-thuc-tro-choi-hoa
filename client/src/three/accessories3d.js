import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Phụ kiện vải chi tiết dùng chung cho thú cưng (Pet.jsx) và icon (iconStudio/icons.js) để hai nơi trông giống hệt nhau.
// three.js thuần, texture vẽ canvas; geometry/vật liệu/texture dùng chung, không dispose.
//  - createBow(color): nơ satin chấm bi, hai cánh phồng có nếp gấp, nút thắt quấn vải, hai đuôi cắt chữ V. Rộng ~1.3.
//  - createScarf(radius): khăn len sọc đỏ kem quấn hai vòng quanh cổ bán kính `radius`, nút thắt, hai đuôi buông có
//    tua rua và miếng vá trái tim. Tâm vòng khăn ở gốc tọa độ, mặt trước là +z.

const TEX = {};
function canvasTex(key, size, draw, srgb = true) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  TEX[key] = t;
  return t;
}
const withRepeat = (tex, x, y) => {
  const t = tex.clone();
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
};
const MATS = {};
const cached = (key, make) => MATS[key] ?? (MATS[key] = make());

function deform(g, fn) {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  if (typeof scl === 'number') m.scale.setScalar(scl);
  else m.scale.set(...scl);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* ---------------- Nơ satin ---------------- */

// mặt nạ màu: nền = màu nơ, chấm = kem -> dùng map trắng/đỏ vẽ sẵn theo màu
function bowColorTex(color) {
  return canvasTex(`bow-col-${color}`, 256, (g, s) => {
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) {
        const cx = ((x + (y % 2) * 0.5 + 0.25) * s) / 5;
        const cy = ((y + 0.5) * s) / 5;
        g.fillStyle = '#fff4ec';
        g.beginPath();
        g.arc(cx % s, cy, s * 0.04, 0, Math.PI * 2);
        g.fill();
      }
  });
}
const silkBump = () =>
  canvasTex(
    'silk-bump',
    128,
    (g, s) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
        g.lineWidth = 1 + (i % 3);
        g.beginPath();
        g.moveTo(-10, i * 4);
        g.lineTo(s + 10, i * 4 - 30);
        g.stroke();
      }
    },
    false,
  );
const satin = (color) =>
  cached(`satin-${color}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: withRepeat(bowColorTex(color), 2, 2),
      bumpMap: silkBump(),
      bumpScale: 0.6,
      roughness: 0.34,
      sheen: 1,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55),
      sheenRoughness: 0.3,
      clearcoat: 0.45,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide,
    }),
  );
const satinPlain = (color) =>
  cached(`satin-plain-${color}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color).multiplyScalar(0.85),
      bumpMap: silkBump(),
      bumpScale: 0.6,
      roughness: 0.38,
      sheen: 1,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5),
      clearcoat: 0.3,
    }),
  );

// Cánh nơ: vòng vải phồng (torus dẹt) thắt nhỏ về phía nút, có 3 nếp gấp chạy dọc cánh
const LOOP_GEO = deform(new THREE.TorusGeometry(0.27, 0.2, 40, 80), (v) => {
  const a = Math.atan2(v.y, v.x); // 0 = đầu cánh (xa nút), ±π = sát nút
  const near = Math.pow(Math.abs(a) / Math.PI, 2.5); // 1 khi sát nút
  const ring = Math.hypot(v.x, v.y);
  const tube = Math.atan2(v.z, ring - 0.27); // góc quanh ống vải
  v.x *= 1 - 0.35 * near;
  v.y *= (1 - 0.6 * near) * 0.95;
  v.z *= (1 - 0.45 * near) * 0.55; // dẹt như dải lụa gập đôi
  v.z += 0.03 * Math.sin(tube * 3 + a * 3) * (1 - near); // nếp gấp chạy dọc cánh
});
// Đuôi nơ: dải vải lượn sóng, cắt chữ V ở đuôi
const TAIL_GEO = deform(new RoundedBoxGeometry(0.24, 0.85, 0.05, 4, 0.02).translate(0, -0.425, 0), (v) => {
  const t = -v.y / 0.85;
  v.z += 0.07 * Math.sin(t * 4.5);
  v.x *= 1 + t * 0.25;
  if (t > 0.9) v.y += Math.abs(v.x) * 0.9 - 0.06; // vết cắt chữ V
});

export function createBow(color = '#e0353d') {
  const g = new THREE.Group();
  const cloth = satin(color);
  for (const s of [-1, 1]) {
    // cánh: vòng vải đặt ngang, nghiêng nhẹ về sau; mặt trong tối hơn
    add(g, LOOP_GEO, cloth, [s * 0.36, 0.06, 0], [0, s * 0.3, s * 0.2 + (s < 0 ? Math.PI : 0)], [1.3, 1, 1]);
    const tail = new THREE.Group();
    tail.position.set(s * 0.05, -0.04, 0.03);
    tail.rotation.set(0.2, s * 0.15, s * 0.36);
    g.add(tail);
    add(tail, TAIL_GEO, cloth);
  }
  // nút thắt: khối vải tròn quấn dải ngang có nếp
  add(g, new THREE.SphereGeometry(0.16, 32, 24), satinPlain(color), [0, 0.04, 0.08], [0, 0, 0], [1, 1.25, 0.9]);
  for (const dy of [-0.06, 0, 0.06]) add(g, new THREE.TorusGeometry(0.135, 0.018, 8, 32, Math.PI), satinPlain(color), [0, 0.03 + dy, 0.08], [0, 0, Math.PI / 2], [1, 1.2, 0.7]);
  return g;
}

/* ---------------- Khăn len ---------------- */

const knitBump = () =>
  canvasTex(
    'knit-bump',
    128,
    (c, s) => {
      c.fillStyle = '#6a6a6a';
      c.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 10)
        for (let x = 0; x < s; x += 12) {
          const grd = c.createLinearGradient(x, y, x + 6, y + 10);
          grd.addColorStop(0, '#f2f2f2');
          grd.addColorStop(1, '#9a9a9a');
          c.fillStyle = grd;
          c.beginPath();
          c.ellipse(x + 3.5, y + 5, 2.6, 5, 0.45, 0, Math.PI * 2);
          c.ellipse(x + 8.5, y + 5, 2.6, 5, -0.45, 0, Math.PI * 2);
          c.fill();
        }
    },
    false,
  );
const stripeTex = (vertical) =>
  canvasTex(`scarf-stripe-${vertical}`, 256, (c, s) => {
    const cols = ['#d93a3a', '#d93a3a', '#fbeedd', '#fbeedd', '#a8232b', '#fbeedd'];
    for (let i = 0; i < 12; i++) {
      c.fillStyle = cols[i % cols.length];
      if (vertical) c.fillRect((i * s) / 12, 0, s / 12 + 1, s);
      else c.fillRect(0, (i * s) / 12, s, s / 12 + 1);
    }
  });
const wool = (key, map, bumpRepeat) =>
  cached(key, () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map, bumpMap: withRepeat(knitBump(), ...bumpRepeat), bumpScale: 2.2, roughness: 0.88, sheen: 0.6, sheenColor: '#ffe6e0' }));

// radius: bán kính cổ; tỉ lệ các chi tiết theo radius (thiết kế ở radius 0.5)
export function createScarf(radius = 0.5) {
  const k = radius / 0.5;
  const g = new THREE.Group();
  const loopMat = wool('scarf-loop', withRepeat(stripeTex(true), 2, 1), [14, 4]);
  const tailMat = wool('scarf-tail', stripeTex(false), [4, 9]);
  const inner = new THREE.Group();
  inner.scale.setScalar(k);
  g.add(inner);
  // hai vòng quấn lệch nhau, hơi nghiêng xuống phía trước
  add(inner, new THREE.TorusGeometry(0.5, 0.11, 24, 96), loopMat, [0, -0.05, 0], [Math.PI / 2 - 0.12, 0, 0], [1, 1, 0.85]);
  add(inner, new THREE.TorusGeometry(0.47, 0.095, 24, 96), loopMat, [0.01, 0.09, -0.02], [Math.PI / 2 - 0.05, 0.06, 0.05], [1, 1, 0.8]);
  // nút thắt trước ngực lệch phải
  add(inner, new THREE.SphereGeometry(0.12, 32, 24), loopMat, [0.13, -0.07, 0.5], [0.4, 0.3, 0.2], [1.05, 0.85, 0.75]);
  const fringeR = cached('fringe-r', () => new THREE.MeshStandardMaterial({ color: '#d93a3a', roughness: 0.95 }));
  const fringeC = cached('fringe-c', () => new THREE.MeshStandardMaterial({ color: '#fbeedd', roughness: 0.95 }));
  const fringeGeo = new THREE.CylinderGeometry(0.009, 0.013, 1, 6);
  const tuftGeo = new THREE.SphereGeometry(0.02, 10, 8);
  for (const [x, ry, rz, len, curl] of [
    [0.08, -0.2, -0.08, 0.5, 0.1],
    [0.22, 0.3, 0.26, 0.4, -0.07],
  ]) {
    const t = new THREE.Group();
    t.position.set(x, -0.1, 0.52);
    t.rotation.set(0.15, ry, rz);
    inner.add(t);
    const tail = deform(new RoundedBoxGeometry(0.2, len, 0.06, 5, 0.025).translate(0, -len / 2, 0), (v) => {
      const kk = -v.y / len;
      v.z += Math.sin(kk * Math.PI) * curl;
      v.x *= 1 + kk * 0.12;
    });
    add(t, tail, tailMat);
    for (let i = 0; i < 6; i++) {
      const fx = -0.085 + i * 0.034;
      const flen = 0.07 + (i % 3) * 0.015;
      const m = i % 2 ? fringeC : fringeR;
      add(t, fringeGeo, m, [fx, -len - flen / 2 + 0.005, 0], [0, 0, (i - 2.5) * 0.04], [1, flen, 1]);
      add(t, tuftGeo, m, [fx, -len - flen, 0]);
    }
    if (len === 0.5) {
      // miếng vá len trái tim trên đuôi dài
      const h = new THREE.Shape();
      h.moveTo(0, -0.04);
      h.bezierCurveTo(-0.055, 0, -0.047, 0.045, -0.022, 0.045);
      h.bezierCurveTo(-0.008, 0.045, 0, 0.034, 0, 0.025);
      h.bezierCurveTo(0, 0.034, 0.008, 0.045, 0.022, 0.045);
      h.bezierCurveTo(0.047, 0.045, 0.055, 0, 0, -0.04);
      const patch = new THREE.ExtrudeGeometry(h, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 20 });
      add(t, patch, cached('heart-patch', () => new THREE.MeshPhysicalMaterial({ color: '#ff8fb0', bumpMap: withRepeat(knitBump(), 2, 2), bumpScale: 1.5, roughness: 0.85 })), [0, -len * 0.62, 0.04 + Math.sin(0.62 * Math.PI) * curl]);
    }
  }
  return g;
}

/* ---------------- Đồ mặc từ cổ (poncho, vòng cổ chuông, balo) ---------------- */
// Cùng quy ước với createScarf: tâm vòng cổ ở gốc tọa độ, mặt trước +z, thiết kế ở radius 0.5 rồi thu phóng theo radius.

const goldMat = () => cached('cloth-gold', () => new THREE.MeshStandardMaterial({ color: '#ffcf4a', metalness: 1, roughness: 0.22, emissive: '#5a3a00', emissiveIntensity: 0.15 }));
const scaledGroup = (radius) => {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(radius / 0.5);
  g.add(inner);
  return [g, inner];
};
// Áo poncho len: khối len hình chuông phủ vai và ngực, sọc ngang vàng mù tạt / xanh mòng két / kem / san hô có zigzag,
// vân đan nổi, cổ len gân, gấu tua rua hai màu, hai dây buộc trước ngực có quả bông
const ponchoStripes = () =>
  canvasTex('poncho-stripes', 256, (c, s) => {
    const cols = ['#e8a93a', '#e8a93a', '#2f8f8a', '#fbeedd', '#e86a5a', '#fbeedd', '#2f8f8a', '#e8a93a'];
    for (let i = 0; i < 16; i++) {
      c.fillStyle = cols[i % cols.length];
      c.fillRect(0, (i * s) / 16, s, s / 16 + 1);
    }
    c.strokeStyle = '#e86a5a';
    c.lineWidth = 3;
    for (const row of [3, 11]) {
      c.beginPath();
      for (let x = 0; x <= s; x += 16) c.lineTo(x, ((row + 0.5) * s) / 16 + (x % 32 ? -5 : 5));
      c.stroke();
    }
  });
export function createPoncho(radius = 0.5) {
  const [g, inner] = scaledGroup(radius);
  const prof = [
    [0.48, 0.06],
    [0.52, 0.0],
    [0.66, -0.12],
    [0.82, -0.3],
    [0.9, -0.46],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const wool = cached('poncho', () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: ponchoStripes(), bumpMap: withRepeat(knitBump(), 18, 4), bumpScale: 2, roughness: 0.9, sheen: 0.5, sheenColor: '#fff0e0', side: THREE.DoubleSide }));
  add(inner, new THREE.LatheGeometry(prof, 64), wool);
  add(inner, new THREE.TorusGeometry(0.5, 0.055, 12, 48), cached('poncho-neck', () => new THREE.MeshPhysicalMaterial({ color: '#2f8f8a', bumpMap: withRepeat(knitBump(), 10, 1), bumpScale: 2, roughness: 0.9 })), [0, 0.06, 0], [Math.PI / 2, 0, 0]);
  const fr = cached('poncho-fringe', () => new THREE.MeshStandardMaterial({ color: '#e8a93a', roughness: 0.95 }));
  const fr2 = cached('poncho-fringe2', () => new THREE.MeshStandardMaterial({ color: '#e86a5a', roughness: 0.95 }));
  const fgeo = new THREE.CylinderGeometry(0.012, 0.016, 0.12, 6);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    add(inner, fgeo, i % 2 ? fr : fr2, [Math.sin(a) * 0.9, -0.52, Math.cos(a) * 0.9], [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]);
  }
  const pom = cached('poncho-pom', () => new THREE.MeshPhysicalMaterial({ color: '#fbeedd', bumpMap: withRepeat(knitBump(), 2, 2), bumpScale: 3, roughness: 1, sheen: 1, sheenColor: '#ffffff' }));
  for (const s of [-1, 1]) {
    add(inner, new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), fr2, [s * 0.06, -0.05, 0.53], [0.2, 0, s * 0.25]);
    add(inner, new THREE.SphereGeometry(0.06, 20, 14), pom, [s * 0.09, -0.15, 0.55]);
  }
  return g;
}

// Vòng cổ chuông: dây da hồng phấn ôm cổ có đường chỉ trắng hai mép, đinh tán vàng, khóa cài vàng sau gáy,
// chuông vàng tròn có khe và hạt lục lạc, gắn vào khoen tròn trước cổ, treo một trái tim hồng nhỏ bên cạnh
export function createBellCollar(radius = 0.5) {
  const [g, inner] = scaledGroup(radius);
  const leather = cached('collar-leather', () => new THREE.MeshPhysicalMaterial({ color: '#ff7fa8', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: '#ffd0e0' }));
  const stitch = cached('collar-stitch', () => new THREE.MeshStandardMaterial({ color: '#fff4f8', roughness: 0.7 }));
  // dây dẹt: ống tròn dẹt theo chiều đứng
  add(inner, new THREE.TorusGeometry(0.5, 0.075, 16, 72), leather, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]);
  for (const dy of [-0.045, 0.045]) add(inner, new THREE.TorusGeometry(0.535, 0.006, 6, 72), stitch, [0, dy, 0], [Math.PI / 2, 0, 0]);
  // đinh tán vàng quanh dây (chừa phía trước cho chuông)
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * 0.32 + (i / 9) * Math.PI * 1.36;
    add(inner, new THREE.SphereGeometry(0.022, 12, 8), goldMat(), [Math.sin(a) * 0.54, 0, Math.cos(a) * 0.54], [0, 0, 0], [1, 1, 0.6]);
  }
  // khóa cài sau gáy
  add(inner, new THREE.TorusGeometry(0.05, 0.012, 8, 4), goldMat(), [0, 0, -0.54], [0, 0, Math.PI / 4], [1.3, 1, 1]);
  // khoen + chuông trước cổ
  add(inner, new THREE.TorusGeometry(0.035, 0.01, 8, 20), goldMat(), [0, -0.06, 0.55], [0, 0, 0]);
  const bell = new THREE.Group();
  bell.position.set(0, -0.16, 0.57);
  inner.add(bell);
  add(bell, new THREE.SphereGeometry(0.085, 32, 24), cached('bell-gold', () => new THREE.MeshStandardMaterial({ color: '#ffd24a', metalness: 1, roughness: 0.14, emissive: '#6a4400', emissiveIntensity: 0.2 })));
  add(bell, new THREE.TorusGeometry(0.086, 0.008, 8, 32), goldMat(), [0, 0.01, 0], [Math.PI / 2, 0, 0]); // gờ quanh bụng chuông
  add(bell, new THREE.BoxGeometry(0.11, 0.012, 0.03), cached('bell-slit', () => new THREE.MeshStandardMaterial({ color: '#3a2a10', roughness: 0.8 })), [0, -0.035, 0.068], [0.5, 0, 0]);
  add(bell, new THREE.SphereGeometry(0.016, 10, 8), cached('bell-ball', () => new THREE.MeshStandardMaterial({ color: '#c99a20', metalness: 1, roughness: 0.3 })), [0, -0.05, 0.075]);
  add(bell, new THREE.CylinderGeometry(0.02, 0.025, 0.03, 12), goldMat(), [0, 0.09, 0]);
  // trái tim hồng nhỏ treo cạnh chuông
  const h = new THREE.Shape();
  h.moveTo(0, -0.035);
  h.bezierCurveTo(-0.05, 0, -0.042, 0.04, -0.02, 0.04);
  h.bezierCurveTo(-0.007, 0.04, 0, 0.03, 0, 0.022);
  h.bezierCurveTo(0, 0.03, 0.007, 0.04, 0.02, 0.04);
  h.bezierCurveTo(0.042, 0.04, 0.05, 0, 0, -0.035);
  const heart = new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 16 });
  add(inner, heart, cached('collar-heart', () => new THREE.MeshPhysicalMaterial({ color: '#ff4f8b', roughness: 0.2, clearcoat: 1 })), [0.14, -0.12, 0.54], [0, 0.25, 0.2]);
  return g;
}

// Balo nhỏ: cặp tròn trĩnh màu vàng chanh đeo sau lưng, nắp màu cam bo tròn có khóa cài vàng, túi trước có hình bông hoa,
// hai quai đeo vòng qua vai xuống trước ngực, quai xách trên đỉnh. Gốc ở cổ (giống các món mặc từ cổ), cặp nằm sau-dưới.
// fit: chỗ đặt cặp theo dáng từng loài { y, z (tâm cặp so với cổ), size, tilt }; quai tự nối từ đỉnh cặp qua vai.
const bagCloth = (key, color) => cached(key, () => new THREE.MeshPhysicalMaterial({ color, bumpMap: withRepeat(knitBump(), 3, 3), bumpScale: 0.6, roughness: 0.75, sheen: 0.6, sheenColor: '#fffbe0' }));
export function createBackpack(radius = 0.5, fit = {}) {
  const { y = -0.42, z = -0.62, size = 1, tilt = 0.12, chest = [-0.36, 0.5], straps = true } = fit; // chest: điểm cuối quai trước ngực [y, z]; straps=false (icon): quai là hai vòng sau lưng cặp
  const [g, inner] = scaledGroup(radius);
  const body = bagCloth('bag-body', '#ffd84a');
  const flapMat = bagCloth('bag-flap', '#ff8a3d');
  const strapMat = bagCloth('bag-strap', '#ff8a3d');
  const bag = new THREE.Group();
  bag.position.set(0, y, z);
  bag.rotation.x = tilt;
  bag.scale.setScalar(size);
  inner.add(bag);
  // thân cặp: khối bo tròn mềm, hơi phình
  add(bag, new RoundedBoxGeometry(0.62, 0.62, 0.32, 6, 0.14), body);
  // nắp: nửa trên phủ xuống mặt sau (mặt ngoài -z), mép tròn
  add(bag, new RoundedBoxGeometry(0.64, 0.3, 0.1, 6, 0.05), flapMat, [0, 0.17, -0.14], [0.15, 0, 0]);
  add(bag, new RoundedBoxGeometry(0.1, 0.07, 0.04, 3, 0.015), goldMat(), [0, 0.04, -0.2]);
  // túi trước có bông hoa 5 cánh
  add(bag, new RoundedBoxGeometry(0.4, 0.2, 0.08, 5, 0.04), bagCloth('bag-pocket', '#7fd0a8'), [0, -0.16, -0.17]);
  const petal = cached('bag-petal', () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.4, clearcoat: 0.6 }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(bag, new THREE.SphereGeometry(0.025, 12, 8), petal, [Math.cos(a) * 0.03, -0.16 + Math.sin(a) * 0.03, -0.215], [0, 0, 0], [1, 1, 0.4]);
  }
  add(bag, new THREE.SphereGeometry(0.018, 10, 8), cached('bag-center', () => new THREE.MeshStandardMaterial({ color: '#ffb800' })), [0, -0.16, -0.225]);
  // quai xách trên đỉnh
  add(bag, new THREE.TorusGeometry(0.07, 0.018, 8, 20, Math.PI), strapMat, [0, 0.31, 0], [0, 0, 0]);
  if (!straps) {
    for (const s of [-1, 1]) add(bag, new THREE.TorusGeometry(0.2, 0.03, 8, 24, Math.PI), strapMat, [s * 0.15, 0.02, 0.2], [0, Math.PI / 2, Math.PI / 2], [1, 1.35, 1]);
    return g;
  }
  // hai quai đeo: từ đỉnh cặp vòng qua vai xuống trước ngực
  for (const s of [-1, 1]) {
    const pts = [
      new THREE.Vector3(s * 0.16 * size, y + 0.28 * size, z + 0.12 * size),
      new THREE.Vector3(s * 0.26, Math.max(0.04, y + 0.36 * size), Math.min(-0.3, z * 0.55)),
      new THREE.Vector3(s * 0.32, 0.06, 0.05),
      new THREE.Vector3(s * 0.26, (chest[0] + 0.06) / 2 - 0.04, chest[1] - 0.08),
      new THREE.Vector3(s * 0.2, chest[0], chest[1]),
    ];
    add(inner, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.035, 8, false).scale(1, 1, 1), strapMat);
  }
  return g;
}

/* ---------------- Quà mốc đặc biệt ---------------- */

// Lông vũ: phiến thuôn dài theo +x (gốc ở 0), hơi cong, mỏng; dùng chung một geometry rồi thu phóng
const FEATHER = (() => {
  const g = new THREE.SphereGeometry(0.5, 20, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.5; // 0..1 dọc lông
    const y = p.getY(i) * (1.15 - 0.55 * x); // gốc rộng, chóp thuôn
    p.setXYZ(i, x, y, p.getZ(i) * 0.12 + 0.06 * x * x); // phiến mỏng, chóp hơi cong ra sau
  }
  g.computeVertexNormals();
  return g;
})();
const featherMat = (key, color, sheen) =>
  cached(`feather-${key}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 1, sheenColor: sheen, sheenRoughness: 0.4, clearcoat: 0.2 }));

// Đôi cánh thiên thần (quà cấp 25): mỗi cánh ba lớp lông vũ xếp hình quạt (lông phủ nhỏ tròn, lông thứ cấp, lông sơ cấp
// dài) trắng ngà ánh hồng phấn ở chóp, gốc cánh có trái tim vàng. Gắn sau lưng như balo: `fit` là số đo lưng của loài
// ({ y, z, size, tilt }), cánh vươn sang hai bên và chếch lên. Mỗi cánh nằm trong nhóm userData.flap để Pet.jsx vẫy nhẹ.
export function createWings(radius = 0.5, fit = {}) {
  const { y = -0.42, z = -0.62, size = 1, tilt = 0.12 } = fit;
  const [g, inner] = scaledGroup(radius);
  const root = new THREE.Group();
  root.position.set(0, y + 0.12 * size, z - 0.1 * size);
  root.rotation.x = tilt;
  root.scale.setScalar(size);
  inner.add(root);
  const white = featherMat('white', '#fffaf6', '#ffd6e6');
  const blush = featherMat('blush', '#ffe3ee', '#ffffff');
  const cream = featherMat('cream', '#fff3dc', '#ffe0b8');
  for (const s of [-1, 1]) {
    const flap = new THREE.Group();
    flap.position.set(s * 0.06, 0, 0);
    flap.userData.flap = s;
    root.add(flap);
    const wing = new THREE.Group();
    wing.rotation.set(0, s * -0.22, s * 0.5); // hơi cụp ra sau, xòe ngang và vểnh lên để ló ra hai bên vai
    wing.scale.set(s, 1, 1); // cánh trái lật gương
    flap.add(wing);
    // lông sơ cấp: dài, xòe từ chếch lên tới chếch xuống
    for (let i = 0; i < 6; i++) {
      const a = 0.75 - i * 0.28;
      add(wing, FEATHER, i % 2 ? blush : white, [0.12 + i * 0.015, 0.02 - i * 0.035, -0.02], [0, 0, a], [0.62 - i * 0.05, 0.16, 0.16]);
    }
    // lông thứ cấp: ngắn hơn, phủ lên gốc lông sơ cấp
    for (let i = 0; i < 5; i++) {
      add(wing, FEATHER, white, [0.06, 0.03 - i * 0.03, 0.02], [0, 0, 0.55 - i * 0.3], [0.4 - i * 0.03, 0.15, 0.15]);
    }
    // lông phủ: nhỏ, tròn, sát gốc
    for (let i = 0; i < 5; i++) {
      add(wing, FEATHER, cream, [0.02, 0.05 - i * 0.025, 0.05], [0, 0, 0.6 - i * 0.32], [0.2, 0.13, 0.14]);
    }
  }
  // trái tim vàng ở gốc cánh
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.05);
  heart.bezierCurveTo(-0.09, 0.01, -0.06, 0.08, 0, 0.04);
  heart.bezierCurveTo(0.06, 0.08, 0.09, 0.01, 0, -0.05);
  add(root, new THREE.ExtrudeGeometry(heart, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3 }), goldMat(), [0, 0.02, -0.03], [0, Math.PI, 0]);
  return g;
}

// Vầng hào quang (quà cấp 40): vòng vàng phát sáng nhẹ, lơ lửng nghiêng trên đỉnh đầu, quanh có bốn ngôi sao lấp lánh.
// Gốc ở tâm vòng; Pet.jsx đặt trên đầu bé.
export function createHalo() {
  const g = new THREE.Group();
  const glow = cached('halo-gold', () => new THREE.MeshStandardMaterial({ color: '#ffe27a', metalness: 0.8, roughness: 0.2, emissive: '#ffcf4a', emissiveIntensity: 0.55 }));
  add(g, new THREE.TorusGeometry(0.3, 0.04, 16, 64), glow, [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.3, 0.012, 8, 64), cached('halo-core', () => new THREE.MeshBasicMaterial({ color: '#fffbe6' })), [0, 0.03, 0], [Math.PI / 2, 0, 0]);
  const star = new THREE.OctahedronGeometry(0.045, 0);
  [0.4, 1.9, 3.3, 4.9].forEach((a, i) => add(g, star, glow, [Math.cos(a) * 0.38, 0.05 + (i % 2) * 0.06, Math.sin(a) * 0.38], [0, a, 0], [0.7, 1.4, 0.7]));
  return g;
}

// Vương miện vàng (quà cấp 20): vành vàng bóng có gờ tròn hai mép, năm chóp nhọn dạng lá (dẹt, gân giữa) mỗi chóp một
// viên ngọc trai, ngọc đỏ - xanh cắt giác xen giữa vành, lòng nhung đỏ phồng. Bán kính vành 0.5, đáy ở y = 0.
export function createCrown() {
  const g = new THREE.Group();
  const R = 0.5;
  const H = 0.26;
  const gold = cached('crown-gold', () => new THREE.MeshPhysicalMaterial({ color: '#f6c33a', metalness: 0.9, roughness: 0.2, clearcoat: 0.6, emissive: '#5a3a00', emissiveIntensity: 0.12, side: THREE.DoubleSide }));
  const velvet = cached('crown-velvet', () => new THREE.MeshPhysicalMaterial({ color: '#b3122f', roughness: 0.85, sheen: 1, sheenColor: '#ff6b8a' }));
  const pearl = cached('crown-pearl', () => new THREE.MeshPhysicalMaterial({ color: '#fff4dc', roughness: 0.15, clearcoat: 1, sheen: 0.6, sheenColor: '#ffd6e6' }));
  add(g, new THREE.CylinderGeometry(R, R * 0.96, H, 64, 1, true), gold, [0, H / 2, 0]);
  add(g, new THREE.SphereGeometry(R * 0.92, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), velvet, [0, H * 0.55, 0], [0, 0, 0], [1, 0.55, 1]);
  [0, H].forEach((y) => add(g, new THREE.TorusGeometry(R * 1.01, 0.03, 10, 64), gold, [0, y, 0], [Math.PI / 2, 0, 0]));
  // chóp nhọn hình lá: thân dẹt thuôn nhọn, uốn hơi ra ngoài theo vành
  const spike = deform(new THREE.ConeGeometry(0.13, 0.36, 4, 4).translate(0, 0.18, 0), (v) => {
    v.z *= 0.35; // dẹt theo bề dày vành
    v.z += (v.y / 0.36) ** 2 * 0.04; // ngả nhẹ ra ngoài
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    add(g, spike, gold, [x, H, z], [0, a, 0]);
    add(g, new THREE.SphereGeometry(0.055, 20, 14), pearl, [x * 1.04, H + 0.4, z * 1.04]);
    const b = a + Math.PI / 5;
    const gem = cached(`crown-gem-${i % 2}`, () => new THREE.MeshPhysicalMaterial({ color: i % 2 ? '#2f7bdc' : '#e0264b', roughness: 0.06, clearcoat: 1, metalness: 0.1 }));
    add(g, new THREE.OctahedronGeometry(0.06, 0), gem, [Math.sin(b) * R * 1.03, H / 2, Math.cos(b) * R * 1.03], [0, b, 0], [1, 1.25, 0.5]);
  }
  return g;
}

// Kính ngôi sao (quà cấp 30): hai gọng vàng hồng hình sao năm cánh bo tròn, tròng hồng trong suốt, sống mũi cong.
// Gốc ở giữa sống mũi, hai tròng cách nhau 0.54 (giống kính tròn), mặt trước +z.
function starShape(R, r, holeScale = 0) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rad = i % 2 ? r : R;
    pts.push(new THREE.Vector2(Math.cos(a) * rad, Math.sin(a) * rad));
  }
  const shape = new THREE.Shape(pts);
  if (holeScale) shape.holes.push(new THREE.Path(pts.map((p) => p.clone().multiplyScalar(holeScale)).reverse()));
  return shape;
}
export function createStarGlasses() {
  const g = new THREE.Group();
  const frame = cached('star-frame', () => new THREE.MeshPhysicalMaterial({ color: '#f7b2c4', metalness: 0.7, roughness: 0.25, clearcoat: 0.8 }));
  const lens = cached('star-lens', () => new THREE.MeshPhysicalMaterial({ color: '#ff7fae', roughness: 0.05, transparent: true, opacity: 0.45, clearcoat: 1 }));
  const rim = new THREE.ExtrudeGeometry(starShape(0.19, 0.095, 0.78), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 4 });
  const glass = new THREE.ShapeGeometry(starShape(0.16, 0.08));
  for (const s of [-1, 1]) {
    add(g, rim, frame, [0.27 * s, 0, -0.015], [0, 0, s * 0.12]);
    add(g, glass, lens, [0.27 * s, 0, 0.004], [0, 0, s * 0.12]);
  }
  add(g, new THREE.TorusGeometry(0.07, 0.016, 8, 16, Math.PI), frame, [0, 0.02, 0.005]);
  return g;
}

// Vòng hoa cầu vồng (quà cấp 50): vòng dây xanh quấn lá, gắn mười bông hoa năm cánh đủ màu cầu vồng pastel, nhụy vàng.
// Bán kính vòng 0.5, nằm ngang ở y = 0 (đội lên đỉnh đầu).
// bloom: cỡ hoa (icon phóng to để nhìn rõ ở khung nhỏ)
export function createFlowerCrown(bloom = 1) {
  const g = new THREE.Group();
  const vine = cached('wreath-vine', () => new THREE.MeshStandardMaterial({ color: '#5f9a45', roughness: 0.7 }));
  const leafMat = cached('wreath-leaf', () => new THREE.MeshPhysicalMaterial({ color: '#6fb552', roughness: 0.5, sheen: 0.5, side: THREE.DoubleSide }));
  const heart = cached('wreath-center', () => new THREE.MeshPhysicalMaterial({ color: '#ffd23a', roughness: 0.4, clearcoat: 0.5 }));
  add(g, new THREE.TorusGeometry(0.5, 0.028, 10, 64), vine, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const petal = new THREE.SphereGeometry(0.5, 14, 10);
  const leaf = deform(new THREE.SphereGeometry(0.5, 12, 8), (v) => {
    v.x *= 0.12 * (1 - Math.abs(v.y) * 0.6);
    v.z *= 0.025;
    v.y *= 0.22;
  });
  const colors = ['#ff8fa3', '#ffb86b', '#ffe66b', '#8fe388', '#7fc8f8', '#9fa8ff', '#d39ddb', '#ff9fd0', '#ffd08a', '#a6e3ff'];
  colors.forEach((c, i) => {
    const a = (i / colors.length) * Math.PI * 2;
    const f = new THREE.Group();
    f.position.set(Math.sin(a) * 0.5, 0.05, Math.cos(a) * 0.5);
    f.rotation.set(-0.35, a, 0); // hoa ngửa ra ngoài và hơi lên
    g.add(f);
    const mat = cached(`wreath-petal-${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, sheen: 0.8, sheenColor: '#ffffff' }));
    const s = (i % 2 ? 1.35 : 1.6) * bloom;
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2;
      add(f, petal, mat, [Math.cos(b) * 0.055 * s, Math.sin(b) * 0.055 * s, 0], [0, 0, b - Math.PI / 2], [0.07 * s, 0.1 * s, 0.025]);
    }
    add(f, new THREE.SphereGeometry(0.03 * s, 10, 8), heart, [0, 0, 0.012]);
    // đôi lá giữa hai bông
    const la = a + Math.PI / colors.length;
    add(g, leaf, leafMat, [Math.sin(la) * 0.52, 0.0, Math.cos(la) * 0.52], [0, la + Math.PI / 2, 0.9]);
  });
  return g;
}
