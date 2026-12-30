import * as THREE from 'three';
import { applyFur, canvasTex, disposeTree, envelope, furUniforms, makeFurNoise, plush, smooth } from './fur.js';
import { applyStageLook, scaleFrom } from './stageLook.js';

// Thú cưng "Cún Bông" (dựng theo ảnh mẫu): cún Phốc Sóc trắng muốt lông bông xù, đầu to tròn, tai nhỏ dựng nhọn lòng hồng,
// mắt to tròn xanh dương long lanh, mũi đen nhỏ, miệng cười thè lưỡi hồng, ngực có bờm lông xù, đuôi chùm cong lên lưng.
// Màu lông tô theo từng đỉnh (vertex color), lông xù dùng chung fur.js với thỏ.
// createPuppy() trả về cùng giao diện với createBunny(): { root, head, update, setMood, setStage, hop, wave, give, dispose }
// (wave = vẫy đuôi, give = nghiêng đầu "hả?"). Kích thước gốc: chân ở y = 0, đỉnh đầu khoảng y = 2.05.

const HEAD_R = 0.55;
const FUR_ROOT = 0xe4dfe6; // gốc lông ngả lạnh nhẹ để lông trắng có chiều sâu
const MOOD_TINT = { happy: 0xffffff, normal: 0xffffff, hungry: 0xf2e4d2, sad: 0xcfd0d6 };

const C = {
  white: new THREE.Color(0xfefcfa),
  cream: new THREE.Color(0x808080), // vùng khuất (dưới bụng, sau gáy) hơi ngà
  paw: new THREE.Color(0xf4b3c0), // bàn chân hồng nhạt
};

// Màu đầu: trắng, dưới cằm và sau gáy hơi ngà
function headColor(x, y, z) {
  return C.white.clone().lerp(C.cream, 0.7 * Math.max(smooth(-0.3, -0.5, y), smooth(-0.1, -0.45, z)));
}
// Lông đầu dài bông, quanh mắt ngắn để mắt to rõ, hai bên má xù ra
function headFur(x, y, z) {
  if (z <= 0) return 1.5;
  let m = 1.3 - 0.5 * smooth(0.3, 0.9, z / HEAD_R);
  m *= smooth(0.12, 0.2, Math.min(Math.hypot(x - 0.21, y - 0.03), Math.hypot(x + 0.21, y - 0.03)));
  return Math.max(0.05, m) * (1 + 0.5 * smooth(0.35, 0.55, Math.abs(x)));
}
function muzzleFur(x, y, z) {
  if (z < 0.05) return 0.55;
  let m = 0.45;
  m *= smooth(0.05, 0.1, Math.hypot(x, (y - 0.07) * 1.3)); // quanh mũi
  m *= smooth(0.5, 1.3, (x / 0.09) ** 2 + ((y + 0.06) / 0.035) ** 2); // vệt miệng
  return m;
}
// Tai dựng: mặt sau và viền lông dày, lòng tai (mặt trước) gần như không lông để lộ màu hồng
const earFur = (x, y, z) => (z > 0.01 ? 0.15 : 0.9);

const clamp = THREE.MathUtils.clamp;
const Z = new THREE.Vector3(0, 0, 1);

export function createPuppy() {
  // Miệng cười chữ ω nhỏ nét mảnh, lưỡi hồng tròn ở chính giữa (rãnh giữa lưỡi và đốm sáng cho mọng)
  const mouthTex = canvasTex(128, 80, (g) => {
    g.fillStyle = '#f48aa0';
    g.beginPath();
    g.moveTo(55, 30);
    g.bezierCurveTo(55, 52, 73, 52, 73, 30);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(214,92,118,0.7)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(64, 32);
    g.lineTo(64, 43);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.ellipse(59, 37, 2.5, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#5b3a40';
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(64, 10);
    g.lineTo(64, 27);
    g.moveTo(42, 23);
    g.quadraticCurveTo(53, 35, 64, 27);
    g.quadraticCurveTo(75, 35, 86, 23);
    g.stroke();
  });
  const blushTex = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,140,165,0.75)');
    gr.addColorStop(1, 'rgba(255,140,165,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
  const noise = makeFurNoise();

  const M = {
    fur: plush(0xffffff, { vertexColors: true, roughness: 0.85, sheen: 0.5 }), // màu thật nằm ở vertex color
    earIn: plush(0xf4b3c0),
    nose: new THREE.MeshPhysicalMaterial({ color: 0x141011, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }),
    eye: new THREE.MeshPhysicalMaterial({ color: 0x0c1230, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x3f86f0, roughness: 0.08, clearcoat: 1, emissive: 0x1d4fb8, emissiveIntensity: 0.55 }),
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x0a1330, roughness: 0.04, clearcoat: 1 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    glint: new THREE.MeshBasicMaterial({ color: 0x9cd2ff }),
    blush: new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false, toneMapped: false }),
    tear: new THREE.MeshPhysicalMaterial({ color: 0x9fd8f5, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }),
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
  // Lưới lông kèm hàm tô màu và hàm độ dài lông theo tọa độ cục bộ
  function furry(parent, geo, pos, scl, color, fur, rot) {
    const m = add(parent, geo, M.fur, pos, scl, rot);
    m.userData.color = typeof color === 'function' ? color : () => color;
    m.userData.fur = typeof fur === 'function' ? fur : () => fur;
    return m;
  }

  /* ---------- Thân ---------- */
  const root = new THREE.Group();
  const squash = new THREE.Group();
  root.add(squash);

  furry(squash, sphere(0.5), [0, 0.72, -0.15], [1, 0.92, 1.3], (x, y) => C.white.clone().lerp(C.cream, 0.6 * smooth(-0.1, -0.4, y)), 1.6);
  const mane = furry(squash, sphere(0.44), [0, 0.8, 0.3], [1.12, 1.02, 0.88], C.white, 2.3); // bờm ngực bông xù (thấp dưới cằm để không che miệng)

  for (const s of [-1, 1]) {
    furry(squash, new THREE.CapsuleGeometry(0.13, 0.3, 8, 24), [s * 0.24, 0.3, 0.32], [1, 1, 1], C.white, 1.0);
    furry(squash, sphere(0.15), [s * 0.24, 0.08, 0.42], [1, 0.6, 1.25], C.paw, 0.35);
    furry(squash, sphere(0.27), [s * 0.3, 0.48, -0.55], [1, 1, 1], C.white, 1.5);
    furry(squash, new THREE.CapsuleGeometry(0.13, 0.2, 8, 24), [s * 0.3, 0.25, -0.48], [1, 1, 1], C.white, 1.0);
    furry(squash, sphere(0.15), [s * 0.3, 0.08, -0.38], [1, 0.6, 1.2], C.paw, 0.35);
    for (const k of [-1, 0, 1]) {
      furry(squash, sphere(0.05), [s * 0.24 + k * 0.07, 0.065, 0.58], [1, 0.9, 1], C.paw, 0.2);
      furry(squash, sphere(0.048), [s * 0.3 + k * 0.07, 0.065, -0.21], [1, 0.9, 1], C.paw, 0.2);
    }
  }

  // Đuôi chùm lông bông cong lên lưng kiểu Phốc Sóc
  const tail = new THREE.Group();
  tail.position.set(0, 0.92, -0.72);
  tail.rotation.x = -0.7;
  squash.add(tail);
  furry(tail, sphere(0.24), [0, 0.24, 0.04], [0.95, 1.4, 1], C.white, 2.8);

  /* ---------- Đầu ---------- */
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0.24);
  head.scale.setScalar(1.14); // đầu to so với thân cho dáng chibi dễ thương (cả mắt, tai, phụ kiện to theo)
  squash.add(head);
  const headG = new THREE.Group();
  headG.scale.set(1.15, 1.02, 1);
  head.add(headG);
  furry(headG, sphere(HEAD_R), [0, 0, 0], [1, 1, 1], headColor, headFur);

  const surf = (x, y) => {
    const p = new THREE.Vector3(x, y, Math.sqrt(HEAD_R ** 2 - x * x - y * y));
    return { p, n: p.clone().normalize() };
  };

  // Mắt to tròn đen bóng, có ánh xanh ngọc phản chiếu
  const eyes = [];
  for (const s of [-1, 1]) {
    // Mắt đặt hơi thấp và xa nhau kiểu mắt em bé, to hơn 20%
    const { p, n } = surf(s * 0.225, -0.005);
    const eye = new THREE.Group();
    eye.position.copy(p).addScaledVector(n, -0.01);
    eye.quaternion.setFromUnitVectors(Z, n);
    eye.userData.size = 1.2;
    eye.scale.setScalar(1.2);
    headG.add(eye);
    // Mắt tròn to: viền xanh than, mống xanh dương, con ngươi sẫm, hai đốm sáng và ánh xanh nhạt phía dưới
    add(eye, sphere(0.112), M.eye, [0, 0, 0], [0.96, 1, 0.45]).castShadow = false;
    add(eye, sphere(0.1), M.iris, [0, -0.004, 0.012], [0.96, 1, 0.42]).castShadow = false;
    add(eye, sphere(0.04), M.pupil, [0, 0.006, 0.028], [0.96, 1, 0.4]).castShadow = false;
    add(eye, sphere(0.032), M.shine, [-0.032, 0.04, 0.045]).castShadow = false;
    add(eye, sphere(0.016), M.shine, [0.035, -0.035, 0.045]).castShadow = false;
    add(eye, sphere(0.036), M.glint, [0.01, -0.055, 0.033], [1.5, 0.5, 0.4]).castShadow = false;
    eyes.push(eye);
  }

  // Mõm trắng, mũi đen, miệng
  furry(headG, sphere(0.18), [0, -0.19, 0.44], [1.15, 0.8, 0.95], C.white, muzzleFur);
  add(headG, sphere(0.048), M.nose, [0, -0.135, 0.6], [1.35, 0.85, 0.8]);
  {
    const mouth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.15),
      new THREE.MeshBasicMaterial({ map: mouthTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    mouth.position.set(0, -0.26, 0.65);
    mouth.quaternion.setFromUnitVectors(Z, new THREE.Vector3(0, -0.35, 1).normalize());
    headG.add(mouth);
  }
  // Má hồng ửng hai bên, nằm trên lớp lông (đẩy ra ngoài theo pháp tuyến)
  for (const s of [-1, 1]) {
    const { p, n } = surf(s * 0.33, -0.13);
    const blush = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.15), M.blush);
    blush.position.copy(p).addScaledVector(n, 0.085);
    blush.quaternion.setFromUnitVectors(Z, n);
    blush.renderOrder = 2;
    headG.add(blush);
  }
  // Giọt nước mắt khi buồn
  const tear = add(headG, sphere(0.032), M.tear, [0, 0, 0], [0.8, 1.2, 0.6]);
  const tearBase = surf(0.24, -0.06).p;
  tear.position.copy(tearBase);
  tear.castShadow = false;
  tear.visible = false;

  // Tai nhỏ dựng nhọn trên đỉnh đầu, lòng hồng (gốc tai chìm trong lông đầu)
  const ears = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.3, 0.42, 0.02);
    pivot.userData.base = { x: -0.12, z: -s * 0.38, side: s };
    pivot.rotation.set(-0.12, 0, -s * 0.38);
    headG.add(pivot);
    furry(pivot, new THREE.ConeGeometry(0.19, 0.4, 24), [0, 0.17, 0], [1, 1, 0.5], C.white, earFur);
    add(pivot, new THREE.ConeGeometry(0.125, 0.29, 20), M.earIn, [0, 0.14, 0.058], [1, 1, 0.25]).castShadow = false;
    ears.push(pivot);
  }

  /* ---------- Lông xù ---------- */
  const furU = furUniforms(noise, 0.075);
  const furLayers = applyFur(squash, M.fur, furU, { vertexColors: true });

  /* ---------- Trạng thái và hoạt ảnh ---------- */
  const state = { mood: 'normal', hopT: -1, wagT: -1, tiltT: -1, blinkT: -1, nextBlink: 1.5, twitchT: -1, nextTwitch: 2.5, twitchEar: 0, nextHappyHop: 3 };
  const raycaster = new THREE.Raycaster();
  const look = new THREE.Vector3();
  const headWorld = new THREE.Vector3();

  function setMood(mood) {
    state.mood = mood;
    const tint = new THREE.Color(MOOD_TINT[mood] ?? 0xffffff);
    M.fur.color.setHex(FUR_ROOT).multiply(tint);
    furLayers.forEach((m) => m.color.copy(tint));
    tear.visible = false; // khóc vẽ ở Pet.jsx (Tears, nước mắt cả hai mắt)
  }
  // Tỉ lệ đầu/mắt/tai/đuôi/lông theo giai đoạn (stageLook.js); cún con tai còn cụp mềm, lớn dần mới dựng hẳn
  function setStage(stage) {
    applyStageLook({ head, eyes, ears, tails: [tail], furU }, stage);
    state.earDroop = stage === 'baby' ? 0.75 : stage === 'teen' ? 0.25 : 0;
    // bờm ngực mọc dày dần: cún con gần như chưa có bờm, trưởng thành bờm sư tử bông to
    scaleFrom(mane, stage === 'baby' ? 0.62 : stage === 'teen' ? 0.85 : 1.15);
  }

  const hop = () => {
    if (state.hopT < 0) state.hopT = 0;
  };
  const wave = () => {
    if (state.wagT < 0) state.wagT = 0;
  };
  const give = () => {
    if (state.tiltT < 0) state.tiltT = 0;
  };

  // pointer, camera: để cún nhìn theo con trỏ chuột (tọa độ chuẩn hóa -1..1 của R3F)
  function update(dt, t, { excited = false, pointer = null, camera = null } = {}) {
    const { mood } = state;
    const sad = mood === 'sad';
    const hungry = mood === 'hungry';
    const happy = mood === 'happy';

    if (excited) {
      hop();
      wave();
    } else if (happy) {
      state.nextHappyHop -= dt;
      if (state.nextHappyHop <= 0) {
        hop();
        wave();
        state.nextHappyHop = 3 + Math.random() * 3;
      }
    }

    // Vẫy đuôi: vui thì vẫy nhanh, đói thì chậm, buồn thì đuôi cụp gần như đứng yên
    let wag = 0;
    if (state.wagT >= 0) {
      state.wagT += dt;
      const k = Math.min(state.wagT / 1.8, 1);
      wag = envelope(k, 0.2);
      if (k >= 1) state.wagT = -1;
    }
    const idleSpeed = sad ? 1.2 : hungry ? 2.5 : happy ? 7 : 4;
    const idleAmp = sad ? 0.05 : hungry ? 0.12 : happy ? 0.35 : 0.22;
    tail.rotation.z = Math.sin(t * (idleSpeed + 14 * wag)) * (idleAmp + 0.45 * wag);
    tail.rotation.x = -0.7 + (sad ? 0.9 : hungry ? 0.4 : 0);
    squash.rotation.y = Math.sin(t * 18) * 0.04 * wag;

    // Nhảy có co giãn
    let y = 0;
    let sy = 1;
    let earLag = 0;
    if (state.hopT >= 0) {
      state.hopT += dt;
      const p = Math.min(state.hopT / 0.7, 1);
      if (p < 0.2) sy = 1 - 0.15 * Math.sin((p / 0.2) * Math.PI);
      else if (p < 0.82) {
        const k = (p - 0.2) / 0.62;
        y = 1.8 * k * (1 - k);
        sy = 1 + 0.09 * Math.sin(k * Math.PI);
        earLag = 0.4 * Math.sin(k * Math.PI);
      } else sy = 1 - 0.12 * Math.sin(((p - 0.82) / 0.18) * Math.PI);
      if (p >= 1) state.hopT = -1;
    }
    const breath = 1 + Math.sin(t * (sad || hungry ? 1.4 : 2.6)) * 0.012;
    root.position.y = y;
    const side = 1 / Math.sqrt(sy);
    squash.scale.set(side, sy * breath, side);

    // Nghiêng đầu kiểu "hả?" + nhìn theo con trỏ; buồn/đói thì cúi đầu
    let tilt = 0;
    if (state.tiltT >= 0) {
      state.tiltT += dt;
      const k = Math.min(state.tiltT / 2.0, 1);
      tilt = envelope(k, 0.18);
      if (k >= 1) state.tiltT = -1;
    }
    let yaw = 0;
    let pitch = 0;
    if (pointer && camera) {
      head.getWorldPosition(headWorld);
      raycaster.setFromCamera(pointer, camera);
      raycaster.ray.at(camera.position.distanceTo(headWorld), look);
      head.parent.worldToLocal(look).sub(head.position);
      yaw = clamp(Math.atan2(look.x, look.z), -0.6, 0.6);
      pitch = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.3, 0.3);
    }
    if (sad) pitch = 0.35;
    else if (hungry) pitch = Math.max(pitch, 0.15);
    head.rotation.y += (yaw - head.rotation.y) * 0.07;
    head.rotation.x += (pitch - head.rotation.x) * 0.07;
    head.rotation.z = 0.38 * tilt + Math.sin(t * 1.2) * 0.03;

    // Tai: vểnh khi nghiêng đầu, giật ngẫu nhiên, bay khi nhảy, rủ sát má khi buồn
    state.nextTwitch -= dt;
    if (state.nextTwitch <= 0 && state.twitchT < 0) {
      state.twitchT = 0;
      state.twitchEar = Math.random() < 0.5 ? 0 : 1;
      state.nextTwitch = 2 + Math.random() * 3;
    }
    let tw = 0;
    if (state.twitchT >= 0 && !sad) {
      state.twitchT += dt;
      tw = Math.sin(Math.min(state.twitchT / 0.25, 1) * Math.PI) * 0.3;
      if (state.twitchT > 0.25) state.twitchT = -1;
    }
    const droop = sad ? 0.35 : hungry ? 0.15 : 0;
    ears.forEach((e, i) => {
      const { x, z, side: s } = e.userData.base;
      const fold = state.earDroop ?? 0; // cún con: tai gập về trước, chưa dựng hẳn
      e.rotation.x = x - 0.3 * tilt + earLag + (i === state.twitchEar ? tw : 0) + fold * 1.5;
      e.rotation.z = z + s * 0.25 * tilt * (i === 1 ? 1 : -0.4) - s * droop * 1.6 - s * fold * 0.6; // buồn thì tai cụp xòe ngang
    });

    // Chớp mắt (buồn thì lim dim)
    state.nextBlink -= dt;
    if (state.nextBlink <= 0 && state.blinkT < 0) {
      state.blinkT = 0;
      state.nextBlink = 2 + Math.random() * 3;
    }
    let ey = sad ? 0.6 : 1;
    if (state.blinkT >= 0) {
      state.blinkT += dt;
      ey *= 1 - 0.92 * Math.sin(Math.min(state.blinkT / 0.15, 1) * Math.PI);
      if (state.blinkT > 0.15) state.blinkT = -1;
    }
    eyes.forEach((e) => (e.scale.y = ey * e.userData.size));
    tear.position.y = tearBase.y - ((t * 0.12) % 0.18);

    furU.uTime.value = t;
    return { hopHeight: y };
  }

  const dispose = () => disposeTree(root, [mouthTex, blushTex, noise]);

  setMood('normal');
  // Trò chơi riêng: wag = vẫy đuôi, tilt = nghiêng đầu "hả?"; fetch (ném bóng) do Wanderer trong Pet.jsx
  // điều khiển việc chạy đi nhặt và tha về, ở đây chỉ vẫy đuôi mừng rỡ
  const play = (id) => {
    if (id === 'wag' || id === 'fetch') wave();
    else if (id === 'tilt') give();
    else hop();
  };

  return { root, head, eyes, update, setMood, setStage, hop, wave, give, play, dispose };
}
