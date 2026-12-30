import * as THREE from 'three';

// Giai đoạn đầu của thú cưng (pets.stage = 'egg', hiển thị "Đang ngủ"): bé con ngủ say trong giỏ mây lót chăn hồng,
// chỉ ló cái đầu tròn ra khỏi chăn: mắt nhắm cong, má hồng, mũi nhỏ, tai đúng loài (thỏ tai dài, cún/mèo tai nhọn,
// hamster tai tròn, mèo có nơ hồng), ngực phập phồng theo nhịp thở, chữ Z bay lên rồi mờ dần.
// createCradle(species) trả { root, head, update(t, excited) }: head là nhóm đầu bé (gắn phụ kiện đội đầu vào đây,
// khung tọa độ như đầu thỏ thu nhỏ HEAD_K lần). Chân giỏ ở y = 0, cao ~0.95.

const LOOK = {
  bunny: { fur: '#fbf8f4', ear: 'long', inner: '#ffc2d1' },
  dog: { fur: '#fdfbf8', ear: 'point', inner: '#ffc9d6' },
  cat: { fur: '#ffffff', ear: 'point', inner: '#ffb3c8', bow: true },
  hamster: { fur: '#f3c98e', ear: 'round', inner: '#ffc9b0', face: '#fbf8f3' },
};
export const HEAD_R = 0.27; // bán kính đầu bé
export const HEAD_K = HEAD_R / 0.62; // tỉ lệ so với đầu thỏ (phụ kiện dựng theo đầu thỏ)

const MATS = {};
const mat = (key, make) => MATS[key] ?? (MATS[key] = make());
const std = (color, o = {}) => mat(`${color}-${JSON.stringify(o)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o }));

// Vân đan mây: các hàng nan chéo nhau, sáng tối xen kẽ
function wickerTexture() {
  return mat('wicker-tex', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#b07a45';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const odd = (x + y) % 2;
        const grd = g.createLinearGradient(x * 16, y * 16, x * 16 + (odd ? 16 : 0), y * 16 + (odd ? 0 : 16));
        grd.addColorStop(0, '#8c5a2e');
        grd.addColorStop(0.5, odd ? '#d9a466' : '#c99050');
        grd.addColorStop(1, '#8c5a2e');
        g.fillStyle = grd;
        g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 2);
    return t;
  });
}

function mesh(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scl);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Chữ Z bằng ống tròn (ba nét)
function zGeometry() {
  return mat('z-geo', () => {
    const pts = [new THREE.Vector3(-0.05, 0.05, 0), new THREE.Vector3(0.05, 0.05, 0), new THREE.Vector3(-0.05, -0.05, 0), new THREE.Vector3(0.05, -0.05, 0)];
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 24, 0.012, 6, false);
  });
}

export function createCradle(species = 'bunny') {
  const L = LOOK[species] ?? LOOK.bunny;
  const root = new THREE.Group();
  const rock = new THREE.Group(); // giỏ đung đưa
  root.add(rock);

  // Giỏ mây: lòng chảo có thành dày, vành bện tròn, hai quai cong
  const prof = [[0, 0], [0.42, 0], [0.55, 0.06], [0.66, 0.22], [0.7, 0.4], [0.64, 0.4], [0.6, 0.24], [0.5, 0.1], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const wicker = mat('wicker', () => new THREE.MeshStandardMaterial({ map: wickerTexture(), roughness: 0.85 }));
  mesh(rock, new THREE.LatheGeometry(prof, 64), wicker);
  mesh(rock, new THREE.TorusGeometry(0.67, 0.05, 12, 64), std('#a86f3c'), [0, 0.41, 0], [Math.PI / 2, 0, 0]);
  // nơ hồng trước giỏ
  const bowMat = std('#ff8fb3', { roughness: 0.45 });
  for (const s of [-1, 1]) mesh(rock, new THREE.SphereGeometry(0.08, 16, 12), bowMat, [s * 0.09, 0.44, 0.7], [0, 0, s * 0.5], [1.1, 0.7, 0.4]);
  mesh(rock, new THREE.SphereGeometry(0.04, 12, 10), bowMat, [0, 0.44, 0.72]);

  // Gối và chăn: gối kem sau đầu, chăn hồng phồng phủ thân, mép chăn gập lộ mặt trái trắng
  mesh(rock, new THREE.SphereGeometry(0.3, 24, 16), std('#fff6e8'), [0, 0.46, -0.32], [0, 0, 0], [0.9, 0.45, 0.6]);
  const breathe = new THREE.Group();
  breathe.position.set(0, 0.3, 0.12);
  rock.add(breathe);
  const blanket = std('#ffb3cb', { roughness: 0.9 });
  mesh(breathe, new THREE.SphereGeometry(0.5, 32, 20), blanket, [0, 0, 0.05], [0, 0, 0], [1.12, 0.3, 0.85]);
  mesh(breathe, new THREE.TorusGeometry(0.38, 0.06, 10, 40, Math.PI), std('#fff1f5'), [0, 0.08, -0.1], [-1.2, 0, 0], [1.2, 1, 1]);
  // chấm bi trên chăn
  const dot = std('#ffffff');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 0.28 + (i % 3) * 0.08;
    const x = Math.cos(a) * r;
    const z = 0.05 + Math.sin(a) * r * 0.8;
    const y = 0.14 * Math.sqrt(Math.max(0, 1 - (x / 0.57) ** 2 - ((z - 0.05) / 0.47) ** 2));
    mesh(breathe, new THREE.SphereGeometry(0.025, 8, 6), dot, [x, y + 0.005, z], [0, 0, 0], [1, 0.3, 1]);
  }

  // Đầu bé ló ra trên gối, hơi nghiêng như đang ngủ say
  const head = new THREE.Group();
  head.position.set(0, 0.62, -0.08);
  head.rotation.set(-0.15, 0, 0.18);
  rock.add(head);
  const fur = std(L.fur, { roughness: 0.95 });
  mesh(head, new THREE.SphereGeometry(HEAD_R, 32, 24), fur, [0, 0, 0], [0, 0, 0], [1.08, 0.95, 1]);
  if (L.face) mesh(head, new THREE.SphereGeometry(HEAD_R * 0.82, 24, 16), std(L.face, { roughness: 0.95 }), [0, -0.05, 0.08], [0, 0, 0], [1, 0.8, 0.85]);
  // mắt nhắm: hai vòng cung tối
  const lid = std('#3a2a33', { roughness: 0.5 });
  // eyes: chỗ hai mắt để Pet.jsx vẽ nước mắt khi bé buồn
  const eyes = [-1, 1].map((s) => mesh(head, new THREE.TorusGeometry(0.045, 0.011, 6, 16, Math.PI), lid, [s * 0.1, 0.0, HEAD_R * 0.93], [0, 0, Math.PI]));
  const blush = std('#ff9eb8', { roughness: 1, transparent: true, opacity: 0.8 });
  for (const s of [-1, 1]) mesh(head, new THREE.SphereGeometry(0.05, 12, 8), blush, [s * 0.16, -0.06, HEAD_R * 0.84], [0, 0, 0], [1, 0.6, 0.3]);
  mesh(head, new THREE.SphereGeometry(0.022, 10, 8), std('#ff8fa8', { roughness: 0.4 }), [0, -0.05, HEAD_R * 0.98], [0, 0, 0], [1.2, 0.8, 0.8]);
  // tai theo loài
  const inner = std(L.inner, { roughness: 0.9 });
  for (const s of [-1, 1]) {
    if (L.ear === 'long') {
      // tai thỏ dài cụp ra sau gối
      const ear = new THREE.Group();
      ear.position.set(s * 0.1, 0.2, -0.05);
      ear.rotation.set(-1.15, 0, s * -0.25);
      head.add(ear);
      mesh(ear, new THREE.CapsuleGeometry(0.065, 0.32, 8, 16), fur, [0, 0.2, 0], [0, 0, 0], [1, 1, 0.45]);
      mesh(ear, new THREE.CapsuleGeometry(0.04, 0.26, 8, 12), inner, [0, 0.2, 0.025], [0, 0, 0], [1, 1, 0.3]);
    } else if (L.ear === 'point') {
      mesh(head, new THREE.ConeGeometry(0.085, 0.17, 4), fur, [s * 0.15, 0.24, 0], [0, Math.PI / 4, s * -0.35], [1, 1, 0.55]);
      mesh(head, new THREE.ConeGeometry(0.05, 0.11, 4), inner, [s * 0.15, 0.23, 0.03], [0, Math.PI / 4, s * -0.35], [1, 1, 0.4]);
    } else {
      mesh(head, new THREE.SphereGeometry(0.07, 16, 12), fur, [s * 0.17, 0.2, -0.02], [0, 0, 0], [1, 1, 0.5]);
      mesh(head, new THREE.SphereGeometry(0.045, 12, 10), inner, [s * 0.17, 0.2, 0.01], [0, 0, 0], [1, 1, 0.3]);
    }
  }
  if (L.bow) {
    const b = std('#ff7fa8', { roughness: 0.45 });
    for (const s of [-1, 1]) mesh(head, new THREE.SphereGeometry(0.045, 12, 10), b, [0.2 + s * 0.045, 0.18, 0.08], [0, 0, s * 0.5], [1.1, 0.7, 0.4]);
  }
  // bàn tay nhỏ thò ra mép chăn
  for (const s of [-1, 1]) mesh(rock, new THREE.SphereGeometry(0.06, 14, 10), fur, [s * 0.15, 0.42, 0.12], [0, 0, 0], [1, 0.7, 0.9]);

  // Chữ Z bay lên
  const zs = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(zGeometry(), new THREE.MeshBasicMaterial({ color: '#8f7bd8', transparent: true }));
    root.add(m);
    return m;
  });

  function update(t, excited = false) {
    const k = 1 + Math.sin(t * 1.6) * 0.04; // nhịp thở
    breathe.scale.set(1, k, 1);
    head.position.y = 0.62 + (k - 1) * 0.4;
    rock.rotation.z = Math.sin(t * (excited ? 8 : 1.1)) * (excited ? 0.12 : 0.025);
    zs.forEach((z, i) => {
      const p = ((t * 0.35 + i / 3) % 1 + 1) % 1;
      z.position.set(0.25 + p * 0.25 + Math.sin(p * 6) * 0.03, 0.85 + p * 0.55, -0.15);
      z.scale.setScalar(0.6 + p * 0.8);
      z.material.opacity = Math.sin(p * Math.PI);
      z.visible = !excited;
    });
  }
  update(0);
  return { root, head, eyes, update };
}
