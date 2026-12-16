import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createBackpack, createBellCollar, createBow, createCrown, createFlowerCrown, createHalo, createStarGlasses, createPoncho, createWings } from '../three/accessories3d.js';
import { createLotus } from '../three/flora.js';
import { DECOR_MODELS } from '../three/gardenDecor.js';

/*
 * Bộ mô hình 3D "đất sét bóng" cho icon của hệ thống (Xưởng Icon, xem icon-studio.html).
 * Mỗi icon là một hàm trả về THREE.Group.
 * Tên khóa = items.model_key (vật phẩm) hoặc ui_* (nút giao diện) = tên file ảnh trong public/icons/<khóa>@<cỡ>.webp.
 * Thêm/sửa icon: sửa ICONS, mở /icon-studio.html để xem, chạy `python scripts/export-icons.py` để xuất lại ảnh,
 * và thêm khóa mới vào ICON_IMAGES trong src/data/itemIcons.js.
 */

/* ---------------- Vật liệu & tiện ích ---------------- */
let _noise = null;
function noiseTex() {
  if (_noise) return _noise;
  const S = 128;
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const v = 120 + Math.random() * 135;
    d.set([v, v, v, 255], i * 4);
  }
  _noise = new THREE.DataTexture(d, S, S);
  _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping;
  _noise.repeat.set(6, 6);
  _noise.magFilter = THREE.LinearFilter;
  _noise.needsUpdate = true;
  return _noise;
}
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// Chất liệu "đất sét bóng": mịn, bóng nhẹ, màu tươi (tăng độ bão hoà một chút)
function plush(color, o = {}) {
  const c = new THREE.Color(color);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 1.2), hsl.l * 0.97);
  // eslint-disable-next-line no-unused-vars
  const { bumpScale, sheen, sheenColor, sheenRoughness, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, ...rest });
  if (rest.bumpMap) m.bumpScale = (bumpScale ?? 1) * 0.5; // chỉ giữ vân có chủ đích (len, gân xương rồng)
  return m;
}
function glossy(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.25, ...o });
}
function metal(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), metalness: 0.85, roughness: 0.3, clearcoat: 0.5, ...o });
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sph = (r, w = 48, h = 32) => new THREE.SphereGeometry(r, w, h);
function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scl);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function deform(geo, fn) {
  const p = geo.attributes.position;
  const v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function tube(parent, pts, r, mat, segs = 48, radial = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, r, radial, false), mat);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  // bo tròn hai đầu ống
  for (const t of [0, 1]) add(parent, sph(r, 16, 12), mat, curve.getPoint(t).toArray());
  return m;
}
// Lá hình giọt dài, nhọn hai đầu, hơi cong
function leafGeo(len = 0.5, wid = 0.2, thick = 0.05, curl = 0.08) {
  return deform(sph(0.5, 32, 20), (v) => {
    const t = v.y + 0.5; // 0..1 dọc lá
    const w = Math.sin(Math.PI * Math.pow(t, 0.85));
    v.x *= wid * 2 * w;
    v.z *= thick * 2 * w;
    v.z += curl * (v.x / wid) ** 2;
    v.y *= len;
  });
}
// Số ngẫu nhiên cố định để mỗi lần xuất icon giống hệt nhau
const rand = (() => {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
})();

/* ---------------- Ô luống đất dùng chung cho hạt giống (giống ô trồng trong khu vườn) ---------------- */
// Ô cỏ bo góc, trên mặt là luống đất xới có 4 rãnh nhấp nhô, vài viên đất và túm cỏ ở mép. Trả về độ cao mặt luống.
function bed(root) {
  // đế thu nhỏ để cây là nhân vật chính của icon
  const BED = 0.72;
  const g = new THREE.Group();
  g.scale.setScalar(BED);
  root.add(g);
  const grass = plush('#7cc95a', { roughness: 0.7 });
  add(g, new RoundedBoxGeometry(1.5, 0.22, 1.5, 4, 0.08), grass, [0, 0.11, 0]);
  // mép cỏ gồ ghề: các khối cầu dẹt quanh viền
  const tuft = plush('#5fb247', { roughness: 0.75 });
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const side = Math.floor(t * 4);
    const u = (t * 4 - side) * 1.4 - 0.7;
    const [x, z] = [[u, -0.72], [0.72, u], [-u, 0.72], [-0.72, -u]][side];
    add(g, sph(0.07 + rand() * 0.04, 12, 8), tuft, [x, 0.22, z], [0, 0, 0], [1.2, 0.55, 1.2]);
  }
  const soil = plush('#7a4e2f', { roughness: 0.95 });
  add(g, new RoundedBoxGeometry(1.22, 0.12, 1.22, 4, 0.05), soil, [0, 0.24, 0]);
  const ridge = plush('#93603a', { roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const x = -0.45 + i * 0.3;
    add(g, new THREE.CapsuleGeometry(0.09, 0.95, 8, 16), ridge, [x, 0.3, 0], [Math.PI / 2, 0, 0], [1, 1, 0.62]);
  }
  const clod = plush('#5e3a22');
  for (let i = 0; i < 7; i++) add(g, new THREE.DodecahedronGeometry(0.035 + rand() * 0.02), clod, [(rand() - 0.5) * 1.05, 0.35, (rand() - 0.5) * 1.05]);
  // vài túm cỏ non trên mép ô
  const blade = plush('#4fa83e');
  [[-0.66, 0.6], [0.62, -0.64], [0.66, 0.5]].forEach(([x, z]) => {
    for (let k = 0; k < 3; k++) add(g, new THREE.ConeGeometry(0.025, 0.2, 6), blade, [x + (k - 1) * 0.04, 0.32, z], [(k - 1) * 0.3, 0, (k - 1) * 0.35]);
  });
  return 0.36 * BED; // mặt luống
}
function trunk(g, pts, r = 0.05) {
  tube(g, pts, r, plush('#8a5a3b'));
}

// Bông tulip: 2 lớp cánh (mỗi lớp 3 cánh nhọn, lớp trong xoay 60°), màu chuyển từ gốc lên mép cánh
function tulipCup(base, tip) {
  const g = new THREE.Group();
  const ctrl = [
    [0.0, 0.0],
    [0.13, 0.03],
    [0.23, 0.12],
    [0.28, 0.25],
    [0.28, 0.38],
    [0.25, 0.48],
  ];
  const prof = new THREE.SplineCurve(ctrl.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(28);
  const cA = new THREE.Color(base);
  const cB = new THREE.Color(tip);
  const sm = (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  };
  for (const [inner, rot, sc] of [
    [false, 0, 1],
    [true, Math.PI / 3, 0.92],
  ]) {
    const geo = new THREE.LatheGeometry(prof, 72);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const a = Math.atan2(x, z);
      const t = y / 0.48;
      const lobe = Math.pow(Math.max(0, Math.cos(3 * a)), 1.5);
      const up = sm(0.45, 1, t);
      y += up * (0.15 * lobe - 0.06 * (1 - lobe));
      const k = 1 + 0.08 * up * lobe;
      x *= k;
      z *= k;
      p.setXYZ(i, x, y, z);
      const c = cA.clone().lerp(cB, sm(0.15, 1.05, t));
      if (inner) c.multiplyScalar(0.92);
      c.toArray(col, i * 3);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    add(g, geo, plush('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), [0, 0, 0], [0, rot, 0], [sc, sc * 1.05, sc]);
  }
  return g;
}

/* ---------------- Các icon ---------------- */
export const ICONS = {
  // Táo đỏ / Cho ăn
  food_apple() {
    const g = new THREE.Group();
    add(
      g,
      deform(sph(0.7, 64, 48), (v) => {
        const r = Math.hypot(v.x, v.z) / 0.7;
        v.y -= Math.sign(v.y) * 0.18 * Math.exp(-(r * r) / 0.06);
        const k = 1 + 0.08 * (v.y / 0.7);
        v.x *= k;
        v.z *= k;
      }),
      glossy('#e3433b', { clearcoat: 0.6, roughness: 0.45, sheen: 0.4, sheenColor: new THREE.Color('#ff9a8a') }),
    );
    tube(g, [[0, 0.48, 0], [0.03, 0.72, 0], [0.09, 0.86, 0.02]], 0.04, plush('#6b4228'));
    add(g, leafGeo(0.42, 0.13, 0.04, 0.05), plush('#69bd4a'), [0.22, 0.78, 0.04], [0.3, 0.2, -1.05]);
    return g;
  },

  // Bánh quy hạt: hai chiếc dày (chiếc trước có vết cắn), sô-cô-la và hạt nổi trên mặt, vụn bánh rơi
  food_cookie() {
    const g = new THREE.Group();
    g.rotation.x = 0.42;
    const cookie = (bite) =>
      deform(sph(0.8, 72, 40), (v) => {
        const a = Math.atan2(v.z, v.x);
        const k = 1 + 0.035 * Math.sin(5 * a) + 0.02 * Math.sin(11 * a + 1);
        v.x *= k;
        v.z *= k;
        v.y *= 0.42;
        v.y += 0.03 * Math.sin(v.x * 9) * Math.sin(v.z * 8); // mặt bánh sần
        if (bite) {
          // vết cắn hình vòng cung ở mép phải trước
          const cx = 0.78;
          const cz = 0.38;
          const d = Math.hypot(v.x - cx, v.z - cz);
          if (d < 0.34) {
            const push = (0.34 - d) * 1.05;
            const nx = (v.x - cx) / (d || 1);
            const nz = (v.z - cz) / (d || 1);
            v.x -= nx * push;
            v.z -= nz * push;
          }
        }
      });
    const dough = plush('#d9974f', { roughness: 0.8 });
    const back = new THREE.Group();
    back.position.set(-0.35, -0.18, -0.45);
    back.rotation.set(-0.25, 0.6, 0.15);
    add(back, cookie(false), plush('#c98642', { roughness: 0.85 }));
    g.add(back);
    add(g, cookie(true), dough);
    const chip = glossy('#3f2418', { roughness: 0.4 });
    const nut = plush('#f3dca6');
    const spots = [[0.1, 0.05], [-0.35, 0.2], [0.35, -0.3], [-0.2, -0.42], [0.25, 0.35], [-0.52, -0.1], [0.05, -0.6], [-0.15, 0.52], [-0.45, 0.42], [0.5, -0.05]];
    spots.forEach(([x, z], i) => {
      const y = 0.34 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 0.64));
      if (i % 3 === 2) add(g, sph(0.12, 24, 16), nut, [x, y + 0.02, z], [0, rand() * 3, 0.2], [1, 0.45, 0.62]);
      else add(g, new THREE.ConeGeometry(0.09, 0.12, 16), chip, [x, y + 0.04, z], [0, rand() * 3, 0]);
    });
    const crumb = plush('#d9974f');
    [[0.98, -0.2, 0.62], [1.05, -0.24, 0.35], [0.9, -0.26, 0.82], [1.15, -0.27, 0.6]].forEach(([x, y, z]) => add(g, new THREE.DodecahedronGeometry(0.05 + rand() * 0.03), crumb, [x, y, z]));
    return g;
  },

  /* ---- Thức ăn riêng từng loài ---- */
  // Cà rốt (Thỏ): củ cam thuôn có vân ngang, chùm lá xanh xòe trên đầu, củ thứ hai nằm sau
  food_carrot() {
    const g = new THREE.Group();
    const carrot = (len) => {
      const c = new THREE.Group();
      add(
        c,
        deform(new THREE.CylinderGeometry(0.22, 0.02, len, 32, 24), (v) => {
          const t = (v.y + len / 2) / len; // 0 đáy nhọn -> 1 đầu to
          const ring = 1 + 0.06 * Math.sin(t * 38) * t;
          v.x *= ring;
          v.z *= ring;
        }),
        plush('#ff8a2a', { roughness: 0.5 }),
      );
      add(c, sph(0.22, 32, 16), plush('#ff8a2a', { roughness: 0.5 }), [0, len / 2, 0], [0, 0, 0], [1, 0.5, 1]);
      const leaf = leafGeo(0.42, 0.07, 0.03, 0.04);
      [-0.5, -0.15, 0.2, 0.55].forEach((a, i) => add(c, leaf, plush(i % 2 ? '#5fb54a' : '#4a9a3a'), [Math.sin(a) * 0.04, len / 2 + 0.22, Math.cos(a) * 0.04], [0.25 * Math.cos(a * 3), 0, a * 0.9]));
      return c;
    };
    const front = carrot(1.1);
    front.rotation.set(0.25, 0, -0.55);
    g.add(front);
    const back = carrot(0.9);
    back.position.set(-0.32, 0.05, -0.35);
    back.rotation.set(0.1, 0.4, -0.25);
    g.add(back);
    return g;
  },
  // Xương gặm (Cún): xương sữa kem bóng, hai đầu tròn kép, buộc nơ đỏ giữa thân
  food_bone() {
    const g = new THREE.Group();
    g.rotation.set(0.5, 0.25, 0.45);
    const bone = plush('#f6ead2', { roughness: 0.45, clearcoat: 0.5 });
    add(g, new THREE.CapsuleGeometry(0.17, 1.0, 12, 24), bone, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (const x of [-0.62, 0.62]) for (const z of [-0.15, 0.15]) add(g, sph(0.24, 32, 24), bone, [x, 0, z]);
    const red = plush('#e0353d', { roughness: 0.4, clearcoat: 0.6 });
    add(g, new THREE.TorusGeometry(0.19, 0.045, 12, 32), red, [0, 0, 0], [0, Math.PI / 2, 0]);
    for (const s of [-1, 1]) add(g, sph(0.12, 20, 14), red, [0, 0.2, s * 0.12], [0, 0, 0], [0.5, 0.8, 1.2]);
    return g;
  },
  // Hạt hướng dương (Hamster): túi giấy kraft mở miệng đầy hạt sọc đen trắng, vài hạt rơi ra ngoài
  food_seeds() {
    const g = new THREE.Group();
    g.rotation.set(0.25, -0.35, 0);
    const kraft = plush('#c99a62', { roughness: 0.85 });
    add(g, deform(new RoundedBoxGeometry(0.9, 1.0, 0.6, 6, 0.1), (v) => {
      if (v.y > 0.3) {
        v.x *= 1 + (v.y - 0.3) * 0.35; // miệng túi loe
        v.z *= 1 + (v.y - 0.3) * 0.35;
      }
    }), kraft, [0, -0.15, 0]);
    add(g, new THREE.TorusGeometry(0.42, 0.05, 8, 32), plush('#b5854f'), [0, 0.38, 0], [Math.PI / 2, 0, 0], [1.05, 0.72, 1]);
    // nhãn hoa hướng dương trên túi
    add(g, new THREE.CircleGeometry(0.16, 24), plush('#ffd23a'), [0, -0.15, 0.31]);
    add(g, new THREE.CircleGeometry(0.07, 20), plush('#6b4228'), [0, -0.15, 0.315]);
    const seedGeo = deform(sph(0.5, 16, 12), (v) => {
      v.x *= 0.13;
      v.y *= 0.24;
      v.z *= 0.06;
      if (v.y > 0) {
        v.x *= 1 - v.y * 1.2;
      }
    });
    const tex = canvasTex(64, 64, (c, w, h) => {
      c.fillStyle = '#2b2522';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ece6d6';
      for (let i = 0; i < 4; i++) c.fillRect(i * (w / 4) + 4, 0, 5, h);
    });
    const seedMat = plush('#ffffff', { map: tex });
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.36;
      add(g, seedGeo, seedMat, [Math.cos(a) * r, 0.38 + rand() * 0.08, Math.sin(a) * r * 0.65], [rand() * 3, rand() * 3, rand() * 3]);
    }
    [[0.62, -0.62, 0.35, 0.4], [0.42, -0.64, 0.55, 2.1], [-0.55, -0.63, 0.45, 1.2]].forEach(([x, y, z, a]) => add(g, seedGeo, seedMat, [x, y, z], [Math.PI / 2, a, 0]));
    return g;
  },
  // Cá nướng (Mèo): cá vàng ruộm có vệt nướng, mắt tròn, vây đuôi chữ V, nằm trên đĩa nhỏ kèm lát chanh
  food_fish() {
    const g = new THREE.Group();
    g.rotation.set(0.6, 0.2, 0);
    add(g, new THREE.CylinderGeometry(0.95, 0.75, 0.08, 64), glossy('#eef4fb', { roughness: 0.2 }), [0, -0.22, 0]);
    const fish = new THREE.Group();
    fish.rotation.set(0, 0.25, 0);
    g.add(fish);
    const grill = canvasTex(128, 64, (c, w, h) => {
      const grd = c.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#c8742a');
      grd.addColorStop(1, '#f2b45a');
      c.fillStyle = grd;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#6b3414';
      c.lineWidth = 5;
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(18 + i * 22, 6);
        c.lineTo(8 + i * 22, h - 6);
        c.stroke();
      }
    });
    add(fish, sph(0.5, 48, 24), plush('#ffffff', { map: grill, roughness: 0.4, clearcoat: 0.6 }), [0, 0, 0], [0, 0, 0], [1.25, 0.42, 0.55]);
    const tail = new THREE.Shape();
    tail.moveTo(0, 0);
    tail.lineTo(0.32, 0.26);
    tail.quadraticCurveTo(0.24, 0, 0.32, -0.26);
    tail.lineTo(0, 0);
    add(fish, new THREE.ExtrudeGeometry(tail, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), plush('#d98a36'), [0.58, 0, -0.025]);
    add(fish, sph(0.06, 16, 12), plush('#ffffff'), [-0.45, 0.06, 0.16]);
    add(fish, sph(0.035, 12, 10), plush('#1f1a1a'), [-0.47, 0.06, 0.2]);
    add(fish, new THREE.ConeGeometry(0.1, 0.2, 3), plush('#d98a36'), [0.05, 0.22, 0], [0, 0, -0.3], [1, 1, 0.3]);
    const lemon = new THREE.Group();
    lemon.position.set(0.55, -0.12, 0.45);
    lemon.rotation.set(1.2, 0, 0.3);
    g.add(lemon);
    add(lemon, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), plush('#ffe066'));
    add(lemon, new THREE.CylinderGeometry(0.17, 0.17, 0.052, 32), plush('#fff3a6'));
    return g;
  },

  // Bữa tiệc lớn: đĩa đầy đồ ăn
  food_feast() {
    const g = new THREE.Group();
    g.rotation.x = 0.65;
    const prof = [[0, 0], [0.75, 0], [1.05, 0.12], [1.12, 0.17], [1.06, 0.16], [0.78, 0.06], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(prof, 64), glossy('#f5f1e8', { roughness: 0.25 }));
    add(g, sph(0.4, 40, 28), plush('#fbf6ec'), [-0.32, 0.12, 0.05], [0, 0, 0], [1, 0.72, 1]); // cơm
    const sesame = plush('#2b2522');
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 0.26;
      add(g, sph(0.018, 8, 6), sesame, [-0.32 + Math.cos(a) * r, 0.36 - r * 0.35, 0.05 + Math.sin(a) * r], [0, a, 0], [1.6, 0.6, 1]);
    }
    // lá xà lách gợn sóng lót dưới đùi gà
    add(
      g,
      deform(new THREE.SphereGeometry(0.45, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), (v) => {
        const a = Math.atan2(v.z, v.x);
        v.y = v.y * 0.25 + 0.04 * Math.sin(a * 9);
      }),
      plush('#7ccf54'),
      [0.25, 0.08, -0.12],
    );
    const meat = new THREE.Group();
    meat.position.set(0.25, 0.3, -0.12);
    meat.rotation.set(0, 0.3, 0.45);
    g.add(meat);
    add(meat, sph(0.32, 40, 28), glossy('#c0692e', { roughness: 0.3, clearcoat: 0.9, sheen: 0.5, sheenColor: new THREE.Color('#ffb36a') }), [0, 0, 0], [0, 0, 0], [1.3, 0.92, 0.92]);
    add(meat, new THREE.CylinderGeometry(0.065, 0.065, 0.42, 16), plush('#fbf1dd'), [-0.55, 0, 0], [0, 0, Math.PI / 2]);
    add(meat, sph(0.085), plush('#fbf1dd'), [-0.78, 0.05, 0]);
    add(meat, sph(0.085), plush('#fbf1dd'), [-0.78, -0.06, 0]);
    add(g, sph(0.16), glossy('#e8423a'), [0.05, 0.16, 0.55]); // cà chua
    add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), plush('#4f9a3a'), [0.05, 0.31, 0.55]);
    const broc = plush('#4f9a3a');
    add(g, new THREE.CylinderGeometry(0.06, 0.08, 0.2, 12), plush('#8cc86a'), [0.6, 0.15, 0.35]);
    [
      [0.6, 0.32, 0.35, 0.13],
      [0.5, 0.28, 0.4, 0.1],
      [0.7, 0.28, 0.38, 0.1],
      [0.6, 0.29, 0.25, 0.1],
    ].forEach(([x, y, z, r]) => add(g, sph(r, 24, 16), broc, [x, y, z]));
    // ba làn khói nóng uốn lượn bốc lên
    const steam = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, transparent: true, opacity: 0.75, clearcoat: 1 });
    [-0.3, 0.05, 0.35].forEach((x, i) => {
      const pts = [];
      for (let k = 0; k <= 8; k++) pts.push([x + Math.sin(k * 0.9 + i) * 0.08, 0.45 + k * 0.09, -0.15 - k * 0.04]);
      tube(g, pts, 0.028 - i * 0.003, steam, 32, 10);
    });
    return g;
  },

  // Khăn choàng len sọc (chưa có vật phẩm trong CSDL, để dành)
  // Khăn choàng len: vòng quấn cổ dày đan gân (bump), sọc đỏ - kem - đỏ đậm, hai đuôi buông chéo nhau có tua rua bông,
  // miếng vá len hình trái tim, nếp gấp chỗ thắt
  acc_scarf() {
    const g = new THREE.Group();
    // vân đan: các mắt len hình chữ V xếp hàng (bump map xám)
    const knit = canvasTex(
      128,
      128,
      (c, w, h) => {
        c.fillStyle = '#6a6a6a';
        c.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 10)
          for (let x = 0; x < w; x += 12) {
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
    const stripeTex = (vertical, repeat) => {
      const t = canvasTex(256, 256, (c, w, h) => {
        const cols = ['#d93a3a', '#d93a3a', '#fbeedd', '#fbeedd', '#a8232b', '#fbeedd'];
        for (let i = 0; i < 12; i++) {
          c.fillStyle = cols[i % cols.length];
          if (vertical) c.fillRect((i * w) / 12, 0, w / 12 + 1, h);
          else c.fillRect(0, (i * h) / 12, w, h / 12 + 1);
        }
      });
      t.repeat.set(...repeat);
      return t;
    };
    knit.repeat.set(14, 4);
    const loopMat = plush('#ffffff', { map: stripeTex(true, [2, 1]), bumpMap: knit, bumpScale: 2.2, roughness: 0.85 });
    const knitTail = knit.clone();
    knitTail.repeat.set(4, 9);
    knitTail.needsUpdate = true;
    const tailMat = plush('#ffffff', { map: stripeTex(false, [1, 1]), bumpMap: knitTail, bumpScale: 2.2, roughness: 0.85 });

    // vòng quấn: ống tròn dày, hơi dẹt, nghiêng về phía trước; thêm vòng thứ hai lệch cho cảm giác quấn hai vòng
    add(g, new THREE.TorusGeometry(0.52, 0.2, 40, 96), loopMat, [0, 0.55, 0], [Math.PI / 2 - 0.32, 0, 0], [1, 1, 0.78]);
    add(g, new THREE.TorusGeometry(0.47, 0.16, 32, 96), loopMat, [0.03, 0.73, -0.04], [Math.PI / 2 - 0.25, 0.12, 0.08], [1, 1, 0.7]);
    // nút thắt phía trước
    add(g, sph(0.2, 40, 28), loopMat, [0.16, 0.42, 0.46], [0.4, 0.3, 0.2], [1.05, 0.85, 0.75]);

    // hai đuôi khăn buông xuống, cong nhẹ, chéo nhau; cuối đuôi là tua rua bông
    const fringe = plush('#d93a3a', { roughness: 0.95 });
    const fringeCream = plush('#fbeedd', { roughness: 0.95 });
    for (const [x, z, ry, rz, len, curl] of [
      [0.08, 0.5, -0.25, -0.1, 1.0, 0.18],
      [0.36, 0.46, 0.35, 0.32, 0.82, -0.12],
    ]) {
      const t = new THREE.Group();
      t.position.set(x, 0.42, z);
      t.rotation.set(0.12, ry, rz);
      g.add(t);
      const tail = deform(new RoundedBoxGeometry(0.36, len, 0.11, 6, 0.05).translate(0, -len / 2, 0), (v) => {
        const k = -v.y / len; // 0 ở gốc, 1 ở cuối
        v.z += Math.sin(k * Math.PI) * curl; // cong như vải rủ
        v.x *= 1 + k * 0.12; // loe nhẹ phía dưới
      });
      tail.computeVertexNormals();
      add(t, tail, tailMat);
      // tua rua: 7 sợi, mỗi sợi một chùm cầu nhỏ ở đầu
      for (let i = 0; i < 7; i++) {
        const fx = -0.16 + i * 0.053;
        const flen = 0.13 + (i % 3) * 0.025;
        const m = i % 2 ? fringeCream : fringe;
        add(t, new THREE.CylinderGeometry(0.014, 0.02, flen, 8), m, [fx, -len - flen / 2 + 0.01, 0], [0, 0, (i - 3) * 0.04]);
        add(t, sph(0.03, 12, 10), m, [fx + (i - 3) * 0.004, -len - flen, 0]);
      }
    }
    // miếng vá trái tim len ở đuôi dài
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.07);
    heart.bezierCurveTo(-0.1, 0, -0.085, 0.08, -0.04, 0.08);
    heart.bezierCurveTo(-0.015, 0.08, 0, 0.06, 0, 0.045);
    heart.bezierCurveTo(0, 0.06, 0.015, 0.08, 0.04, 0.08);
    heart.bezierCurveTo(0.085, 0.08, 0.1, 0, 0, -0.07);
    const patch = new THREE.ExtrudeGeometry(heart, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 4, curveSegments: 24 });
    const tp = new THREE.Group();
    tp.position.set(0.08, 0.42, 0.5);
    tp.rotation.set(0.12, -0.25, -0.1);
    g.add(tp);
    add(tp, patch, plush('#ff8fb0', { bumpMap: knit, bumpScale: 1.5 }), [0, -0.62, 0.075]);
    return g;
  },

  // Nơ đỏ
  // Quần áo thú cưng: dựng đúng mô hình thú cưng mặc (three/accessories3d.js), xoay nghiêng cho thấy rõ chi tiết
  acc_bell() {
    const o = createBellCollar(0.5);
    o.rotation.set(0.5, 0.25, 0);
    return o;
  },
  acc_poncho() {
    const o = createPoncho(0.5);
    o.rotation.set(0.45, 0.4, 0);
    return o;
  },
  acc_backpack() {
    const o = createBackpack(0.5, { y: 0, z: 0, size: 1.5, tilt: 0, straps: false });
    o.rotation.set(0.25, Math.PI - 0.45, 0); // quay mặt cặp (nắp, túi hoa) ra trước, nghiêng thấy quai sau lưng
    return o;
  },

  acc_bow() {
    // dùng đúng mô hình nơ thú cưng đeo (three/accessories3d.js)
    return createBow('#e0353d');
  },

  // Mũ len có quả bông
  acc_beanie() {
    const g = new THREE.Group();
    g.rotation.z = 0.12;
    const rib = canvasTex(
      128,
      32,
      (c, w, h) => {
        for (let x = 0; x < w; x += 8) {
          const grd = c.createLinearGradient(x, 0, x + 8, 0);
          grd.addColorStop(0, '#555');
          grd.addColorStop(0.5, '#eee');
          grd.addColorStop(1, '#555');
          c.fillStyle = grd;
          c.fillRect(x, 0, 8, h);
        }
      },
      false,
    );
    rib.repeat.set(4, 1);
    add(g, new THREE.SphereGeometry(0.74, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), plush('#3b76e6', { bumpMap: rib, bumpScale: 1.6 }), [0, 0.05, 0], [0, 0, 0], [1, 1.08, 1]);
    const cuffRib = rib.clone();
    cuffRib.repeat.set(12, 1);
    cuffRib.needsUpdate = true;
    add(g, new THREE.TorusGeometry(0.74, 0.17, 24, 80), plush('#2a5cc8', { bumpMap: cuffRib, bumpScale: 1.6 }), [0, 0.05, 0], [Math.PI / 2, 0, 0], [1, 1, 1.15]);
    add(g, sph(0.27, 40, 28), plush('#f6eddc'), [0, 0.88, 0]);
    return g;
  },

  // Kính tròn
  acc_glasses() {
    const g = new THREE.Group();
    g.rotation.y = -0.4;
    const frame = glossy('#c47f43', { roughness: 0.3 });
    const lens = new THREE.MeshPhysicalMaterial({ color: '#cdeeff', roughness: 0.05, transparent: true, opacity: 0.42, clearcoat: 1, depthWrite: false });
    for (const s of [-1, 1]) {
      add(g, new THREE.TorusGeometry(0.4, 0.075, 24, 64), frame, [s * 0.5, 0, 0]);
      add(g, new THREE.CylinderGeometry(0.4, 0.4, 0.03, 48), lens, [s * 0.5, 0, 0], [Math.PI / 2, 0, 0]);
      tube(g, [[s * 0.88, 0.08, 0], [s * 0.95, 0.08, -0.35], [s * 0.96, 0.06, -0.8], [s * 0.94, -0.06, -0.95]], 0.045, frame);
    }
    tube(g, [[-0.12, 0.1, 0], [0, 0.18, 0.04], [0.12, 0.1, 0]], 0.05, frame);
    return g;
  },

  /* ----- Hạt giống: cây con trong chậu ----- */
  seed_sunflower() {
    const g = new THREE.Group();
    const y0 = bed(g);
    const stem = plush('#5aa548');
    tube(g, [[0, y0, 0], [0.04, y0 + 0.5, 0.02], [0, y0 + 0.95, 0.08]], 0.055, stem);
    add(g, leafGeo(0.38, 0.14), stem, [-0.2, y0 + 0.4, 0.05], [0, 0, 1.0]);
    add(g, leafGeo(0.34, 0.13), stem, [0.2, y0 + 0.6, 0.05], [0, 0, -1.0]);
    const head = new THREE.Group();
    head.position.set(0, y0 + 1.05, 0.12);
    head.rotation.x = -0.2;
    g.add(head);
    add(head, sph(0.22, 40, 28), plush('#6b3e1f'), [0, 0, 0.02], [0, 0, 0], [1, 1, 0.4]);
    const petal = plush('#ffc928');
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 14; i++) {
        const a = ((i + ring * 0.5) / 14) * Math.PI * 2;
        add(head, sph(0.5, 20, 14), petal, [Math.cos(a) * 0.32, Math.sin(a) * 0.32, -0.02 - ring * 0.03], [0, 0, a - Math.PI / 2], [0.13, 0.36, 0.05]);
      }
    return g;
  },
  // 3 bông tulip nhiều màu: hồng ở giữa, vàng và đỏ cam hai bên
  seed_tulip(colors = [['#ef4f86', '#ffb6cd'], ['#f5a623', '#ffe37a'], ['#e5433a', '#ff9a72']]) {
    const g = new THREE.Group();
    const y0 = bed(g);
    const green = plush('#5aa548');
    const flowers = [
      [0, 1.0, 0.02, 0, 1.0, ...colors[0]],
      [-0.24, 0.78, 0.06, 0.32, 0.8, ...colors[1]],
      [0.25, 0.72, 0.1, -0.34, 0.78, ...colors[2]],
    ];
    for (const [x, h, z, lean, s, c1, c2] of flowers) {
      tube(g, [[x * 0.25, y0, 0], [x * 0.75, y0 + h * 0.55, z * 0.6], [x, y0 + h, z]], 0.034, green);
      const cup = tulipCup(c1, c2);
      cup.position.set(x, y0 + h - 0.03, z);
      cup.rotation.set(0.12, 0, lean * 0.6);
      cup.scale.setScalar(s);
      g.add(cup);
    }
    const leaf = leafGeo(0.64, 0.17, 0.035, 0.14);
    [
      [-0.14, 0.27, 0.14, 0.2, 0.55],
      [0.15, 0.25, 0.14, 0.2, -0.55],
      [-0.04, 0.27, -0.12, -0.35, 0.25],
      [0.06, 0.22, 0.2, 0.45, -0.12],
    ].forEach(([x, y, z, rx, rz]) => add(g, leaf, green, [x, y0 + y, z], [rx, 0, rz]));
    return g;
  },
  seed_cactus() {
    const g = new THREE.Group();
    const y0 = bed(g);
    const ribs = canvasTex(
      128,
      32,
      (c, w, h) => {
        for (let x = 0; x < w; x += 16) {
          const grd = c.createLinearGradient(x, 0, x + 16, 0);
          grd.addColorStop(0, '#666');
          grd.addColorStop(0.5, '#eee');
          grd.addColorStop(1, '#666');
          c.fillStyle = grd;
          c.fillRect(x, 0, 16, h);
        }
      },
      false,
    );
    const green = plush('#5fae5a', { bumpMap: ribs, bumpScale: 2 });
    add(g, new THREE.CapsuleGeometry(0.25, 0.55, 12, 32), green, [0, y0 + 0.5, 0]);
    for (const [s, h, len] of [
      [-1, 0.42, 0.18],
      [1, 0.58, 0.14],
    ]) {
      add(g, new THREE.CapsuleGeometry(0.1, 0.16, 8, 20), green, [s * 0.3, y0 + h, 0], [0, 0, Math.PI / 2]);
      add(g, new THREE.CapsuleGeometry(0.1, len, 8, 20), green, [s * 0.4, y0 + h + len / 2 + 0.05, 0]);
    }
    const spine = plush('#fffaf0');
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 1.2 - 0.6;
      const y = y0 + 0.25 + rand() * 0.6;
      add(g, sph(0.018, 8, 6), spine, [Math.sin(a) * 0.25, y, Math.cos(a) * 0.25]);
    }
    const fl = new THREE.Group();
    fl.position.set(0.02, y0 + 0.92, 0.04);
    g.add(fl);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(fl, sph(0.5, 16, 12), plush('#ff7fae'), [Math.cos(a) * 0.07, 0.02, Math.sin(a) * 0.07], [0, -a, 0.9], [0.06, 0.1, 0.04]);
    }
    add(fl, sph(0.04, 12, 8), plush('#ffd34d'), [0, 0.05, 0]);
    return g;
  },
  // Bụi hoa hồng màu hồng: một bông lớn ở giữa, hai bông nhỏ và một nụ hai bên, lá răng cưa xanh sẫm
  seed_rose(palette = ['#c93a78', '#e0508c', '#f06a9e', '#ff8db8'], bud = '#b8306a') {
    const g = new THREE.Group();
    const y0 = bed(g);
    const green = plush('#3f8a45');
    // cánh hồng: vỏ mỏng khum vào trong, mép trên hơi cuộn ra
    const petalGeo = (len, wid) =>
      deform(sph(0.5, 28, 18), (v) => {
        const t = v.y + 0.5;
        const w = Math.sin(Math.PI * Math.pow(t, 0.7));
        v.x *= wid * 2 * w;
        v.z *= 0.03 * w;
        v.z -= 0.55 * wid * (v.x / wid) ** 2 * (0.6 + 0.4 * t); // khum: hai mép ôm về tâm hoa
        v.z += 0.08 * len * t * t; // mép trên cuộn ra ngoài
        v.y = t * len;
      });
    const rose = (scale, open) => {
      const head = new THREE.Group();
      const layers = [
        [3, 0.08, 0.2, 0.17, 0.05, palette[0]],
        [4, 0.12, 0.24, 0.2, 0.25, palette[1]],
        [5, 0.16, 0.26, 0.23, 0.5, palette[2]],
        [6, 0.2, 0.26, 0.26, 0.8, palette[3]],
      ].slice(0, open ? 4 : 2);
      add(head, sph(0.09, 24, 16), plush(bud), [0, 0.12, 0], [0, 0, 0], [1, 1.3, 1]);
      layers.forEach(([n, R, len, wid, tilt, color], L) => {
        const mat = plush(color);
        const geo = petalGeo(len, wid);
        for (let i = 0; i < n; i++) {
          const holder = new THREE.Group();
          holder.rotation.y = (i / n) * Math.PI * 2 + L * 0.7;
          head.add(holder);
          add(holder, geo, mat, [0, 0, R * 0.55], [tilt, 0, 0]);
        }
      });
      for (let i = 0; i < 5; i++) add(head, leafGeo(0.16, 0.05, 0.02, 0.02), green, [Math.cos(i * 1.26) * 0.08, 0.01, Math.sin(i * 1.26) * 0.08], [Math.sin(i * 1.26) * 1.6, 0, -Math.cos(i * 1.26) * 1.6]);
      head.scale.setScalar(scale);
      return head;
    };
    const blooms = [
      [0, 0.98, 0.04, 0, 1.15, true],
      [-0.3, 0.74, 0.08, 0.35, 0.8, true],
      [0.3, 0.7, 0.1, -0.35, 0.78, true],
      [0.14, 0.92, -0.18, -0.2, 0.7, false],
    ];
    for (const [x, h, z, lean, sc, open] of blooms) {
      tube(g, [[x * 0.2, y0, 0], [x * 0.7, y0 + h * 0.55, z * 0.6], [x, y0 + h - 0.05, z]], 0.03, green);
      const head = rose(sc, open);
      head.position.set(x, y0 + h - 0.08, z);
      head.rotation.set(0.15, 0, lean * 0.7);
      g.add(head);
    }
    const leaf = leafGeo(0.36, 0.12, 0.03, 0.08);
    [
      [-0.2, 0.25, 0.14, 0.3, 0.9],
      [0.2, 0.24, 0.16, 0.3, -0.9],
      [-0.1, 0.42, -0.12, -0.5, 0.6],
      [0.12, 0.4, 0.2, 0.6, -0.4],
      [0.05, 0.22, -0.2, -0.7, -0.2],
    ].forEach(([x, y, z, rx, rz]) => add(g, leaf, green, [x, y0 + y, z], [rx, 0, rz]));
    return g;
  },
  seed_maple() {
    const g = new THREE.Group();
    const y0 = bed(g);
    trunk(g, [[0, y0, 0], [0.02, y0 + 0.35, 0], [-0.05, y0 + 0.7, 0.02]], 0.045);
    trunk(g, [[0.02, y0 + 0.35, 0], [0.22, y0 + 0.55, 0.02]], 0.03);
    const shape = new THREE.Shape();
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      const lobe = Math.pow(Math.abs(Math.cos(2.5 * (a - Math.PI / 2))), 0.7);
      const notch = 0.04 * Math.pow(Math.abs(Math.sin(7.5 * (a - Math.PI / 2))), 2);
      const r = (0.13 + 0.17 * lobe - notch) * (a > Math.PI * 1.25 && a < Math.PI * 1.75 ? 0.75 : 1);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const leaf = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 4 });
    leaf.center();
    [
      [-0.08, y0 + 0.86, 0.05, '#e5532e', 0.1, 1.05],
      [0.3, y0 + 0.62, 0.06, '#f07a2b', -0.5, 0.85],
      [-0.28, y0 + 0.55, 0.0, '#d94030', 0.5, 0.8],
    ].forEach(([x, y, z, c, rz, s]) => {
      add(g, leaf, plush(c), [x, y, z], [0.1, 0, rz], [s, s, s]);
    });
    return g;
  },
  // Hoa sen: dùng đúng mô hình trong vườn (vũng nước, lá sen, bông nở, nụ) đặt trên ô luống
  seed_lotus() {
    const g = new THREE.Group();
    const y0 = bed(g);
    const lotus = createLotus();
    lotus.position.y = y0;
    lotus.scale.setScalar(1.55);
    g.add(lotus);
    return g;
  },

  seed_sakura(crown = null) {
    const g = new THREE.Group();
    const y0 = bed(g);
    trunk(g, [[0, y0, 0], [0.05, y0 + 0.25, 0], [-0.02, y0 + 0.4, 0]], 0.06);
    [
      [0, 0.68, 0, 0.34],
      [-0.28, 0.58, 0.05, 0.26],
      [0.28, 0.6, 0.02, 0.27],
      [-0.1, 0.88, -0.02, 0.25],
      [0.15, 0.86, 0.04, 0.23],
    ].forEach(([x, y, z, r], i) => add(g, sph(r, 32, 24), plush(crown ? crown[i % crown.length] : '#f6a9c3'), [x, y0 + y, z]));
    const petal = plush('#ffe0ea');
    const center = plush('#e8507e');
    [
      [-0.18, 0.62, 0.3, 1],
      [0.2, 0.74, 0.28, 0.9],
      [0.0, 0.9, 0.22, 0.85],
      [0.34, 0.52, 0.18, 0.8],
    ].forEach(([x, y, z, s]) => {
      const f = new THREE.Group();
      f.position.set(x, y0 + y, z);
      f.scale.setScalar(s);
      g.add(f);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(f, sph(0.5, 16, 12), petal, [Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0], [0, 0, a - Math.PI / 2], [0.09, 0.12, 0.03]);
      }
      add(f, sph(0.03, 10, 8), center, [0, 0, 0.02]);
    });
    return g;
  },
  seed_frost() {
    const g = new THREE.Group();
    const y0 = bed(g);
    trunk(g, [[0, y0, 0], [0, y0 + 0.25, 0]], 0.07);
    const ice = plush('#4fa8e0');
    const snow = plush('#ffffff');
    [
      [0.5, 0.42, 0.22],
      [0.4, 0.38, 0.5],
      [0.28, 0.34, 0.76],
    ].forEach(([r, h, y]) => {
      add(
        g,
        deform(new THREE.ConeGeometry(r, h, 40, 6), (v) => {
          const k = 1 + 0.06 * Math.sin(Math.atan2(v.z, v.x) * 8);
          v.x *= k;
          v.z *= k;
        }),
        ice,
        [0, y0 + y, 0],
      );
      add(g, sph(r * 0.42, 32, 16), snow, [0, y0 + y + h * 0.26, 0], [0, 0, 0], [1, 0.3, 1]);
    });
    const crystal = new THREE.MeshPhysicalMaterial({ color: '#c8f0ff', roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85, emissive: '#5fc8ef', emissiveIntensity: 0.25 });
    [
      [-0.48, 0.95, 0.15, 0.12],
      [0.5, 0.72, 0.2, 0.1],
      [0.32, 1.22, 0.05, 0.08],
    ].forEach(([x, y, z, r]) => add(g, new THREE.OctahedronGeometry(r), crystal, [x, y0 + y, z], [0.3, 0.6, 0], [0.8, 1.4, 0.8]));
    return g;
  },
  seed_lilac() {
    const g = new THREE.Group();
    const y0 = bed(g);
    const green = plush('#5aa548');
    tube(g, [[0, y0, 0], [0.02, y0 + 0.25, 0], [0, y0 + 0.4, 0.02]], 0.045, green);
    const heart = deform(sph(0.5, 28, 20), (v) => {
      v.x *= 0.5;
      v.y *= 0.55;
      v.z *= 0.06;
      v.x *= 1 - 0.35 * Math.max(0, -v.y / 0.27);
    });
    add(g, heart, green, [-0.17, y0 + 0.24, 0.08], [0.3, 0.3, 0.75], [0.6, 0.6, 0.6]);
    add(g, heart, green, [0.17, y0 + 0.28, 0.08], [0.3, -0.3, -0.75], [0.6, 0.6, 0.6]);
    const cols = ['#8452d4', '#9f66e6', '#6a3dbf', '#b388f0'].map((c) => plush(c));
    const fl = new THREE.Group();
    fl.position.set(0, y0 + 0.38, 0.02);
    g.add(fl);
    for (let i = 0; i < 70; i++) {
      const t = Math.pow(rand(), 0.8);
      const h = t * 0.78;
      const rmax = 0.34 * (1 - t * 0.8);
      const a = rand() * Math.PI * 2;
      const r = rmax * (0.6 + rand() * 0.4);
      const f = new THREE.Group();
      f.position.set(Math.cos(a) * r, h + 0.05, Math.sin(a) * r);
      f.lookAt(f.position.clone().multiplyScalar(3).add(V(0, 0.3, 0)));
      fl.add(f);
      const m = cols[i % cols.length];
      for (let k = 0; k < 4; k++) {
        const b = (k / 4) * Math.PI * 2;
        add(f, sph(0.5, 12, 8), m, [Math.cos(b) * 0.045, Math.sin(b) * 0.045, 0], [0, 0, b], [0.075, 0.05, 0.035]);
      }
    }
    return g;
  },

  /* ----- Nút giao diện ----- */
  // Chơi: bóng tennis
  ui_play() {
    const g = new THREE.Group();
    g.rotation.set(0.3, -0.5, 0.25);
    add(g, sph(0.8, 64, 48), plush('#c8e03a'));
    const pts = [];
    const a = 0.7;
    const b = 0.3;
    for (let i = 0; i < 120; i++) {
      const t = (i / 120) * Math.PI * 2;
      const p = V(a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), 2 * Math.sqrt(a * b) * Math.sin(2 * t))
        .normalize()
        .multiplyScalar(0.815);
      pts.push(p.toArray());
    }
    const seam = new THREE.CatmullRomCurve3(
      pts.map((p) => V(...p)),
      true,
    );
    add(g, new THREE.TubeGeometry(seam, 200, 0.045, 10, true), plush('#ffffff'));
    return g;
  },
  // Bộ sưu tập: dấu chân
  ui_collection() {
    const g = new THREE.Group();
    g.rotation.set(0.25, -0.25, -0.15);
    const m = plush('#8b63c9');
    add(
      g,
      deform(sph(0.5, 48, 32), (v) => {
        v.x *= 1.15 * (1 + 0.15 * Math.max(0, -v.y / 0.5));
        v.y *= 0.85;
        v.z *= 0.42;
      }),
      m,
      [0, -0.25, 0],
    );
    [
      [-0.52, 0.2, 0.2],
      [-0.2, 0.48, 0.07],
      [0.2, 0.48, -0.07],
      [0.52, 0.2, -0.2],
    ].forEach(([x, y, rz]) => add(g, sph(0.5, 32, 24), m, [x, y, 0], [0, 0, rz], [0.36, 0.46, 0.3]));
    return g;
  },
  // Tủ đồ thú cưng: tủ gỗ hồng bo tròn có gờ nóc và trái tim, cánh phải mở ra thấy lòng tủ, móc treo áo len và nơ
  ui_wardrobe() {
    const g = new THREE.Group();
    g.rotation.set(0.14, -0.32, 0);
    const wood = plush('#f27fa6');
    const trim = plush('#e0628f');
    const door = plush('#ffd3e2');
    const panel = plush('#ffeef4');
    const gold = metal('#f3c04a');
    // thân tủ (mặt trước ở +z); lòng tủ tối đặt nhô sát mặt trước nửa bên phải để lộ ra sau cánh mở
    add(g, new RoundedBoxGeometry(1.2, 1.36, 0.62, 6, 0.12), wood, [0, -0.08, 0]);
    add(g, new RoundedBoxGeometry(0.5, 1.0, 0.04, 4, 0.02), plush('#9c3f66'), [0.29, -0.04, 0.31]);
    // gờ nóc, gờ chân và trái tim trên nóc
    add(g, new RoundedBoxGeometry(1.34, 0.16, 0.74, 5, 0.07), trim, [0, 0.66, 0]);
    add(g, new RoundedBoxGeometry(1.3, 0.1, 0.7, 5, 0.04), trim, [0, -0.78, 0]);
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.1);
    heart.bezierCurveTo(-0.18, 0.02, -0.12, 0.16, 0, 0.08);
    heart.bezierCurveTo(0.12, 0.16, 0.18, 0.02, 0, -0.1);
    add(g, new THREE.ExtrudeGeometry(heart, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 5 }), glossy('#ff3d7f', { clearcoat: 1 }), [0, 0.88, -0.03], [0, 0, 0], [1.5, 1.5, 1]);
    // cánh trái đóng: khung, ô kính mờ, núm vàng
    add(g, new RoundedBoxGeometry(0.54, 1.02, 0.08, 4, 0.04), door, [-0.29, -0.04, 0.34]);
    add(g, new RoundedBoxGeometry(0.36, 0.42, 0.03, 3, 0.015), panel, [-0.29, 0.2, 0.39]);
    add(g, new RoundedBoxGeometry(0.36, 0.42, 0.03, 3, 0.015), panel, [-0.29, -0.28, 0.39]);
    add(g, sph(0.055, 16, 12), gold, [-0.08, -0.08, 0.4]);
    // cánh phải mở toang ra phía trước, quay quanh bản lề mép phải
    const hinge = new THREE.Group();
    hinge.position.set(0.57, -0.04, 0.34);
    hinge.rotation.y = 1.85;
    g.add(hinge);
    add(hinge, new RoundedBoxGeometry(0.54, 1.02, 0.08, 4, 0.04), door, [-0.27, 0, 0]);
    add(hinge, new RoundedBoxGeometry(0.36, 0.42, 0.03, 3, 0.015), panel, [-0.27, 0.24, -0.05]);
    add(hinge, new RoundedBoxGeometry(0.36, 0.42, 0.03, 3, 0.015), panel, [-0.27, -0.24, -0.05]);
    // thanh treo, móc và áo len bạc hà có viền trắng, nơ đỏ treo bên cạnh
    add(g, new THREE.CylinderGeometry(0.025, 0.025, 0.46, 12), gold, [0.29, 0.38, 0.36], [0, 0, Math.PI / 2]);
    add(g, new THREE.TorusGeometry(0.05, 0.015, 8, 20, Math.PI * 1.4), gold, [0.22, 0.4, 0.38], [0, 0, -0.3]);
    add(g, new RoundedBoxGeometry(0.3, 0.36, 0.1, 4, 0.05), plush('#62c79a'), [0.22, 0.14, 0.4]);
    add(g, new RoundedBoxGeometry(0.3, 0.06, 0.11, 3, 0.03), plush('#ffffff'), [0.22, 0.31, 0.4]);
    add(g, new RoundedBoxGeometry(0.3, 0.05, 0.11, 3, 0.025), plush('#ffffff'), [0.22, -0.01, 0.4]);
    const bow = createBow('#e0353d');
    bow.position.set(0.44, 0.12, 0.42);
    bow.scale.setScalar(0.22);
    g.add(bow);
    // ngăn kéo dưới cùng
    add(g, new RoundedBoxGeometry(1.08, 0.18, 0.06, 4, 0.03), door, [0, -0.66, 0.32]);
    add(g, new RoundedBoxGeometry(0.2, 0.05, 0.04, 3, 0.02), gold, [0, -0.66, 0.36]);
    // chân tủ
    [-0.46, 0.46].forEach((x) => add(g, new THREE.CylinderGeometry(0.07, 0.05, 0.14, 16), gold, [x, -0.88, 0.14]));
    return g;
  },
  // Túi đồ: ba lô
  ui_bag() {
    const g = new THREE.Group();
    g.rotation.y = -0.35;
    add(g, new RoundedBoxGeometry(1.05, 1.2, 0.62, 6, 0.26), plush('#ef6f6c'), [0, 0, 0]);
    add(g, new RoundedBoxGeometry(1.08, 0.42, 0.68, 6, 0.18), plush('#d9555a'), [0, 0.45, 0.02]);
    add(g, new RoundedBoxGeometry(0.72, 0.48, 0.2, 5, 0.09), plush('#f4908b'), [0, -0.25, 0.36]);
    add(g, new RoundedBoxGeometry(0.16, 0.1, 0.06, 3, 0.02), metal('#f3c04a'), [0, -0.05, 0.47]);
    add(g, new RoundedBoxGeometry(0.16, 0.1, 0.06, 3, 0.02), metal('#f3c04a'), [0, 0.32, 0.37]);
    add(g, new THREE.TorusGeometry(0.2, 0.05, 16, 40, Math.PI), plush('#d9555a'), [0, 0.64, 0]);
    return g;
  },
  // Tưới: bình tưới nước
  ui_water() {
    const g = new THREE.Group();
    g.rotation.y = -0.3;
    const prof = [[0, 0], [0.46, 0], [0.55, 0.06], [0.58, 0.2], [0.58, 0.7], [0.54, 0.78], [0.46, 0.82], [0.4, 0.86], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = glossy('#45b6d6', { roughness: 0.4, clearcoat: 0.6 });
    add(g, new THREE.LatheGeometry(prof, 64), body, [0, -0.45, 0]);
    add(g, new THREE.TorusGeometry(0.3, 0.05, 16, 48), glossy('#2f93b4'), [0, 0.41, 0], [Math.PI / 2, 0, 0]);
    tube(g, [[0.45, -0.15, 0], [0.75, 0.05, 0], [0.98, 0.35, 0], [1.08, 0.5, 0]], 0.07, body);
    const rose = new THREE.Group();
    rose.position.set(1.12, 0.55, 0);
    rose.rotation.z = -0.75;
    g.add(rose);
    add(rose, new THREE.CylinderGeometry(0.17, 0.08, 0.18, 32), glossy('#2f93b4'));
    add(rose, new THREE.CylinderGeometry(0.17, 0.17, 0.02, 32), plush('#e9f7fb'), [0, 0.1, 0]);
    add(g, new THREE.TorusGeometry(0.33, 0.06, 16, 48, Math.PI * 1.1), glossy('#2f93b4'), [-0.55, 0.05, 0], [0, 0, Math.PI * 0.42]);
    const drop = deform(sph(0.5, 24, 16), (v) => {
      const t = v.y + 0.5;
      v.x *= 1 - 0.75 * Math.pow(t, 2.2);
      v.z *= 1 - 0.75 * Math.pow(t, 2.2);
    });
    const dropMat = glossy('#7fd3f2', { roughness: 0.1, transparent: true, opacity: 0.9 });
    [
      [1.35, 0.35, 0, 0.13],
      [1.5, 0.12, 0.05, 0.1],
      [1.32, 0.0, -0.04, 0.09],
    ].forEach(([x, y, z, s]) => add(g, drop, dropMat, [x, y, z], [0, 0, -0.5], [s, s * 1.3, s]));
    return g;
  },
  /* ---- Quà mốc thú cưng (dùng chung mô hình với thú cưng đeo khi có) ---- */
  // Nơ hồng chấm bi (quà cấp 8): đúng chiếc nơ satin bé đeo, màu hồng
  acc_ribbon_pink() {
    const o = createBow('#ff8fb3');
    o.rotation.set(0.15, -0.25, 0.08);
    return o;
  },
  // Vương miện vàng (quà cấp 20): vành vàng bóng, năm chóp nhọn có viên ngọc tròn trên đỉnh, ngọc đỏ - xanh gắn quanh vành,
  // gờ chạm hai mép, lòng vương miện nhung đỏ
  acc_crown_gold() {
    const o = createCrown();
    o.rotation.set(0.32, 0.3, 0);
    return o;
  },
  // Đôi cánh thiên thần (quà cấp 25): đúng mô hình thú cưng đeo, nhìn từ phía sau hơi nghiêng
  acc_wings() {
    const o = createWings(0.5, { y: 0, z: 0, size: 1.6, tilt: 0 });
    o.rotation.set(0.15, Math.PI + 0.35, 0);
    return o;
  },
  // Vầng hào quang (quà cấp 40): vòng vàng phát sáng nghiêng, sao lấp lánh
  acc_halo() {
    const o = createHalo();
    o.rotation.set(0.55, 0, 0.12);
    o.scale.setScalar(2);
    return o;
  },
  // Bánh kem sinh nhật (quà cấp 12): hai tầng bánh bông lan phủ kem hồng chảy giọt, viền kem bắt bông trắng, dâu tây đỏ
  // trên mặt, một cây nến sọc có ngọn lửa
  food_cake() {
    const g = new THREE.Group();
    g.rotation.x = 0.32;
    const sponge = plush('#f3d29a');
    const cream = plush('#ffb3cf', { roughness: 0.35, clearcoat: 0.6 });
    const white = plush('#fff8f2');
    add(g, new THREE.CylinderGeometry(1.05, 1.08, 0.08, 64), glossy('#f5f1e8'), [0, -0.5, 0]); // đĩa
    const tier = (R, H, y) => {
      add(g, new THREE.CylinderGeometry(R, R, H, 64), sponge, [0, y, 0]);
      // lớp kem phủ mặt và chảy giọt xuống thành bánh
      add(
        g,
        deform(new THREE.CylinderGeometry(R * 1.03, R * 1.03, H * 0.45, 96, 6), (v) => {
          const a = Math.atan2(v.z, v.x);
          const drip = 0.5 + 0.5 * Math.sin(a * 9) * Math.sin(a * 4 + 1);
          if (v.y < 0) v.y -= drip * H * 0.35;
        }),
        cream,
        [0, y + H * 0.3, 0],
      );
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        add(g, new THREE.ConeGeometry(0.06, 0.1, 10), white, [Math.cos(a) * R * 0.92, y + H / 2 + 0.06, Math.sin(a) * R * 0.92]);
      }
    };
    tier(0.92, 0.48, -0.22);
    tier(0.58, 0.38, 0.22);
    const berry = glossy('#e3243b', { roughness: 0.3 });
    [0, 1.6, 3.2, 4.7].forEach((a) => {
      add(g, sph(0.1, 24, 16), berry, [Math.cos(a) * 0.36, 0.5, Math.sin(a) * 0.36], [0, 0, 0], [1, 1.2, 1]);
      add(g, new THREE.ConeGeometry(0.06, 0.04, 6), plush('#4f9a3a'), [Math.cos(a) * 0.36, 0.62, Math.sin(a) * 0.36]);
    });
    // nến sọc và ngọn lửa
    const candle = canvasTex(256, 256, (c, w, h) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#ffffff' : '#7fc8f8';
        c.save();
        c.translate(0, (i * h) / 8);
        c.transform(1, 0.5, 0, 1, 0, 0);
        c.fillRect(-w, 0, w * 3, h / 16);
        c.restore();
      }
    });
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.38, 24), plush('#ffffff', { map: candle }), [0, 0.62, 0]);
    add(g, sph(0.07, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#ffb43a', emissive: '#ff8a00', emissiveIntensity: 1.2, roughness: 0.3 }), [0, 0.88, 0], [0, 0, 0], [0.8, 1.5, 0.8]);
    return g;
  },
  // Oải hương: bụi lá xanh bạc, nhiều cành thẳng mang bông tím hình bông lúa, buộc nơ tím nhạt
  seed_lavender() {
    const g = new THREE.Group();
    const y0 = bed(g);
    const leafMat = plush('#8fae8c');
    const leaf = leafGeo(0.3, 0.035, 0.02, 0.02);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      add(g, leaf, leafMat, [Math.cos(a) * 0.12, y0 + 0.08, Math.sin(a) * 0.12], [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9]);
    }
    const stemMat = plush('#6f9060');
    const deep = new THREE.Color('#5b3d9e');
    const pale = new THREE.Color('#c4b0f0');
    const floret = sph(0.045, 12, 8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const lean = 0.28 + (i % 3) * 0.12;
      const h = 0.95 - (i % 3) * 0.1;
      const top = [Math.cos(a) * Math.sin(lean) * h, y0 + Math.cos(lean) * h, Math.sin(a) * Math.sin(lean) * h];
      tube(g, [[Math.cos(a) * 0.05, y0 + 0.05, Math.sin(a) * 0.05], [top[0] * 0.5, y0 + h * 0.5, top[2] * 0.5], top], 0.018, stemMat, 16, 6);
      for (let k = 0; k < 8; k++) {
        const t = k / 7;
        const y = top[1] - 0.3 * (1 - t);
        const x = top[0] - Math.cos(a) * Math.sin(lean) * 0.3 * (1 - t);
        const z = top[2] - Math.sin(a) * Math.sin(lean) * 0.3 * (1 - t);
        const col = deep.clone().lerp(pale, t);
        for (let q = 0; q < 3; q++) {
          const b = (q / 3) * Math.PI * 2 + k;
          const s = 1 - t * 0.45;
          add(g, floret, plush('#' + col.getHexString()), [x + Math.cos(b) * 0.04 * s, y, z + Math.sin(b) * 0.04 * s], [0, 0, 0], [s, s * 1.2, s]);
        }
      }
    }
    // nơ tím nhạt buộc bó
    const ribbon = plush('#c9a8f0');
    add(g, new THREE.TorusGeometry(0.1, 0.025, 8, 24), ribbon, [0, y0 + 0.3, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) add(g, sph(0.07, 16, 12), ribbon, [s * 0.1, y0 + 0.3, 0.1], [0, 0, s * 0.6], [1.2, 0.6, 0.4]);
    return g;
  },

  /* ---- Quà mốc độc quyền ---- */
  // Hạt hồng vàng: bụi hồng cánh vàng ánh kim
  seed_rose_gold() {
    return ICONS.seed_rose(['#d9921a', '#f0b429', '#f7c948', '#ffe08a'], '#c07a10');
  },
  // Hạt cây cầu vồng: tán năm cụm hoa đủ sắc cầu vồng pastel
  seed_rainbow() {
    return ICONS.seed_sakura(['#ffe66b', '#ff8fa3', '#7fc8f8', '#d39ddb', '#8fe388']);
  },
  // Hạt tulip ánh trăng: ba bông tím nhạt, xanh băng, trắng ngà
  seed_moon_tulip() {
    return ICONS.seed_tulip([
      ['#a99be6', '#e3dcff'],
      ['#7fbfe8', '#dff2ff'],
      ['#e9e2cf', '#fffdf5'],
    ]);
  },
  // Kính ngôi sao: đúng mô hình thú cưng đeo
  acc_star_glasses() {
    const o = createStarGlasses();
    o.rotation.set(0.2, -0.35, 0);
    o.scale.setScalar(2.2);
    return o;
  },
  // Vòng hoa cầu vồng: đúng mô hình thú cưng đội, nghiêng cho thấy cả vòng
  acc_flower_crown() {
    const o = createFlowerCrown(1.9);
    o.rotation.set(0.85, 0, 0.1);
    o.scale.setScalar(1.6);
    return o;
  },
  // Bánh quy dấu chân: bánh bơ vàng hình dấu chân (đệm lớn + bốn ngón), phủ đường hồng, rắc cốm trắng
  food_paw_cookie() {
    const g = new THREE.Group();
    g.rotation.set(0.6, 0.2, 0);
    const dough = plush('#e0a45a', { roughness: 0.75 });
    const icing = plush('#ff9cc0', { roughness: 0.3, clearcoat: 0.8 });
    const pad = (x, z, rx, rz, h) => {
      add(g, sph(0.5, 40, 20), dough, [x, 0, z], [0, 0, 0], [rx * 2, h * 2, rz * 2]);
      add(g, sph(0.5, 40, 20), icing, [x, h * 0.75, z], [0, 0, 0], [rx * 1.7, h * 0.8, rz * 1.7]);
    };
    pad(0, 0.15, 0.42, 0.34, 0.16);
    [[-0.45, -0.25], [-0.17, -0.48], [0.17, -0.48], [0.45, -0.25]].forEach(([x, z]) => pad(x, z, 0.15, 0.17, 0.13));
    const sprinkle = plush('#ffffff');
    [[-0.15, 0.1], [0.12, 0.25], [0.2, 0.0], [-0.05, 0.32], [-0.25, 0.2]].forEach(([x, z], i) => add(g, new THREE.CapsuleGeometry(0.018, 0.05, 4, 8), sprinkle, [x, 0.26, z], [Math.PI / 2, 0, i * 1.3]));
    // bánh thứ hai nằm sau
    const back = g.clone();
    back.position.set(0.45, -0.25, -0.55);
    back.rotation.set(0.2, 0.8, 0.1);
    back.scale.setScalar(0.85);
    const wrap = new THREE.Group();
    wrap.add(g, back);
    return wrap;
  },
  // Macaron cầu vồng: tháp năm chiếc macaron hồng, cam, vàng, xanh, tím xếp chéo, nhân kem trắng, chân bánh sần
  food_macaron() {
    const g = new THREE.Group();
    g.rotation.set(0.35, 0.3, 0);
    const shell = (color) => {
      const m = new THREE.Group();
      const mat = plush(color, { roughness: 0.55 });
      const dome = deform(sph(0.5, 48, 24), (v) => {
        v.y = v.y > 0 ? v.y * 0.5 : v.y * 0.15;
      });
      add(m, dome, mat, [0, 0.13, 0], [0, 0, 0], [1, 1, 1]);
      add(m, dome, mat, [0, -0.13, 0], [Math.PI, 0, 0]);
      add(m, new THREE.CylinderGeometry(0.47, 0.47, 0.1, 48), plush('#fff6ee'), [0, 0, 0]); // nhân kem
      [0.075, -0.075].forEach((y) => add(m, new THREE.TorusGeometry(0.49, 0.03, 8, 48), mat, [0, y, 0], [Math.PI / 2, 0, 0])); // chân bánh
      return m;
    };
    [
      ['#ff9cb5', [0, -0.55, 0], [0, 0, 0]],
      ['#ffbe7a', [0.08, -0.12, 0.02], [0.05, 0, 0.08]],
      ['#ffe57a', [-0.05, 0.3, -0.03], [-0.06, 0, -0.06]],
      ['#9fe3a2', [0.04, 0.72, 0.02], [0.08, 0, 0.1]],
    ].forEach(([c, pos, rot]) => {
      const m = shell(c);
      m.position.set(...pos);
      m.rotation.set(...rot);
      m.scale.setScalar(0.9);
      g.add(m);
    });
    const lilac = shell('#c4a8f0');
    lilac.position.set(0.75, -0.5, 0.4);
    lilac.rotation.set(1.1, 0.3, 0.2);
    lilac.scale.setScalar(0.75);
    g.add(lilac);
    return g;
  },

  // Đống xu (quà xu lớn): chồng xu nghiêng lệch cùng vài đồng rơi cạnh
  ui_coin_pile() {
    const g = new THREE.Group();
    g.rotation.set(0.35, 0.3, 0);
    const prof = [[0, -0.07], [0.42, -0.07], [0.46, -0.04], [0.47, 0], [0.46, 0.04], [0.42, 0.07], [0, 0.07]].map(([x, y]) => new THREE.Vector2(x, y));
    const coin = new THREE.LatheGeometry(prof, 64);
    const gold = metal('#f4b93a');
    const gold2 = metal('#e7a62a', { roughness: 0.35 });
    [
      [-0.32, 0, 0.1, 6],
      [0.3, 0, -0.1, 4],
      [0.05, 0, 0.42, 2],
    ].forEach(([x, , z, n]) => {
      for (let i = 0; i < n; i++) add(g, coin, i % 2 ? gold2 : gold, [x + Math.sin(i * 1.7) * 0.03, -0.4 + i * 0.145, z + Math.cos(i * 2.3) * 0.03], [Math.sin(i) * 0.05, i * 0.5, 0]);
    });
    add(g, coin, gold, [0.62, -0.25, 0.45], [1.1, 0.4, 0.3]);
    add(g, coin, gold2, [-0.7, -0.38, 0.5], [0.15, 0, 0.1]);
    return g;
  },
  // Rương kho báu (quà cấp 50): rương gỗ đai vàng nắp cong mở hé, bên trong đầy xu vàng và ngọc, ổ khóa hình tim
  ui_chest() {
    const g = new THREE.Group();
    g.rotation.set(0.3, -0.45, 0);
    const wood = plush('#9a5a2e', { roughness: 0.7 });
    const gold = metal('#f6c33a', { roughness: 0.25 });
    add(g, new RoundedBoxGeometry(1.4, 0.8, 0.9, 6, 0.08), wood, [0, -0.25, 0]);
    [-0.5, 0.5].forEach((x) => add(g, new RoundedBoxGeometry(0.12, 0.84, 0.94, 3, 0.03), gold, [x, -0.25, 0]));
    add(g, new RoundedBoxGeometry(1.44, 0.1, 0.94, 3, 0.03), gold, [0, 0.12, 0]);
    // xu vàng dâng đầy miệng rương và vài viên ngọc
    add(g, deform(sph(0.62, 48, 24), (v) => { v.y = Math.max(-0.05, v.y * 0.35); v.x *= 1.05; v.z *= 0.68; }), metal('#ffcf4a', { roughness: 0.2 }), [0, 0.15, 0]);
    [[-0.3, 0.32, 0.15, '#e0264b'], [0.25, 0.34, -0.05, '#2f9be0'], [0.05, 0.38, 0.2, '#3fbf6a']].forEach(([x, y, z, c]) => add(g, new THREE.OctahedronGeometry(0.1, 1), glossy(c, { roughness: 0.08, clearcoat: 1 }), [x, y, z], [0.3, x * 3, 0]));
    // nắp cong mở hé ra sau
    const lid = new THREE.Group();
    lid.position.set(0, 0.17, -0.45);
    lid.rotation.x = -1.05;
    g.add(lid);
    add(lid, new THREE.CylinderGeometry(0.45, 0.45, 1.4, 48, 1, false, 0, Math.PI), wood, [0, 0, 0.45], [0, 0, Math.PI / 2], [1, 1, 1]);
    [-0.5, 0.5].forEach((x) => add(lid, new THREE.CylinderGeometry(0.47, 0.47, 0.12, 48, 1, true, 0, Math.PI), gold, [x, 0, 0.45], [0, 0, Math.PI / 2]));
    // ổ khóa trái tim trước rương
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.13);
    heart.bezierCurveTo(-0.22, 0.02, -0.14, 0.2, 0, 0.1);
    heart.bezierCurveTo(0.14, 0.2, 0.22, 0.02, 0, -0.13);
    add(g, new THREE.ExtrudeGeometry(heart, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4 }), gold, [0, 0, 0.45]);
    return g;
  },
  // Nước thần (quà cấp 18): bình thủy tinh tròn chứa nước xanh lấp lánh, nút gỗ, nhãn giọt nước, vài giọt nước bay quanh
  ui_potion() {
    const g = new THREE.Group();
    g.rotation.z = -0.12;
    const prof = [[0, -0.62], [0.3, -0.6], [0.55, -0.42], [0.62, -0.15], [0.55, 0.12], [0.3, 0.3], [0.17, 0.4], [0.16, 0.66], [0.2, 0.7], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(prof, 64), new THREE.MeshPhysicalMaterial({ color: '#f2fbff', roughness: 0.05, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false }));
    add(g, deform(sph(0.56, 48, 32), (v) => { if (v.y > 0.08) v.y = 0.08 + (v.y - 0.08) * 0.1; }), glossy('#1fa3f0', { emissive: '#0f6fc0', emissiveIntensity: 0.45 }), [0, -0.18, 0], [0, 0, 0], [1, 0.82, 1]);
    add(g, new THREE.CylinderGeometry(0.15, 0.13, 0.2, 24), plush('#a66b3c'), [0, 0.78, 0]);
    add(g, new THREE.TorusGeometry(0.17, 0.03, 10, 32), metal('#f6c33a'), [0, 0.64, 0], [Math.PI / 2, 0, 0]);
    const drop = deform(sph(0.5, 24, 16), (v) => {
      const t = v.y + 0.5;
      v.x *= 1 - 0.75 * Math.pow(t, 2.2);
      v.z *= 1 - 0.75 * Math.pow(t, 2.2);
    });
    [[0.72, 0.35, 0.1, 0.13], [-0.7, 0.1, 0.05, 0.1], [0.55, -0.55, 0.2, 0.08]].forEach(([x, y, z, sc]) => add(g, drop, glossy('#7fd3f2', { roughness: 0.1 }), [x, y, z], [0, 0, 0], [sc, sc * 1.3, sc]));
    [[-0.45, 0.6], [0.5, 0.75], [-0.2, -0.75]].forEach(([x, y]) => add(g, new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshPhysicalMaterial({ color: '#fff6c2', emissive: '#ffe27a', emissiveIntensity: 0.8 }), [x, y, 0.2], [0, 0.5, 0], [0.6, 1.4, 0.6]));
    return g;
  },

  // Thu hoạch: giỏ mây đầy hoa (hướng dương, tulip hồng, hồng) và lá, quai cong
  ui_harvest() {
    const g = new THREE.Group();
    g.rotation.set(0.3, -0.3, 0);
    const prof = [[0, -0.45], [0.55, -0.45], [0.7, -0.3], [0.82, 0.1], [0.86, 0.15], [0.8, 0.15], [0.7, -0.1], [0.55, -0.37], [0, -0.37]].map(([x, y]) => new THREE.Vector2(x, y));
    const weave = canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#b07a45';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        c.fillStyle = (x + y) % 2 ? '#d9a466' : '#c08648';
        c.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
      }
    });
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    weave.repeat.set(6, 2);
    add(g, new THREE.LatheGeometry(prof, 64), plush('#ffffff', { map: weave, roughness: 0.8 }));
    add(g, new THREE.TorusGeometry(0.84, 0.06, 12, 64), plush('#a86f3c'), [0, 0.15, 0], [Math.PI / 2, 0, 0]);
    add(g, new THREE.TorusGeometry(0.62, 0.05, 12, 48, Math.PI), plush('#a86f3c'), [0, 0.15, 0], [0, 0, 0]);
    const leaf = leafGeo(0.4, 0.12, 0.03, 0.06);
    [[-0.45, 0.2, 0.2, 0.9], [0.5, 0.18, 0.1, -0.9], [0.1, 0.22, -0.35, 0.2]].forEach(([x, y, z, rz]) => add(g, leaf, plush('#4f9a3a'), [x, y, z], [0.4, 0, rz]));
    // hướng dương
    const sun = new THREE.Group();
    sun.position.set(-0.22, 0.38, 0.12);
    sun.rotation.x = -0.6;
    g.add(sun);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(sun, sph(0.5, 12, 8), plush('#ffc21a'), [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0], [0, 0, a - Math.PI / 2], [0.1, 0.2, 0.04]);
    }
    add(sun, sph(0.12, 20, 14), plush('#6b4228'), [0, 0, 0.02], [0, 0, 0], [1, 1, 0.5]);
    // tulip hồng và hoa hồng
    const cup = tulipCup('#ef4f86', '#ffb6cd');
    cup.position.set(0.25, 0.32, 0.05);
    cup.scale.setScalar(0.85);
    g.add(cup);
    add(g, sph(0.15, 24, 16), plush('#f06a9e'), [0.05, 0.3, 0.38], [0, 0, 0], [1, 0.85, 1]);
    add(g, sph(0.08, 16, 12), plush('#c93a78'), [0.05, 0.4, 0.4]);
    return g;
  },
  // Đồng xu có dấu chân
  ui_coin() {
    const g = new THREE.Group();
    g.rotation.set(Math.PI / 2 - 0.35, 0, 0.2);
    const gold = metal('#f4b93a');
    const prof = [[0, -0.12], [0.8, -0.12], [0.88, -0.08], [0.9, 0], [0.88, 0.08], [0.8, 0.12], [0.74, 0.12], [0.72, 0.09], [0, 0.09]].map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(prof, 80), gold);
    const emboss = metal('#e7a62a', { roughness: 0.4 });
    const paw = new THREE.Group();
    paw.position.y = 0.09;
    paw.rotation.x = -Math.PI / 2;
    g.add(paw);
    add(paw, sph(0.5, 32, 20), emboss, [0, -0.12, 0], [0, 0, 0], [0.42, 0.34, 0.08]);
    [
      [-0.22, 0.12],
      [-0.08, 0.24],
      [0.08, 0.24],
      [0.22, 0.12],
    ].forEach(([x, y]) => add(paw, sph(0.5, 20, 14), emboss, [x, y, 0], [0, 0, 0], [0.13, 0.16, 0.07]));
    return g;
  },
};

// Đèn lồng: cột đèn thật quá mảnh và đen, chìm trên nền tối của khay → icon riêng cột ngắn, lồng đèn to sáng ấm
ICONS.garden_lamp = () => {
  const g = new THREE.Group();
  const iron = metal('#4a4d5a', { roughness: 0.35 });
  const glow = new THREE.MeshPhysicalMaterial({ color: '#ffe08a', emissive: '#ffb02e', emissiveIntensity: 1.6, roughness: 0.25, clearcoat: 0.6 });
  add(g, new THREE.CylinderGeometry(0.34, 0.42, 0.16, 32), iron, [0, 0.08, 0]);
  add(g, new THREE.CylinderGeometry(0.08, 0.1, 0.9, 20), iron, [0, 0.6, 0]);
  add(g, new THREE.CylinderGeometry(0.36, 0.3, 0.08, 4), iron, [0, 1.08, 0], [0, Math.PI / 4, 0]);
  add(g, new THREE.BoxGeometry(0.4, 0.5, 0.4), glow, [0, 1.37, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.54, 0.06), iron, [sx * 0.22, 1.37, sz * 0.22]);
  add(g, new THREE.ConeGeometry(0.42, 0.32, 4), iron, [0, 1.78, 0], [0, Math.PI / 4, 0]);
  add(g, new THREE.TorusGeometry(0.08, 0.025, 10, 24), iron, [0, 2.0, 0]);
  g.rotation.y = -0.35;
  return g;
};

// Công trình trang trí (khu vườn + sân thú cưng): chụp đúng mô hình dùng trong cảnh để icon giống vật thật.
// Vật liệu/texture của gardenDecor.js là đồ dùng chung (cache) nên đánh dấu keepAssets để không bị dispose.
function decorIcon(key, turn = -0.35) {
  return () => {
    const g = new THREE.Group();
    const m = DECOR_MODELS[key]();
    m.rotation.y = turn; // xoay nhẹ cho thấy hai mặt
    m.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    g.add(m);
    g.userData.keepAssets = true;
    return g;
  };
}
for (const key of Object.keys(DECOR_MODELS)) if (!ICONS[key]) ICONS[key] = decorIcon(key, { garden_bench: -0.6, garden_windmill: 0.15 }[key] ?? -0.35);

/* ---------------- Cảnh & render ---------------- */
export const EXPOSURE = 0.95;
// Cảnh studio dùng chung: đèn chính đổ bóng mềm, đèn viền, đèn bổ sung từ dưới
export function makeStage(renderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0xd9c6b0, 0.55));
  const key = new THREE.DirectionalLight(0xfff2e2, 2.3);
  key.position.set(-2.5, 4, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xdff2ff, 1.8);
  rim.position.set(3, 2, -3);
  scene.add(rim);
  // viền sáng ấm phía sau bên trái: tách món đồ khỏi nền tối của giao diện
  const rim2 = new THREE.DirectionalLight(0xffe2c4, 1.1);
  rim2.position.set(-3.5, 1.5, -2.5);
  scene.add(rim2);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(3, -1, 3);
  scene.add(fill);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 100);
  camera.userData.key = key;
  return { scene, camera, key };
}
// Canh camera để món đồ vừa khít khung vuông (chừa lề `pad`), luôn chụp ở góc chuẩn của bộ icon;
// khung bóng đổ của đèn chính canh theo món đồ
export function frame(camera, obj, pad = 1.08) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const dir = V(0.18, 0.32, 1).normalize();
  const dist = (sphere.radius * pad) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.copy(sphere.center).addScaledVector(dir, dist);
  camera.lookAt(sphere.center);
  camera.near = dist / 20;
  camera.far = dist * 4;
  camera.updateProjectionMatrix();
  const key = camera.userData.key;
  if (key) {
    const r = sphere.radius;
    key.target.position.copy(sphere.center);
    key.position.copy(sphere.center).add(V(-2.5, 4, 4).normalize().multiplyScalar(r * 4));
    Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r, far: r * 8 });
    key.shadow.camera.updateProjectionMatrix();
    key.target.updateMatrixWorld();
  }
  return sphere;
}
export function disposeObject(obj) {
  if (obj.userData.keepAssets) return; // mô hình dùng vật liệu chung của cảnh (decorIcon)
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material)
      [].concat(o.material).forEach((m) => {
        for (const k in m) if (m[k] && m[k].isTexture && m[k] !== _noise) m[k].dispose();
        m.dispose();
      });
  });
}
// Bật bóng đổ mềm cho renderer (dùng cho cả bộ chụp và khung xem)
export function setupRenderer(r) {
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = EXPOSURE;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  return r;
}

// Bộ chụp ảnh chuẩn: renderer 512x512 nền trong suốt; capture(name, size) trả về canvas size x size
export function createShooter() {
  const shot = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  shot.setPixelRatio(1);
  shot.setSize(512, 512);
  shot.setClearColor(0x000000, 0);
  setupRenderer(shot);
  const S = makeStage(shot);
  return (name, size) => {
    const obj = ICONS[name]();
    S.scene.add(obj);
    frame(S.camera, obj);
    shot.render(S.scene, S.camera);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(shot.domElement, 0, 0, size, size);
    S.scene.remove(obj);
    disposeObject(obj);
    return c;
  };
}
