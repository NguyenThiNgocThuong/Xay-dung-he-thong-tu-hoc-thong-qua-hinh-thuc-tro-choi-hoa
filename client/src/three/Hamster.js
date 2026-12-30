import * as THREE from 'three';
import { applyFur, canvasTex, disposeTree, envelope, furUniforms, makeFurNoise, plush, smooth } from './fur.js';
import { applyStageLook } from './stageLook.js';

// Thú cưng "Bé Hamster" (dựng theo ảnh mẫu): một khối tròn mập lông dài xù, đáy phẳng ngồi bệt xuống đất;
// nửa trên phủ lông cam, sọc trắng chạy giữa đỉnh đầu xuống trán; mặt và bụng trắng; mắt đen bóng nằm ngay
// dưới mép cam, má hồng to, mũi hồng, miệng chữ Y; tai tròn cam lòng hồng; tay nhỏ trắng đầu hồng ôm trước bụng,
// bàn chân hồng thò ra dưới bụng. "Ăn hạt" (give) thì ôm hạt hướng dương gặm, má phồng lên.
// Cùng giao diện với createBunny(): { root, head, update, setMood, setStage, hop, wave, give, dispose }.
// Kích thước gốc: đáy ở y ≈ 0.03, đỉnh khối tròn y ≈ 1.58, cả tai ≈ 1.8.

const BODY_SCALE = [1.08, 0.92, 1.0];
const CENTER_Y = 0.66; // tâm khối thân
const FLAT_FROM = -0.55; // dưới mức này (trên mặt cầu đơn vị) đáy bị ép phẳng để bé ngồi bệt
const FUR_ROOT = 0xdcd5cc;
const MOOD_TINT = { happy: 0xffffff, normal: 0xffffff, hungry: 0xf3e6d6, sad: 0xd2d2d8 };

const C = {
  white: new THREE.Color(0xfbf8f3),
  orange: new THREE.Color(0xf3c98e),
  orangeDeep: new THREE.Color(0xeeb56f),
};

// Vị trí chi tiết trên mặt cầu đơn vị (trước khi co giãn): mắt nằm ngay dưới mép lông cam như ảnh mẫu
const EYE = { x: 0.33, y: 0.14 };
const NOSE = { x: 0, y: 0.0 };
const MOUTH = { x: 0, y: -0.1 };
const BLUSH = { x: 0.56, y: -0.05 };
const ARM = { x: 0.27, y: -0.42 };

// Màu lông: mép cam phía trước cao ngang trên mắt rồi hạ dần ra sau lưng; sọc trắng giữa đỉnh, rộng dần xuống trán
function bodyColor(x, y, z) {
  const line = y - 0.3 + 0.6 * Math.max(0, -z) + 0.12 * Math.abs(x);
  let orange = smooth(-0.04, 0.06, line);
  if (z > -0.6 && y > 0.26) {
    const w = 0.035 + 0.05 * smooth(0.9, 0.35, y);
    orange *= smooth(w - 0.015, w + 0.015, Math.abs(x));
  }
  return C.white.clone().lerp(C.orange.clone().lerp(C.orangeDeep, smooth(0.55, 1, y)), orange);
}

// Lông dài đều, ngắn lại quanh mắt, mũi, miệng để mặt rõ nét
function bodyFur(x, y, z) {
  if (z <= 0.35) return 1;
  let m = 1;
  m *= smooth(0.13, 0.24, Math.min(Math.hypot(x - EYE.x, y - EYE.y), Math.hypot(x + EYE.x, y - EYE.y)));
  m *= smooth(0.08, 0.2, Math.hypot(x, y + 0.05));
  return Math.max(m, 0.15);
}

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const Z = new THREE.Vector3(0, 0, 1);

export function createHamster() {
  const mouthTex = canvasTex(128, 96, (g) => {
    g.strokeStyle = '#6a3a2c';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(64, 10);
    g.lineTo(64, 44);
    g.moveTo(30, 62);
    g.quadraticCurveTo(48, 60, 64, 44);
    g.quadraticCurveTo(80, 60, 98, 62);
    g.stroke();
  });
  const blushTex = canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,150,160,0.8)');
    grd.addColorStop(0.55, 'rgba(255,165,170,0.38)');
    grd.addColorStop(1, 'rgba(255,175,175,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  });
  // Vỏ hạt hướng dương: nền xám đen có sọc trắng dọc
  const seedTex = canvasTex(64, 64, (g) => {
    g.fillStyle = '#3b3533';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e9e4da';
    for (const x of [12, 30, 48]) g.fillRect(x, 0, 5, 64);
  });
  const noise = makeFurNoise();

  const M = {
    whisker: new THREE.MeshStandardMaterial({ color: 0x8a6a5a, roughness: 0.6 }),
    fur: plush(0xffffff, { vertexColors: true, roughness: 0.85, sheen: 0.5 }),
    pink: plush(0xf6b9bf, { roughness: 0.6 }),
    earIn: plush(0xf3aab4),
    eye: new THREE.MeshPhysicalMaterial({ color: 0x0d0b0b, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    nose: new THREE.MeshPhysicalMaterial({ color: 0xf59aa6, roughness: 0.35, clearcoat: 0.6 }),
    tear: new THREE.MeshPhysicalMaterial({ color: 0x9fd8f5, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }),
    seed: new THREE.MeshPhysicalMaterial({ map: seedTex, roughness: 0.5, clearcoat: 0.3 }),
  };

  const sphere = (r, w = 40, h = 28) => new THREE.SphereGeometry(r, w, h);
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
  function furry(parent, geo, pos, scl, color, fur) {
    const m = add(parent, geo, M.fur, pos, scl);
    m.userData.color = typeof color === 'function' ? color : () => color;
    m.userData.fur = typeof fur === 'function' ? fur : () => fur;
    return m;
  }

  const root = new THREE.Group();
  // rollG đặt ở tâm khối thân để trò "Lăn tròn" quay quanh tâm chứ không quanh đáy
  const rollG = new THREE.Group();
  rollG.position.y = CENTER_Y;
  root.add(rollG);
  const squash = new THREE.Group(); // co giãn, gốc ở đáy; xoay theo con trỏ
  squash.position.y = -CENTER_Y;
  rollG.add(squash);

  // Khối thân tròn (cũng là đầu): mặt cầu đơn vị, phần đáy ép phẳng lại để ngồi bệt
  const bodyGeo = new THREE.SphereGeometry(1, 64, 48);
  {
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < FLAT_FROM) pos.setY(i, FLAT_FROM + (y - FLAT_FROM) * 0.3);
    }
    bodyGeo.computeVertexNormals();
  }
  const blob = new THREE.Group();
  blob.position.set(0, CENTER_Y, 0);
  blob.scale.set(...BODY_SCALE);
  squash.add(blob);
  furry(blob, bodyGeo, [0, 0, 0], [1, 1, 1], bodyColor, bodyFur);

  // Má phồng: hai khối lông nằm sẵn trong thân, phình ra khi ăn hạt
  const cheeks = [1, -1].map((s) => {
    const z = Math.sqrt(1 - 0.5 ** 2 - 0.05 ** 2) * 0.82;
    return furry(blob, sphere(0.34, 32, 24), [s * 0.5 * 0.82, -0.05, z], [0.01, 0.01, 0.01], C.white, 0.8);
  });

  // Các chi tiết mặt gắn vào `face` (cùng tâm với thân nhưng không co giãn) để mắt tròn và nhìn thẳng.
  // onBody(x, y) = điểm trên mặt thân đã co giãn và pháp tuyến thật tại đó.
  const face = new THREE.Group();
  face.position.set(0, CENTER_Y, 0);
  squash.add(face);
  const [sx, sy, sz] = BODY_SCALE;
  const onBody = (x, y) => {
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    return {
      p: new THREE.Vector3(x * sx, y * sy, z * sz),
      n: new THREE.Vector3(x / sx, y / sy, z / sz).normalize(),
    };
  };
  function decal(x, y, w, h, map, lift) {
    const { p, n } = onBody(x, y);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.position.copy(p).addScaledVector(n, lift); // nhô qua lớp lông
    m.quaternion.setFromUnitVectors(Z, n);
    face.add(m);
    return m;
  }

  // Mắt đen bóng, hai đốm sáng; hướng mắt kéo về phía trước để hai mắt cùng nhìn thẳng
  const eyes = [];
  for (const s of [-1, 1]) {
    const { p, n } = onBody(s * EYE.x, EYE.y);
    const dir = n.clone().lerp(Z, 0.5).normalize();
    const eye = new THREE.Group();
    eye.position.copy(p).addScaledVector(dir, 0.01);
    eye.quaternion.setFromUnitVectors(Z, dir);
    face.add(eye);
    add(eye, sphere(0.11, 28, 20), M.eye, [0, 0, 0], [0.85, 1.05, 0.35]).castShadow = false;
    add(eye, sphere(0.034, 12, 8), M.shine, [-0.03, 0.045, 0.04]).castShadow = false;
    add(eye, sphere(0.017, 10, 8), M.shine, [0.032, -0.035, 0.04]).castShadow = false;
    eyes.push(eye);
  }
  const blushes = [1, -1].map((s) => decal(s * BLUSH.x, BLUSH.y, 0.46, 0.36, blushTex, 0.07));
  {
    const { p, n } = onBody(NOSE.x, NOSE.y);
    const nose = add(face, sphere(0.055, 16, 12), M.nose, [0, 0, 0], [1.3, 0.85, 0.8]);
    nose.position.copy(p).addScaledVector(n, 0.03);
    nose.castShadow = false;
  }
  const mouth = decal(MOUTH.x, MOUTH.y, 0.17, 0.13, mouthTex, 0.03);

  // Ria mép: ba sợi mỗi bên mũi, chỉ hamster trưởng thành mới có
  const whiskers = new THREE.Group();
  {
    const { p, n } = onBody(NOSE.x, NOSE.y);
    whiskers.position.copy(p).addScaledVector(n, 0.02);
    whiskers.quaternion.setFromUnitVectors(Z, n.clone().lerp(Z, 0.5).normalize());
    face.add(whiskers);
    const geo = new THREE.CylinderGeometry(0.006, 0.003, 0.42, 5).rotateZ(Math.PI / 2).translate(0.24, 0, 0);
    for (const s of [-1, 1]) {
      for (const a of [-0.22, 0, 0.22]) {
        const w = new THREE.Mesh(geo, M.whisker);
        w.position.set(s * 0.08, -0.03, 0);
        w.rotation.set(0, s > 0 ? -0.25 : Math.PI + 0.25, a * (s > 0 ? 1 : -1));
        w.castShadow = false;
        whiskers.add(w);
      }
    }
  }

  // Giọt nước mắt khi buồn
  const tearBase = (() => {
    const { p, n } = onBody(EYE.x + 0.05, EYE.y - 0.13);
    return p.addScaledVector(n, 0.05);
  })();
  const tear = add(face, sphere(0.035, 12, 8), M.tear, tearBase.toArray(), [0.8, 1.2, 0.6]);
  tear.castShadow = false;
  tear.visible = false;

  // Tai tròn cam lòng hồng trên đỉnh hai bên
  const ears = [];
  for (const s of [-1, 1]) {
    const { p, n } = onBody(s * 0.5, 0.78);
    const pivot = new THREE.Group();
    pivot.position.copy(p).addScaledVector(n, -0.08);
    pivot.userData.base = { z: -s * 0.35, side: s };
    pivot.rotation.set(-0.1, s * 0.3, -s * 0.35);
    face.add(pivot);
    furry(pivot, sphere(0.2, 32, 24), [0, 0.13, 0], [1, 1, 0.45], C.orange, 0.5);
    add(pivot, sphere(0.13, 24, 16), M.earIn, [0, 0.12, 0.07], [1, 1, 0.25]).castShadow = false;
    ears.push(pivot);
  }

  // Tay nhỏ trắng đầu hồng ôm trước bụng; xoay quanh vai để vẫy hoặc ôm hạt lên miệng
  const arms = [];
  for (const s of [-1, 1]) {
    const { p, n } = onBody(s * ARM.x, ARM.y);
    const shoulder = new THREE.Group();
    shoulder.position.copy(p).addScaledVector(n, 0.02);
    shoulder.position.y += CENTER_Y;
    squash.add(shoulder);
    furry(shoulder, new THREE.CapsuleGeometry(0.075, 0.12, 8, 16), [0, -0.08, 0.04], [1, 1, 1], C.white, 0.45);
    add(shoulder, sphere(0.07, 24, 16), M.pink, [0, -0.17, 0.06], [1, 0.85, 1]);
    arms.push(shoulder);
  }
  // Hạt hướng dương bé ôm khi ăn
  const seedBaseY = CENTER_Y + MOUTH.y * sy - 0.12;
  const seed = add(squash, sphere(0.09, 24, 16), M.seed, [0, seedBaseY, 1.08], [0.55, 1, 0.35], [0, 0, 0.3]);
  seed.visible = false;

  // Bàn chân hồng thò ra dưới bụng, chạm sát đáy thân
  for (const s of [-1, 1]) add(squash, sphere(0.12, 24, 16), M.pink, [s * 0.3, 0.06, 0.8], [1, 0.5, 1.35]);
  // Đuôi bé xíu
  furry(squash, sphere(0.09, 20, 14), [0, 0.35, -0.98], [1, 1, 1], C.orange, 0.7);

  const furU = furUniforms(noise, 0.075);
  const furLayers = applyFur(squash, M.fur, furU, { vertexColors: true });

  /* ---------- Trạng thái và hoạt ảnh ---------- */
  const state = { mood: 'normal', hopT: -1, waveT: -1, eatT: -1, rollT: -1, puff: 0, puffHold: 0, blinkT: -1, nextBlink: 1.6, nextHappyHop: 3 };
  const raycaster = new THREE.Raycaster();
  const look = new THREE.Vector3();
  const center = new THREE.Vector3();
  const EAT_DUR = 2.6;

  function setMood(mood) {
    state.mood = mood;
    const tint = new THREE.Color(MOOD_TINT[mood] ?? 0xffffff);
    M.fur.color.setHex(FUR_ROOT).multiply(tint);
    furLayers.forEach((m) => m.color.copy(tint));
    tear.visible = false; // khóc vẽ ở Pet.jsx (Tears, nước mắt cả hai mắt)
    blushes.forEach((b) => (b.material.opacity = mood === 'sad' ? 0.45 : 1));
  }
  // Tỉ lệ mặt/mắt/tai/lông theo giai đoạn (stageLook.js); hamster không có đuôi, mặt to lên thay cho đầu
  // Thêm dấu hiệu: hamster con má lép, thiếu niên má hơi phúng, trưởng thành má phúng phính và có ria mép
  function setStage(stage) {
    applyStageLook({ head: face, eyes, ears, furU }, stage);
    state.basePuff = stage === 'baby' ? 0 : stage === 'teen' ? 0.18 : 0.38;
    whiskers.visible = stage === 'adult';
  }

  const hop = () => {
    if (state.hopT < 0) state.hopT = 0;
  };
  const wave = () => {
    if (state.waveT < 0) state.waveT = 0;
  };
  const give = () => {
    if (state.eatT < 0) state.eatT = 0;
  };

  function update(dt, t, { excited = false, pointer = null, camera = null } = {}) {
    const { mood } = state;
    const sad = mood === 'sad';
    const hungry = mood === 'hungry';

    if (excited) {
      hop();
      wave();
    } else if (mood === 'happy') {
      state.nextHappyHop -= dt;
      if (state.nextHappyHop <= 0) {
        hop();
        state.nextHappyHop = 3 + Math.random() * 3;
      }
    }

    // Ăn hạt: hai tay ôm hạt đưa lên miệng gặm, má phồng dần rồi giữ một lúc mới xẹp
    let eat = 0;
    let nibble = 0;
    if (state.eatT >= 0) {
      state.eatT += dt;
      const k = Math.min(state.eatT / EAT_DUR, 1);
      eat = envelope(k, 0.2);
      nibble = Math.sin(state.eatT * 28) * 0.06 * eat;
      state.puff = Math.max(state.puff, smooth(0.25, 0.85, k));
      if (k >= 1) {
        state.eatT = -1;
        state.puffHold = 4;
      }
    } else if (state.puffHold > 0) state.puffHold -= dt;
    else state.puff = Math.max(0, state.puff - dt * 0.5);
    seed.visible = eat > 0.3 && state.eatT >= 0 && state.eatT / EAT_DUR < 0.75;
    cheeks.forEach((c) => c.scale.setScalar(0.01 + Math.max(state.puff, state.basePuff ?? 0)));
    seed.position.y = seedBaseY + 0.1 * eat + nibble * 0.3;

    // Vẫy tay phải
    let w = 0;
    let wig = 0;
    if (state.waveT >= 0) {
      state.waveT += dt;
      const k = Math.min(state.waveT / 1.6, 1);
      w = envelope(k, 0.2);
      wig = Math.sin(state.waveT * 14) * 0.4 * w;
      if (k >= 1) state.waveT = -1;
    }
    arms.forEach((a, i) => {
      const s = i === 0 ? 1 : -1;
      const toMouth = -1.2 * eat + nibble;
      const raise = i === 0 ? -2.2 * w : 0; // tay phải giơ lên vẫy
      a.rotation.x = toMouth + raise + Math.sin(t * 2 + i) * 0.04;
      a.rotation.z = s * (0.2 + 0.35 * eat) + (i === 0 ? wig : 0);
    });

    // Nhảy có co giãn (khối tròn nên co giãn rõ hơn)
    let y = 0;
    let sqy = 1;
    let earLag = 0;
    if (state.hopT >= 0) {
      state.hopT += dt;
      const p = Math.min(state.hopT / 0.7, 1);
      if (p < 0.2) sqy = 1 - 0.2 * Math.sin((p / 0.2) * Math.PI);
      else if (p < 0.82) {
        const k = (p - 0.2) / 0.62;
        y = 1.5 * k * (1 - k);
        sqy = 1 + 0.12 * Math.sin(k * Math.PI);
        earLag = 0.4 * Math.sin(k * Math.PI);
      } else sqy = 1 - 0.16 * Math.sin(((p - 0.82) / 0.18) * Math.PI);
      if (p >= 1) state.hopT = -1;
    }
    const breath = 1 + Math.sin(t * (sad || hungry ? 1.5 : 2.8)) * 0.015;
    const slump = sad ? 0.95 : hungry ? 0.97 : 1; // buồn/đói thì xẹp xuống một chút
    root.position.y = y;
    const side = 1 / Math.sqrt(sqy * slump);
    squash.scale.set(side, sqy * breath * slump, side);

    // Cả người xoay theo con trỏ; buồn thì cúi xuống
    let yaw = 0;
    let pitch = 0;
    if (pointer && camera) {
      face.getWorldPosition(center);
      raycaster.setFromCamera(pointer, camera);
      raycaster.ray.at(camera.position.distanceTo(center), look);
      squash.worldToLocal(look).sub(face.position);
      yaw = clamp(Math.atan2(look.x, look.z), -0.7, 0.7);
      pitch = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.12, 0.12);
    }
    if (sad) pitch = 0.15;
    squash.rotation.y += (yaw - squash.rotation.y) * 0.06;
    squash.rotation.x += (pitch - squash.rotation.x) * 0.06;
    squash.rotation.z = Math.sin(t * 1.3) * 0.025;

    // Lăn tròn: lộn một vòng về phía trước rồi lăn về chỗ cũ
    if (state.rollT >= 0) {
      state.rollT += dt;
      const k = Math.min(state.rollT / 1.4, 1);
      rollG.rotation.x = Math.PI * 2 * smooth(0, 1, k);
      rollG.position.z = Math.sin(k * Math.PI) * 0.7;
      if (k >= 1) {
        state.rollT = -1;
        rollG.rotation.x = 0;
        rollG.position.z = 0;
      }
    }

    // Tai: rung khi nhảy, cụp ra sau khi buồn
    ears.forEach((e) => {
      const { z, side: s } = e.userData.base;
      e.rotation.x = -0.1 + earLag + (sad ? 0.5 : hungry ? 0.2 : 0) + Math.sin(t * 1.5 + s) * 0.03;
      e.rotation.z = z - s * (sad ? 0.3 : 0);
    });

    // Chớp mắt; khi gặm hạt thì híp mắt, buồn thì lim dim
    state.nextBlink -= dt;
    if (state.nextBlink <= 0 && state.blinkT < 0) {
      state.blinkT = 0;
      state.nextBlink = 2 + Math.random() * 3;
    }
    let ey = sad ? 0.55 : lerp(1, 0.35, eat);
    if (state.blinkT >= 0) {
      state.blinkT += dt;
      ey *= 1 - 0.92 * Math.sin(Math.min(state.blinkT / 0.15, 1) * Math.PI);
      if (state.blinkT > 0.15) state.blinkT = -1;
    }
    eyes.forEach((e) => (e.scale.y = ey * (e.userData.size ?? 1)));
    mouth.scale.y = 1 + Math.abs(nibble) * 4;
    tear.position.y = tearBase.y - ((t * 0.12) % 0.18);

    furU.uTime.value = t;
    return { hopHeight: y };
  }

  const dispose = () => disposeTree(root, [mouthTex, blushTex, seedTex, noise]);

  setMood('normal');
  // Phụ kiện gắn vào nhóm mặt (tâm khối thân, không co giãn); Pet.jsx đặt lại vị trí theo từng loại phụ kiện
  // Trò chơi riêng: eat = ăn hạt (má phồng), roll = lăn tròn, wave = vẫy tay
  const play = (id) => {
    if (id === 'eat') give();
    else if (id === 'roll') {
      if (state.rollT < 0) state.rollT = 0;
    } else if (id === 'wave') wave();
    else hop();
  };

  return { root, head: face, eyes, update, setMood, setStage, hop, wave, give, play, dispose };
}
