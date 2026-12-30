import * as THREE from 'three';
import { applyFur, canvasTex, disposeTree, envelope, furUniforms, makeFurNoise, plush, smooth } from './fur.js';
import { applyStageLook } from './stageLook.js';

// Thú cưng "Thỏ Cúc Họa Mi": thỏ trắng lông xù mặc áo len xanh, cầm bó hoa cúc họa mi.
// Dựng bằng three.js thuần (không JSX) vì lông xù cần chèn shader và nhân bản lưới theo từng lớp vỏ.
// createBunny() trả về { root, head, update, setMood, setStage, hop, dispose }; Pet.jsx gọi update mỗi khung hình.
// Kích thước gốc: chân ở y = 0, đỉnh tai khoảng y = 3.3 (Pet.jsx thu nhỏ theo giai đoạn).


function makeTextures() {
  const fur = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 110 + Math.random() * 145;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
  fur.wrapS = fur.wrapT = THREE.RepeatWrapping;
  fur.repeat.set(5, 5);

  // Vân áo len: các mũi đan nổi
  const knit = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      for (let y = 0; y < h; y += 12) {
        g.fillStyle = '#e8e8e8';
        g.beginPath();
        g.ellipse(x + 8, y + 6, 5, 7, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, false);
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
  knit.repeat.set(4, 3);

  const blush = canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,150,150,0.6)');
    grd.addColorStop(0.55, 'rgba(255,165,160,0.28)');
    grd.addColorStop(1, 'rgba(255,175,170,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  });

  const mouth = canvasTex(128, 96, (g) => {
    g.strokeStyle = '#a0605a';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(64, 14);
    g.lineTo(64, 40);
    g.moveTo(26, 34);
    g.quadraticCurveTo(44, 64, 64, 40);
    g.quadraticCurveTo(84, 64, 102, 34);
    g.stroke();
  });

  const noise = makeFurNoise();
  return { fur, knit, blush, mouth, noise };
}

const HEAD_R = 0.62;
const FUR_ROOT = 0xe2dcd3; // màu chân lông (lớp trong cùng), các lớp vỏ sáng dần ra ngoài
const FUR_TIP = 0xfbf8f3;

// Màu lông theo tâm trạng: buồn thì xám nhạt, đói thì hơi ngả vàng
const MOOD_TINT = { happy: 0xffffff, normal: 0xffffff, hungry: 0xf4e6d4, sad: 0xd6d2da };

// Mặt: lông ngắn dần về phía trước, trọc quanh mắt, mũi, miệng, má
function headMask(x, y, z) {
  if (z <= 0) return 1;
  let m = 1 - 0.45 * smooth(0.25, 0.85, z / HEAD_R);
  m *= smooth(0.14, 0.21, Math.min(Math.hypot(x - 0.24, y), Math.hypot(x + 0.24, y)));
  m *= smooth(0.08, 0.16, Math.hypot(x, y + 0.16));
  m *= smooth(0.1, 0.19, Math.hypot(Math.abs(x) - 0.36, y + 0.17));
  return m;
}

// Tai: mặt trong màu hồng không có lông
function earMask(x, y, z) {
  if (z <= 0) return 0.7;
  const e = (x / 0.5 / 0.62) ** 2 + (y / 0.5 / 0.8) ** 2;
  return 0.7 * smooth(0.85, 1.3, e);
}

const lerp = THREE.MathUtils.lerp;
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);

export function createBunny() {
  const tex = makeTextures();
  const M = {
    fur: plush(FUR_ROOT, { bumpMap: tex.fur, bumpScale: 0.6 }),
    earIn: plush(0xf6b4b4, { bumpMap: tex.fur, bumpScale: 0.3 }),
    sweater: plush(0xa3cd77, { bumpMap: tex.knit, bumpScale: 2.2 }),
    strap: plush(0x8fbc62, { bumpMap: tex.knit, bumpScale: 1.2 }),
    button: new THREE.MeshPhysicalMaterial({ color: 0x6f9a45, roughness: 0.35, clearcoat: 0.6 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x4f9a83, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 }),
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x0f1c17, roughness: 0.05, clearcoat: 1 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    nose: new THREE.MeshPhysicalMaterial({ color: 0xf29a9a, roughness: 0.4 }),
    tear: new THREE.MeshPhysicalMaterial({ color: 0x9fd8f5, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }),
    petal: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, sheen: 0.4, side: THREE.DoubleSide }),
    center: new THREE.MeshPhysicalMaterial({ color: 0xf2c43c, roughness: 0.7, bumpMap: tex.fur, bumpScale: 1.5 }),
    stem: new THREE.MeshPhysicalMaterial({ color: 0x6f9e3c, roughness: 0.6 }),
    bud: plush(0x9cc35f, { bumpMap: tex.fur, bumpScale: 0.4 }),
  };
  const sphere = (r) => new THREE.SphereGeometry(r, 48, 32);
  function add(parent, geo, mat, pos = [0, 0, 0], scl = [1, 1, 1], rot = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scl);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ---------- Thân ---------- */
  const root = new THREE.Group(); // nhảy
  const squash = new THREE.Group(); // co giãn, gốc ở chân
  root.add(squash);

  for (const s of [-1, 1]) {
    add(squash, sphere(0.22), M.fur, [s * 0.2, 0.3, 0]);
    add(squash, sphere(0.18), M.fur, [s * 0.21, 0.1, 0.1], [0.95, 0.58, 1.3]);
  }
  const tail = add(squash, sphere(0.2), M.fur, [0, 0.55, -0.45]);
  tail.userData.fur = () => 1.8; // đuôi lông dài nhất

  // Áo len, cúc áo, dây đeo chéo, cổ áo
  add(squash, sphere(0.5), M.sweater, [0, 0.76, 0], [1, 1.05, 0.9]);
  const button = add(squash, sphere(0.04), M.button, [0, 0.66, 0.445], [1, 1, 0.5]);
  const strap = add(squash, new THREE.TorusGeometry(0.47, 0.042, 12, 64), M.strap, [0, 0.86, 0], [1.04, 1, 0.93]);
  strap.rotation.set(Math.PI / 2, -0.85, 0);
  add(squash, new THREE.TorusGeometry(0.28, 0.07, 16, 48), M.sweater, [0, 1.17, 0.02], [1, 1, 0.9], [Math.PI / 2, 0, 0]);

  function makeArm(s) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.42, 1.04, 0.06);
    squash.add(arm);
    add(arm, new THREE.CapsuleGeometry(0.12, 0.16, 8, 24), M.fur, [0, -0.15, 0]);
    add(arm, sphere(0.13), M.fur, [0, -0.34, 0], [1, 0.9, 1]);
    const anchor = new THREE.Object3D();
    anchor.position.set(0, -0.34, 0);
    arm.add(anchor);
    return { arm, anchor };
  }
  const armL = makeArm(-1); // tay vẫy
  const armR = makeArm(1); // tay cầm hoa

  /* ---------- Đầu ---------- */
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0.02);
  squash.add(head);
  const face = new THREE.Group();
  face.scale.set(1.13, 0.95, 1);
  head.add(face);
  add(face, sphere(HEAD_R), M.fur).userData.fur = headMask;

  const surf = (x, y) => {
    const p = new THREE.Vector3(x, y, Math.sqrt(HEAD_R ** 2 - x * x - y * y));
    return { p, n: p.clone().normalize() };
  };
  function decal(x, y, w, h, map, lift = 0.006) {
    const { p, n } = surf(x, y);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.position.copy(p).addScaledVector(n, lift);
    m.quaternion.setFromUnitVectors(Z, n);
    face.add(m);
    return m;
  }

  // Mắt xanh lục bảo to tròn, má hồng
  const eyes = [];
  const blushes = [];
  for (const s of [-1, 1]) {
    const { p, n } = surf(s * 0.24, 0.0);
    const eye = new THREE.Group();
    eye.position.copy(p).addScaledVector(n, -0.016);
    eye.quaternion.setFromUnitVectors(Z, n);
    face.add(eye);
    add(eye, sphere(0.125), M.pupil, [0, 0, 0], [0.86, 1, 0.4]).castShadow = false;
    add(eye, sphere(0.1), M.iris, [0, -0.01, 0.012], [0.86, 0.95, 0.4]).castShadow = false;
    add(eye, sphere(0.055), M.pupil, [0, 0, 0.028], [0.86, 1, 0.4]).castShadow = false;
    add(eye, sphere(0.034), M.shine, [-0.03, 0.045, 0.05]).castShadow = false;
    add(eye, sphere(0.016), M.shine, [0.035, -0.045, 0.05]).castShadow = false;
    eyes.push(eye);
    blushes.push(decal(s * 0.36, -0.17, 0.3, 0.24, tex.blush));
  }
  {
    const { p, n } = surf(0, -0.1);
    const nose = add(face, sphere(0.034), M.nose, [0, 0, 0], [1.4, 0.85, 0.7]);
    nose.position.copy(p);
    nose.quaternion.setFromUnitVectors(Z, n);
    decal(0, -0.19, 0.17, 0.13, tex.mouth);
  }
  // Giọt nước mắt khi buồn
  const tear = add(face, sphere(0.035), M.tear, [0, 0, 0], [0.8, 1.2, 0.6]);
  tear.position.copy(surf(0.27, -0.14).p);
  tear.castShadow = false;
  tear.visible = false;

  // Tai dài: một bên dựng, một bên nghiêng ra ngoài
  const ears = [];
  for (const [s, rz, rx] of [
    [-1, 0.12, -0.12],
    [1, -0.5, 0.1],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.24, 0.42, -0.08);
    pivot.userData.base = { x: rx, z: rz, side: s };
    pivot.rotation.set(rx, s * 0.25, rz);
    head.add(pivot);
    add(pivot, sphere(0.5), M.fur, [0, 0.58, 0], [0.42, 1.22, 0.2]).userData.fur = earMask;
    add(pivot, sphere(0.5), M.earIn, [0, 0.58, 0.07], [0.26, 0.98, 0.09]).castShadow = false;
    ears.push(pivot);
  }

  /* ---------- Bó hoa cúc họa mi ---------- */
  const petalGeo = new THREE.SphereGeometry(1, 16, 10);
  function daisy() {
    const g = new THREE.Group();
    add(g, sphere(0.055), M.center, [0, 0, 0.012], [1, 1, 0.55]);
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, M.petal);
      p.scale.set(0.03, 0.085, 0.01);
      p.position.set(Math.cos(a) * 0.115, Math.sin(a) * 0.115, (i % 2) * 0.006 - 0.004);
      p.rotation.z = a - Math.PI / 2;
      p.castShadow = true;
      g.add(p);
    }
    return g;
  }
  function stem(parent, a, b, r = 0.011) {
    const m = add(parent, new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), M.stem);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
  }
  const bouquet = new THREE.Group();
  squash.add(bouquet);
  const flowers = [
    [0, 0.6, 0.04], [0.21, 0.54, 0.1], [-0.2, 0.53, 0.08], [0.1, 0.5, 0.27], [-0.1, 0.48, 0.27],
    [0.27, 0.44, -0.1], [-0.26, 0.44, -0.08], [0.03, 0.56, -0.2], [0.3, 0.4, 0.22], [-0.29, 0.39, 0.2],
    [0.17, 0.62, -0.06], [-0.15, 0.6, -0.1], [0.0, 0.44, 0.34],
  ];
  flowers.forEach(([x, y, z], i) => {
    const top = new THREE.Vector3(x, y, z);
    const d = daisy();
    d.position.copy(top);
    d.quaternion.setFromUnitVectors(Z, new THREE.Vector3(x * 2, 0.7, z * 2 + 0.35).normalize());
    d.scale.setScalar(1.15 + ((i * 37) % 10) / 40); // cố định theo chỉ số để hoa không đổi cỡ mỗi lần dựng lại
    bouquet.add(d);
    const mid = new THREE.Vector3(x * 0.12, 0, z * 0.12);
    stem(bouquet, mid, top);
    stem(bouquet, new THREE.Vector3(x * 0.1, -0.55, z * 0.1), mid);
  });
  for (const [x, y, z] of [[0.15, 0.34, 0.24], [-0.13, 0.33, 0.22], [0.3, 0.3, 0.06], [-0.28, 0.3, 0.0], [0.02, 0.36, 0.3], [0.12, 0.4, -0.24], [-0.1, 0.38, -0.24]]) {
    const top = new THREE.Vector3(x, y, z);
    add(bouquet, sphere(0.05), M.bud, top.toArray(), [1, 1.15, 1]);
    const mid = new THREE.Vector3(x * 0.12, 0, z * 0.12);
    stem(bouquet, mid, top, 0.009);
    stem(bouquet, new THREE.Vector3(x * 0.1, -0.55, z * 0.1), mid, 0.009);
  }

  // Bông cúc cài bên tai trái: dấu hiệu thỏ đã trưởng thành
  const earDaisy = daisy();
  earDaisy.position.set(-0.4, 0.4, 0.22);
  earDaisy.rotation.set(-0.2, -0.5, 0.3);
  earDaisy.scale.setScalar(1.25);
  head.add(earDaisy);

  /* ---------- Lông xù (shell texturing) ----------
     Mỗi lưới lông vẽ thêm FUR_LAYERS lớp vỏ đẩy dần ra theo pháp tuyến; furMask quyết định độ dài lông tại từng đỉnh. */
  const furU = furUniforms(tex.noise, 0.055);
  const furLayers = applyFur(squash, M.fur, furU, { color: FUR_TIP });

  /* ---------- Trạng thái và hoạt ảnh ---------- */
  const state = { mood: 'normal', holdsBouquet: true, hopT: -1, waveT: -1, giveT: -1, blinkT: -1, nextBlink: 1.4, twitchT: -1, nextTwitch: 3, nextHappyHop: 3 };
  const tmp = new THREE.Vector3();
  const ARM_R_HOLD = new THREE.Euler(0.55, 0, 2.2);
  const ARM_R_GIVE = new THREE.Euler(-1.55, 0, 0.75);
  const ARM_R_REST = new THREE.Euler(0.15, 0, 0.35);
  const ARM_L_REST = new THREE.Euler(0.15, 0, -0.35);

  const tipColor = new THREE.Color();
  function setMood(mood) {
    state.mood = mood;
    const tint = new THREE.Color(MOOD_TINT[mood] ?? 0xffffff);
    M.fur.color.setHex(FUR_ROOT).multiply(tint);
    tipColor.setHex(FUR_TIP).multiply(tint);
    furLayers.forEach((m) => m.color.copy(tipColor));
    tear.visible = false; // khóc vẽ ở Pet.jsx (Tears, nước mắt cả hai mắt)
    blushes.forEach((b) => (b.material.opacity = mood === 'sad' ? 0.4 : 1));
  }

  // Thỏ con (baby) chưa cầm hoa; thiếu niên (teen) ôm bó cúc nhỏ, trưởng thành ôm bó to. Tỉ lệ đầu/mắt/tai/đuôi/lông
  // theo giai đoạn ở stageLook.js
  function setStage(stage) {
    state.holdsBouquet = stage === 'teen' || stage === 'adult';
    bouquet.visible = state.holdsBouquet;
    bouquet.scale.setScalar(stage === 'teen' ? 0.72 : 1);
    applyStageLook({ head, eyes, ears, tails: [tail], furU }, stage);
    // Trang phục theo tuổi: bé con mặc đồ liền thân hồng phấn (không dây đeo, không cúc), thiếu niên áo len xanh có dây
    // đeo cặp đi học, trưởng thành áo len xanh và bông cúc cài tai. Bé con tai cụp xuống hai bên kiểu thỏ tai cụp.
    M.sweater.color.setHex(stage === 'baby' ? 0xffc4d8 : 0xa3cd77);
    strap.visible = button.visible = stage !== 'baby';
    earDaisy.visible = stage === 'adult';
    state.lop = stage === 'baby' ? 1 : stage === 'teen' ? 0.25 : 0;
  }

  const hop = () => {
    if (state.hopT < 0) state.hopT = 0;
  };
  const wave = () => {
    if (state.waveT < 0) state.waveT = 0;
  };
  const give = () => {
    if (state.giveT < 0 && state.holdsBouquet) state.giveT = 0;
  };

  // excited: đang được chơi cùng, nhảy liên tục và vẫy tay
  function update(dt, t, { excited = false } = {}) {
    const { mood } = state;
    const sad = mood === 'sad';
    const hungry = mood === 'hungry';

    if (excited) {
      hop();
      wave();
    } else if (mood === 'happy') {
      // Vui thì thỉnh thoảng tự nhảy lên
      state.nextHappyHop -= dt;
      if (state.nextHappyHop <= 0) {
        hop();
        state.nextHappyHop = 3 + Math.random() * 3;
      }
    }

    // Tặng hoa: đưa bó hoa ra trước, nghiêng người và đầu
    let g = 0;
    if (state.giveT >= 0) {
      state.giveT += dt;
      const k = Math.min(state.giveT / 2.6, 1);
      g = envelope(k);
      if (k >= 1) state.giveT = -1;
    }
    const restR = state.holdsBouquet ? ARM_R_HOLD : ARM_R_REST;
    armR.arm.rotation.set(lerp(restR.x, ARM_R_GIVE.x, g), 0, lerp(restR.z, ARM_R_GIVE.z, g) + Math.sin(t * 1.6) * 0.04);
    squash.rotation.x = 0.14 * g + (sad ? 0.08 : 0);
    squash.rotation.y = -0.3 * g;

    // Vẫy tay trái
    let w = 0;
    let wig = 0;
    if (state.waveT >= 0) {
      state.waveT += dt;
      const k = Math.min(state.waveT / 1.6, 1);
      w = envelope(k, 0.2);
      wig = Math.sin(state.waveT * 14) * 0.35 * w;
      if (k >= 1) state.waveT = -1;
    }
    armL.arm.rotation.set(ARM_L_REST.x - 0.3 * w, 0, lerp(ARM_L_REST.z, -2.5, w) + wig + Math.sin(t * 1.6 + 1) * 0.03);

    // Nhảy có co giãn
    let y = 0;
    let sy = 1;
    let earLag = 0;
    if (state.hopT >= 0) {
      state.hopT += dt;
      const p = Math.min(state.hopT / 0.75, 1);
      if (p < 0.2) sy = 1 - 0.16 * Math.sin((p / 0.2) * Math.PI);
      else if (p < 0.82) {
        const k = (p - 0.2) / 0.62;
        y = 2.4 * k * (1 - k);
        sy = 1 + 0.1 * Math.sin(k * Math.PI);
        earLag = 0.45 * Math.sin(k * Math.PI);
      } else sy = 1 - 0.13 * Math.sin(((p - 0.82) / 0.18) * Math.PI);
      if (p >= 1) state.hopT = -1;
    }
    const breath = 1 + Math.sin(t * (hungry || sad ? 1.2 : 2.1)) * 0.012;
    root.position.y = y;
    const side = 1 / Math.sqrt(sy);
    squash.scale.set(side, sy * breath, side);

    // Bó hoa bám theo bàn tay phải
    if (state.holdsBouquet) {
      armR.anchor.getWorldPosition(tmp);
      squash.worldToLocal(tmp);
      bouquet.position.copy(tmp).add(new THREE.Vector3(0.02, 0.06, 0.03));
      bouquet.rotation.set(-0.1 + 0.6 * g, 0, -0.22 + 0.15 * g + Math.sin(t * 1.6) * 0.03);
    }

    // Đầu lắc lư (buồn thì cúi xuống), tai đung đưa (buồn/đói thì cụp), chớp mắt
    head.rotation.z = Math.sin(t * 1.1) * 0.06 + 0.12 * g;
    head.rotation.y = Math.sin(t * 0.6) * 0.1;
    head.rotation.x = Math.sin(t * 2.1 + 1) * 0.02 + 0.08 * g + (sad ? 0.28 : hungry ? 0.1 : 0);
    state.nextTwitch -= dt;
    if (state.nextTwitch <= 0 && state.twitchT < 0) {
      state.twitchT = 0;
      state.nextTwitch = 2.5 + Math.random() * 3.5;
    }
    let tw = 0;
    if (state.twitchT >= 0) {
      state.twitchT += dt;
      tw = Math.sin(Math.min(state.twitchT / 0.3, 1) * Math.PI) * 0.35;
      if (state.twitchT > 0.3) state.twitchT = -1;
    }
    const droop = sad ? 1.0 : hungry ? 0.45 : 0;
    ears.forEach((e, i) => {
      const b = e.userData.base;
      const lop = state.lop ?? 0; // thỏ con: tai rủ xuống hai bên má
      e.rotation.x = b.x + earLag + droop * 0.5 + lop * 0.25 + Math.sin(t * 1.3 + i * 2) * 0.04 + (i === 1 && !sad ? tw : 0);
      e.rotation.z = b.z - b.side * (droop * 0.9 + lop * 1.75) + Math.sin(t * 1.1 + i) * 0.05;
    });
    state.nextBlink -= dt;
    if (state.nextBlink <= 0 && state.blinkT < 0) {
      state.blinkT = 0;
      state.nextBlink = 2 + Math.random() * 3;
    }
    let ey = sad ? 0.6 : 1; // buồn thì mắt lim dim
    if (state.blinkT >= 0) {
      state.blinkT += dt;
      ey *= 1 - 0.92 * Math.sin(Math.min(state.blinkT / 0.15, 1) * Math.PI);
      if (state.blinkT > 0.15) state.blinkT = -1;
    }
    eyes.forEach((e) => (e.scale.y = ey * (e.userData.size ?? 1)));
    tear.position.y = surf(0.27, -0.14).p.y - ((t * 0.12) % 0.18);

    furU.uTime.value = t;
    return { hopHeight: y };
  }

  const dispose = () => disposeTree(root, Object.values(tex));

  setMood('normal');
  // Trò chơi riêng (khay "Chơi" ở trang Thú cưng): give = tặng hoa (thỏ con chưa cầm hoa thì nhảy), wave = vẫy tay, hop = nhảy cao
  const play = (id) => {
    if (id === 'give' && state.holdsBouquet) give();
    else if (id === 'wave') wave();
    else hop();
  };

  return { root, head, eyes, update, setMood, setStage, hop, wave, give, play, dispose };
}
