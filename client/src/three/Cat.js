import * as THREE from 'three';
import { applyFur, canvasTex, disposeTree, envelope, furUniforms, makeFurNoise, plush, smooth } from './fur.js';
import { applyStageLook } from './stageLook.js';

// Thú cưng "Mèo Bông Tuyết" (dựng theo ảnh mẫu): mèo con trắng muốt lông xù kiểu chibi, đầu to tròn có túm lông trên đỉnh,
// mắt xanh to lấp lánh có hàng mi, má ửng hồng, miệng nhỏ thè lưỡi; nơ hồng chấm bi trên đầu;
// vòng cổ hồng mặt trái tim; đệm thịt hồng ở bàn chân trước và lòng bàn chân sau; đuôi trắng to xù cong lên.
// Cùng giao diện với createBunny(): { root, head, update, setMood, setStage, hop, wave, give, dispose }
// (wave = ngoe nguẩy đuôi, give = giơ tay vẫy chào) và holding() = đang ngồi. Mặc định đứng bốn chân, ngồi là một trò chơi.
// Chân ở y = 0, đỉnh tai khoảng y = 2.5.

const R = 0.62; // bán kính đầu trước khi co giãn
const HEAD_SCALE = [1.22, 1.0, 0.96];
const FUR_ROOT = 0xece6f0; // gốc lông hơi ngả tím nhạt để lông trắng có chiều sâu
const SIT_TIME = 6; // giây ngồi mỗi lần chọn "Ngồi xuống"
const MOOD_TINT = { happy: 0xffffff, normal: 0xffffff, hungry: 0xf8eedc, sad: 0xd8d8e8 };

const C = {
  white: new THREE.Color(0xffffff),
  shade: new THREE.Color(0xe9e3f2), // vùng khuất (dưới cằm, sau lưng) hơi tím nhạt như nét tô trong ảnh
};

// Đầu: trắng, dưới cằm và sau gáy ngả tím nhạt
function headColor(x, y, z) {
  const k = Math.max(smooth(-0.4, -0.85, y / R), smooth(-0.1, -0.7, z / R));
  return C.white.clone().lerp(C.shade, k * 0.8);
}
function headFur(x, y, z) {
  if (z <= 0.2) return 1;
  const nx = x / R;
  const ny = y / R;
  // Quanh mắt, mũi, miệng lông rất ngắn để mắt vẽ rõ nét; hai bên má lông dài xù ra
  let m = 1;
  m *= smooth(0.26, 0.42, Math.min(Math.hypot(nx - 0.45, (ny + 0.02) * 0.9), Math.hypot(nx + 0.45, (ny + 0.02) * 0.9)));
  m *= smooth(0.1, 0.26, Math.hypot(nx, ny + 0.28));
  return Math.max(0.08, m) * (1 + 0.7 * smooth(0.6, 0.95, Math.abs(nx)));
}
// Thân: trắng, hai bên sườn và lưng ngả tím nhạt
const bodyColor = (x, y, z) => C.white.clone().lerp(C.shade, smooth(0.1, -0.45, z) * 0.7);

const clamp = THREE.MathUtils.clamp;
const Z = new THREE.Vector3(0, 0, 1);

// Mắt kiểu anime: viền nâu sẫm, mống xanh đậm dần lên trên, đồng tử xanh than, nhiều đốm sáng lấp lánh,
// mí trên dày có hàng mi hất ra phía đuôi mắt (vẽ cho mắt phải, mắt trái lật ngang)
// Màu mống mắt (trên -> dưới): mèo trưởng thành xanh lục; mèo con mắt xanh dương như mèo con thật
const EYE_GREEN = ['#07541a', '#0d8543', '#4fb459', '#93eaa3'];
const EYE_BLUE = ['#0a2f6e', '#1f63c9', '#4aa3ec', '#a8dcff'];
const drawEyeIn = (colors) => (g) => drawEye(g, colors);
function drawEye(g, colors = EYE_GREEN) {
  const cx = 128;
  const cy = 142;
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, 78, 90, 0, 0, Math.PI * 2);
  g.clip();
  const grad = g.createLinearGradient(0, cy - 90, 0, cy + 90);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(0.45, colors[1]);
  grad.addColorStop(0.8, colors[2]);
  grad.addColorStop(1, colors[3]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // Đồng tử  
  g.fillStyle = 'rgba(14, 18, 52, 0.85)';
  g.beginPath();
  g.ellipse(cx, cy - 8, 36, 46, 0, 0, Math.PI * 2);
  g.fill();
  // Ánh sáng phản chiếu dưới đáy mắt
  const glow = g.createRadialGradient(cx, cy + 70, 4, cx, cy + 70, 70);
  glow.addColorStop(0, 'rgba(220, 245, 255, 0.85)');
  glow.addColorStop(1, 'rgba(220, 245, 255, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
  // Đốm lấp lánh nhỏ rải trong mống mắt
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (const [x, y, r] of [[160, 118, 4], [96, 168, 3], [150, 190, 3.5], [112, 196, 2.5], [172, 160, 2.5], [86, 132, 2], [140, 210, 2]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // Viền mắt
  g.strokeStyle = '#3b2522';
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(cx, cy, 78, 90, 0, 0, Math.PI * 2);
  g.stroke();
  // Mí trên dày và hàng mi ở đuôi mắt (phía x lớn)
  g.fillStyle = '#3b2522';
  g.beginPath();
  g.ellipse(cx, cy, 82, 94, 0, Math.PI * 1.08, Math.PI * 1.98);
  g.ellipse(cx, cy + 6, 78, 86, 0, Math.PI * 1.98, Math.PI * 1.08, true);
  g.fill();
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.strokeStyle = '#3b2522';
  for (const [x0, y0, x1, y1] of [[196, 96, 232, 70], [206, 118, 244, 104]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + 4, (y0 + y1) / 2 + 8, x1, y1);
    g.stroke();
  }
  // Đốm sáng lớn: tròn to phía trên, nhỏ phía dưới đối diện
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(98, 104, 26, 30, -0.3, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(160, 178, 12, 0, Math.PI * 2);
  g.fill();
}

// Trái tim (mặt vòng cổ) bằng Shape, tâm ở gốc tọa độ
function heartGeometry(size) {
  const s = new THREE.Shape();
  s.moveTo(0, -size);
  s.bezierCurveTo(-size * 1.4, -size * 0.1, -size * 0.9, size * 1.1, 0, size * 0.45);
  s.bezierCurveTo(size * 0.9, size * 1.1, size * 1.4, -size * 0.1, 0, -size);
  const g = new THREE.ExtrudeGeometry(s, { depth: size * 0.35, bevelEnabled: true, bevelSize: size * 0.12, bevelThickness: size * 0.12, bevelSegments: 3, curveSegments: 16 });
  g.center();
  return g;
}

export function createCat() {
  // Miệng nhỏ: ω có lưỡi hồng thè ra (vui/bình thường), mếu (buồn), há tròn chờ ăn (đói)
  const ink = (g) => {
    g.strokeStyle = '#6b3a36';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
  };
  const smileTex = canvasTex(128, 96, (g) => {
    g.fillStyle = '#f2869c';
    g.beginPath();
    g.ellipse(64, 50, 11, 13, 0, 0, Math.PI * 2);
    g.fill();
    ink(g);
    g.beginPath();
    g.moveTo(64, 12);
    g.lineTo(64, 34);
    g.moveTo(34, 34);
    g.quadraticCurveTo(48, 54, 64, 34);
    g.quadraticCurveTo(80, 54, 94, 34);
    g.stroke();
  });
  const frownTex = canvasTex(128, 96, (g) => {
    ink(g);
    g.beginPath();
    g.moveTo(64, 14);
    g.lineTo(64, 34);
    g.moveTo(42, 62);
    g.quadraticCurveTo(64, 38, 86, 62);
    g.stroke();
  });
  const hungryTex = canvasTex(128, 96, (g) => {
    ink(g);
    g.beginPath();
    g.moveTo(64, 12);
    g.lineTo(64, 28);
    g.stroke();
    g.fillStyle = '#b8505c';
    g.beginPath();
    g.ellipse(64, 50, 12, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  });
  const eyeTex = canvasTex(256, 256, drawEyeIn(EYE_GREEN));
  const kittenEyeTex = canvasTex(256, 256, drawEyeIn(EYE_BLUE));
  const blushTex = canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 150, 170, 0.75)');
    grad.addColorStop(1, 'rgba(255, 150, 170, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  const noise = makeFurNoise();

  const M = {
    fur: plush(0xffffff, { vertexColors: true, roughness: 0.85, sheen: 0.5 }),
    earIn: plush(0xf6a9bd, { roughness: 0.7 }),
    tuft: plush(0xffffff),
    eye: new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, alphaTest: 0.3, toneMapped: false }),
    blush: new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false, toneMapped: false }),
    nose: new THREE.MeshPhysicalMaterial({ color: 0xf28ea4, roughness: 0.35, clearcoat: 0.6 }),
    pad: new THREE.MeshPhysicalMaterial({ color: 0xf490a8, roughness: 0.4, clearcoat: 0.5 }),
    bow: new THREE.MeshPhysicalMaterial({ color: 0xf7a3bf, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    dot: new THREE.MeshPhysicalMaterial({ color: 0xfff2f6, roughness: 0.3, clearcoat: 1 }),
    collar: new THREE.MeshPhysicalMaterial({ color: 0xf4b3c8, roughness: 0.45, clearcoat: 0.4 }),
    heart: new THREE.MeshPhysicalMaterial({ color: 0xf06a92, roughness: 0.25, clearcoat: 1 }),
    tear: new THREE.MeshPhysicalMaterial({ color: 0x9fd8f5, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }),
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
  const flat = (m) => {
    m.castShadow = false;
    return m;
  };
  function furry(parent, geo, pos, scl, color, fur, rot) {
    const m = add(parent, geo, M.fur, pos, scl, rot);
    m.userData.color = typeof color === 'function' ? color : () => color;
    m.userData.fur = typeof fur === 'function' ? fur : () => fur;
    return m;
  }
  // Đệm thịt: một đệm lớn và ba hạt đậu nhỏ phía trên, nằm trên mặt phẳng xy của nhóm
  function pads(parent, pos, rot, scl = 1) {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.set(...rot);
    g.scale.setScalar(scl);
    parent.add(g);
    flat(add(g, sphere(0.048, 16, 12), M.pad, [0, -0.012, 0], [1.2, 0.95, 0.35]));
    for (const x of [-0.052, 0, 0.052]) flat(add(g, sphere(0.022, 12, 8), M.pad, [x, x === 0 ? 0.062 : 0.048, 0], [1, 1.1, 0.4]));
    return g;
  }

  const root = new THREE.Group();
  const squash = new THREE.Group();
  root.add(squash);

  // Hai tư thế: đứng bốn chân như cún (mặc định, thân nằm ngang, đầu phía trước) và ngồi bệt (trò "Ngồi xuống").
  // Mỗi bộ phận khai báo vị trí/góc/tỉ lệ của hai tư thế; update() nội suy theo state.pose (0 = đứng, 1 = ngồi).
  const poses = [];
  function posed(obj, sit, stand) {
    poses.push({ obj, sit, stand });
    return obj;
  }
  const lerp3 = (v, a, b, k) => (typeof a === 'number' ? v.setScalar(a + (b - a) * k) : v.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k));
  function applyPose(k) {
    for (const { obj, sit, stand } of poses) {
      if (sit.p) lerp3(obj.position, stand.p, sit.p, k);
      if (sit.r) obj.rotation.set(...stand.r.map((v, i) => v + (sit.r[i] - v) * k));
      if (sit.s) lerp3(obj.scale, stand.s, sit.s, k);
    }
  }

  /* ---------- Thân mũm mĩm ---------- */
  posed(furry(squash, sphere(0.5), [0, 0, 0], [1, 1, 1], bodyColor, 1), { p: [0, 0.58, 0], s: [1.02, 1.1, 0.92] }, { p: [0, 0.74, -0.1], s: [0.98, 0.86, 1.32] });
  for (const s of [-1, 1]) {
    // Chân sau: khi ngồi là đùi tròn và bàn chân duỗi ra trước (lòng bàn chân hồng quay ra như trong ảnh);
    // khi đứng là đùi, cẳng chân và bàn chân chạm đất phía sau thân
    posed(furry(squash, sphere(0.29), [0, 0, 0], [1, 1, 1], bodyColor, 1), { p: [s * 0.3, 0.3, -0.02], s: [0.9, 1, 1.15] }, { p: [s * 0.26, 0.52, -0.5], s: [0.85, 1, 0.95] });
    posed(furry(squash, new THREE.CapsuleGeometry(0.1, 0.2, 8, 16), [0, 0, 0], [1, 1, 1], C.white, 0.8), { p: [s * 0.3, 0.3, -0.02], s: 0.5 }, { p: [s * 0.27, 0.25, -0.47], s: 1 });
    posed(furry(squash, sphere(0.14), [0, 0, 0], [1, 1, 1], C.white, 0.2), { p: [s * 0.34, 0.13, 0.32], s: [1, 0.95, 0.75] }, { p: [s * 0.27, 0.075, -0.38], s: [1, 0.6, 1.2] });
    posed(pads(squash, [0, 0, 0], [0, 0, 0]), { p: [s * 0.34, 0.13, 0.445], r: [0, 0, 0], s: 1.15 }, { p: [s * 0.27, 0.0, -0.38], r: [Math.PI / 2, 0, 0], s: 1 });
  }
  // Chân trước: đứng thì thẳng xuống đất, ngồi thì hơi đưa ra trước như đang vờn; tay phải (s = 1) giơ lên vẫy được
  const paws = [];
  for (const s of [-1, 1]) {
    const shoulder = posed(new THREE.Group(), { p: [s * 0.18, 0.66, 0.3] }, { p: [s * 0.22, 0.6, 0.32] });
    squash.add(shoulder);
    furry(shoulder, new THREE.CapsuleGeometry(0.11, 0.32, 8, 16), [0, -0.24, 0.02], [1, 1, 1], C.white, 0.8);
    furry(shoulder, sphere(0.13), [0, -0.49, 0.06], [1, 0.8, 1.1], C.white, 0.2);
    pads(shoulder, [0, -0.585, 0.155], [1.1, 0, 0]); // dưới gan bàn chân, lộ ra khi giơ tay
    paws.push(shoulder);
  }

  // Vòng cổ hồng và mặt trái tim (đứng thì cổ chúi ra trước nên vòng cổ nghiêng theo)
  const collar = posed(
    add(squash, new THREE.TorusGeometry(0.33, 0.035, 12, 40), M.collar),
    { p: [0, 1.06, 0.03], r: [Math.PI / 2 - 0.15, 0, 0], s: [1, 1, 0.92] },
    { p: [0, 1.0, 0.42], r: [Math.PI / 2 + 0.5, 0, 0], s: [0.9, 0.9, 0.85] },
  );
  collar.castShadow = false;
  const heart = posed(flat(add(squash, heartGeometry(0.055), M.heart)), { p: [0, 0.98, 0.37], r: [-0.15, 0, 0] }, { p: [0, 0.84, 0.72], r: [0.5, 0, 0] });

  // Đuôi to xù: chuỗi đốt phình to dần ra chóp; ngồi thì cong lên bên phải, đứng thì dựng sau mông
  const tailBase = posed(new THREE.Group(), { p: [0.3, 0.2, -0.36] }, { p: [0, 0.86, -0.74] });
  squash.add(tailBase);
  const tailSegs = [];
  let parent = tailBase;
  const N = 10;
  for (let i = 0; i < N; i++) {
    const seg = new THREE.Group();
    seg.position.y = i === 0 ? 0 : 0.13;
    seg.userData.bend = i < 3 ? 0.05 : 0.11;
    parent.add(seg);
    furry(seg, sphere(0.1 + i * 0.008, 20, 14), [0, 0.06, 0], [1, 1.3, 1], C.white, 1.9);
    tailSegs.push(seg);
    parent = seg;
  }

  /* ---------- Đầu to kiểu chibi ---------- */
  const head = posed(new THREE.Group(), { p: [0, 1.52, 0.05] }, { p: [0, 1.46, 0.48] });
  squash.add(head);
  const headG = new THREE.Group();
  headG.scale.set(...HEAD_SCALE);
  head.add(headG);
  furry(headG, sphere(R, 56, 40), [0, 0, 0], [1, 1, 1], headColor, headFur);
  // Má bông xù hai bên
  for (const s of [-1, 1]) furry(headG, sphere(0.25), [s * 0.42, -0.2, 0.15], [1.1, 0.85, 0.85], C.white, 1.8);
  // Túm lông nhỏ dựng trên đỉnh đầu
  for (const [x, h, a] of [[-0.05, 0.13, 0.35], [0.02, 0.17, -0.1], [0.08, 0.11, -0.45]]) {
    add(headG, new THREE.ConeGeometry(0.035, h, 8), M.tuft, [x, R + h * 0.3, 0.12], [1, 1, 1], [0.25, 0, a]);
  }

  const surf = (x, y, r = R) => {
    const p = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y)));
    return { p, n: p.clone().normalize() };
  };
  // Điểm trên mặt đầu (đã co giãn) và pháp tuyến thật tại đó, để dán chi tiết phẳng vào `head` không bị méo
  function onFace(x, y) {
    const { p } = surf(x, y);
    const [sx, sy, sz] = HEAD_SCALE;
    return {
      pos: new THREE.Vector3(p.x * sx, p.y * sy, p.z * sz),
      dir: new THREE.Vector3(p.x / sx, p.y / sy, p.z / sz).normalize(),
    };
  }

  // Mắt to là mặt phẳng vẽ sẵn, gắn vào `head` (không co giãn) để mắt tròn; quay theo pháp tuyến thật nên áp sát mặt.
  // Mắt trái lật ngang để hàng mi luôn hất ra phía ngoài.
  const eyes = [];
  for (const s of [-1, 1]) {
    const { pos, dir } = onFace(s * 0.27, -0.02);
    const eye = new THREE.Group();
    eye.position.copy(pos).addScaledVector(dir, 0.045);
    eye.quaternion.setFromUnitVectors(Z, dir.clone().lerp(Z, 0.2).normalize());
    head.add(eye);
    flat(add(eye, new THREE.PlaneGeometry(0.36, 0.36), M.eye, [0, 0, 0], [s, 1, 1]));
    eyes.push(eye);
  }
  // Má ửng hồng dưới mắt
  for (const s of [-1, 1]) {
    const { pos, dir } = onFace(s * 0.4, -0.2);
    const b = flat(add(head, new THREE.PlaneGeometry(0.26, 0.16), M.blush));
    b.position.copy(pos).addScaledVector(dir, 0.05);
    b.quaternion.setFromUnitVectors(Z, dir);
    b.renderOrder = 2;
  }
  {
    const { p, n } = surf(0, -0.15);
    const nose = flat(add(headG, sphere(0.032, 16, 12), M.nose, [0, 0, 0], [1.4, 0.85, 0.8]));
    nose.position.copy(p).addScaledVector(n, 0.025);
  }
  const mouth = (() => {
    const { p, n } = surf(0, -0.25);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.12),
      new THREE.MeshBasicMaterial({ map: smileTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.position.copy(p).addScaledVector(n, 0.03);
    m.quaternion.setFromUnitVectors(Z, n);
    headG.add(m);
    return m;
  })();

  const tearBase = surf(0.3, -0.16).p;
  tearBase.z += 0.06;
  const tear = flat(add(headG, sphere(0.032, 12, 8), M.tear, tearBase.toArray(), [0.8, 1.2, 0.6]));
  tear.visible = false;

  // Tai to hơi tròn đầu, lòng hồng có túm lông trắng
  const ears = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    const { p } = surf(s * 0.38, 0.42, R * 0.95);
    pivot.position.set(p.x, p.y, p.z - 0.14);
    pivot.userData.base = { z: -s * 0.38, side: s };
    pivot.rotation.set(-0.1, 0, -s * 0.38);
    headG.add(pivot);
    furry(pivot, new THREE.ConeGeometry(0.27, 0.5, 20), [0, 0.2, 0], [1, 1, 0.45], C.white, 0.7);
    flat(add(pivot, new THREE.ConeGeometry(0.17, 0.34, 16), M.earIn, [0, 0.16, 0.07], [1, 1, 0.25]));
    for (const [dx, h, a] of [[-0.05, 0.2, 0.25], [0, 0.24, 0], [0.05, 0.2, -0.25]]) {
      flat(add(pivot, new THREE.ConeGeometry(0.025, h, 6), M.tuft, [dx, 0.08, 0.09], [1, 1, 1], [0.2, 0, a]));
    }
    ears.push(pivot);
  }

  // Nơ hồng chấm bi ngay trước tai phải (bên phải người nhìn), gắn vào `head` để không bị kéo bè
  const bow = new THREE.Group();
  {
    const { pos, dir } = onFace(0.36, 0.42);
    bow.position.copy(pos).addScaledVector(dir, 0.06);
    bow.rotation.set(-0.25, 0.25, -0.35);
    head.add(bow);
    add(bow, sphere(0.07, 20, 16), M.bow, [0, 0, 0.03], [1, 0.95, 0.85]);
    for (const s of [-1, 1]) {
      const lobe = new THREE.Group();
      lobe.position.set(s * 0.15, 0.02, 0);
      lobe.rotation.z = s * 0.25;
      bow.add(lobe);
      add(lobe, sphere(0.13, 28, 20), M.bow, [0, 0, 0], [1.25, 0.9, 0.5]);
      for (const [x, y] of [[0.02, 0.05], [-0.06, -0.03], [0.08, -0.04], [-0.02, -0.07]]) {
        flat(add(lobe, sphere(0.022, 10, 8), M.dot, [s * x, y, 0.06], [1, 1, 0.4]));
      }
    }
  }

  // Cuộn len hồng hiện ra trước mặt khi chơi "Vờn len"
  const yarn = new THREE.Group();
  yarn.position.set(0, 0.14, 0.78);
  yarn.visible = false;
  squash.add(yarn);
  add(yarn, sphere(0.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf28fae, roughness: 0.9 }));
  const yarnLine = new THREE.MeshStandardMaterial({ color: 0xfbc4d4, roughness: 0.9 });
  for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0.4], [0.8, 1.2], [1.6, -0.6]]) {
    flat(add(yarn, new THREE.TorusGeometry(0.142, 0.01, 6, 32), yarnLine, [0, 0, 0], [1, 1, 1], [rx, ry, 0]));
  }

  const furU = furUniforms(noise, 0.07);
  const furLayers = applyFur(squash, M.fur, furU, { vertexColors: true });

  /* ---------- Trạng thái và hoạt ảnh ---------- */
  const state = { mood: 'normal', pose: 0, sitT: -1, hopT: -1, swishT: -1, waveT: -1, yarnT: -1, blinkT: -1, nextBlink: 1.8, nextHappyHop: 3 };
  const raycaster = new THREE.Raycaster();
  const look = new THREE.Vector3();
  const headWorld = new THREE.Vector3();

  function setMood(mood) {
    state.mood = mood;
    const tint = new THREE.Color(MOOD_TINT[mood] ?? 0xffffff);
    M.fur.color.setHex(FUR_ROOT).multiply(tint);
    furLayers.forEach((m) => m.color.copy(tint));
    mouth.material.map = mood === 'sad' ? frownTex : mood === 'hungry' ? hungryTex : smileTex;
    mouth.material.needsUpdate = true;
    M.blush.opacity = mood === 'sad' ? 0.35 : 1;
    tear.visible = false; // khóc vẽ ở Pet.jsx (Tears, nước mắt cả hai mắt)
  }
  // Tỉ lệ đầu/mắt/tai/đuôi/lông theo giai đoạn (stageLook.js)
  // Mèo con mắt xanh dương, chưa cài nơ, chưa đeo vòng cổ; thiếu niên mắt xanh lục, cài nơ; trưởng thành thêm vòng cổ trái tim
  function setStage(stage) {
    applyStageLook({ head, eyes, ears, tails: [tailBase], furU }, stage);
    M.eye.map = stage === 'baby' ? kittenEyeTex : eyeTex;
    bow.visible = stage !== 'baby';
    collar.visible = heart.visible = stage === 'adult';
  }

  const hop = () => {
    if (state.hopT < 0) state.hopT = 0;
  };
  const wave = () => {
    if (state.swishT < 0) state.swishT = 0;
  };
  const give = () => {
    if (state.waveT < 0) state.waveT = 0;
  };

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
        state.nextHappyHop = 3.5 + Math.random() * 3;
      }
    }

    // Đuôi: đung đưa chậm, ngoe nguẩy nhanh khi được chơi, buồn thì rủ xuống
    let swish = 0;
    if (state.swishT >= 0) {
      state.swishT += dt;
      const k = Math.min(state.swishT / 1.8, 1);
      swish = envelope(k, 0.2);
      if (k >= 1) state.swishT = -1;
    }
    // Tư thế: chọn "Ngồi xuống" thì ngồi một lúc rồi tự đứng dậy
    if (state.sitT >= 0) {
      state.sitT += dt;
      if (state.sitT > SIT_TIME) state.sitT = -1;
    }
    state.pose += ((state.sitT >= 0 ? 1 : 0) - state.pose) * Math.min(1, dt * 5);
    applyPose(state.pose);
    const k = state.pose;

    const droop = sad ? 0.6 : hungry ? 0.3 : 0;
    tailBase.rotation.z = k * (-0.75 - droop);
    tailBase.rotation.x = k * -0.5 + (1 - k) * (-0.6 - droop * 2);
    tailSegs.forEach((seg, i) => {
      const curl = seg.userData.bend * (sad ? 0.2 : 1);
      seg.rotation.z = curl + Math.sin(t * (1.8 + 8 * swish) - i * 0.4) * (0.04 + 0.12 * swish);
    });

    // Giơ tay phải vẫy chào
    let w = 0;
    if (state.waveT >= 0) {
      state.waveT += dt;
      const k = Math.min(state.waveT / 2.2, 1);
      w = envelope(k, 0.2);
      if (k >= 1) state.waveT = -1;
    }
    // Vờn len: hai tay thay nhau khều, cuộn len lăn qua lăn lại trước mặt
    let yarnOn = 0;
    let swipe = 0;
    if (state.yarnT >= 0) {
      state.yarnT += dt;
      const k = Math.min(state.yarnT / 3.2, 1);
      yarnOn = envelope(k, 0.1);
      swipe = Math.sin(state.yarnT * 7);
      yarn.position.x = Math.sin(state.yarnT * 3.5) * 0.22;
      yarn.rotation.z = -yarn.position.x / 0.14;
      if (k >= 1) state.yarnT = -1;
    }
    yarn.visible = state.yarnT >= 0;
    // Ngồi thì hai tay hơi đưa ra trước (buồn thì buông thõng); đứng thì chân thẳng xuống đất
    const rest = sad ? 0 : k * (-0.35 + Math.sin(t * 1.6) * 0.04);
    paws[0].rotation.x = rest - 0.9 * Math.max(0, swipe) * yarnOn;
    paws[1].rotation.x = rest * (1 - w) - 1.9 * w - 0.9 * Math.max(0, -swipe) * yarnOn;
    paws[1].rotation.z = 0.3 * w + Math.sin(state.waveT * 11) * 0.35 * w;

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
        y = 1.7 * k * (1 - k);
        sy = 1 + 0.09 * Math.sin(k * Math.PI);
        earLag = 0.3 * Math.sin(k * Math.PI);
      } else sy = 1 - 0.12 * Math.sin(((p - 0.82) / 0.18) * Math.PI);
      if (p >= 1) state.hopT = -1;
    }
    const breath = 1 + Math.sin(t * (sad || hungry ? 1.4 : 2.4)) * 0.012;
    root.position.y = y;
    const side = 1 / Math.sqrt(sy);
    squash.scale.set(side, sy * breath, side);

    // Đầu nhìn theo con trỏ, nghiêng khi vẫy chào; buồn/đói thì cúi
    let yaw = 0;
    let pitch = 0;
    if (pointer && camera) {
      head.getWorldPosition(headWorld);
      raycaster.setFromCamera(pointer, camera);
      raycaster.ray.at(camera.position.distanceTo(headWorld), look);
      head.parent.worldToLocal(look).sub(head.position);
      yaw = clamp(Math.atan2(look.x, look.z), -0.55, 0.55);
      pitch = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.25, 0.25);
    }
    if (sad) pitch = 0.3;
    else if (hungry) pitch = Math.max(pitch, 0.12);
    if (yarnOn > 0) {
      pitch = 0.3;
      yaw = clamp(yarn.position.x, -0.3, 0.3);
    }
    head.rotation.y += (yaw - head.rotation.y) * 0.07;
    head.rotation.x += (pitch - head.rotation.x) * 0.07;
    head.rotation.z = Math.sin(t * 1.1) * 0.05 + 0.15 * w;

    // Tai: rung khi nhảy, cụp ngang khi buồn
    ears.forEach((e) => {
      const { z, side: s } = e.userData.base;
      e.rotation.x = -0.1 + earLag + Math.sin(t * 1.4 + s) * 0.03;
      e.rotation.z = z - s * (sad ? 0.55 : hungry ? 0.2 : 0);
    });

    // Chớp mắt; vui thì nheo mắt cười, buồn thì lim dim
    state.nextBlink -= dt;
    if (state.nextBlink <= 0 && state.blinkT < 0) {
      state.blinkT = 0;
      state.nextBlink = 2 + Math.random() * 3;
    }
    let ey = sad ? 0.6 : happy ? 0.85 : 1;
    if (state.blinkT >= 0) {
      state.blinkT += dt;
      ey *= 1 - 0.92 * Math.sin(Math.min(state.blinkT / 0.15, 1) * Math.PI);
      if (state.blinkT > 0.15) state.blinkT = -1;
    }
    eyes.forEach((e) => (e.scale.y = ey * (e.userData.size ?? 1)));
    tear.position.y = tearBase.y - ((t * 0.12) % 0.18);

    furU.uTime.value = t;
    return { hopHeight: y };
  }

  const dispose = () => disposeTree(root, [smileTex, frownTex, hungryTex, eyeTex, kittenEyeTex, blushTex, noise]);

  setMood('normal');
  // Trò chơi riêng: sit = ngồi xuống, yarn = vờn cuộn len, hello = giơ tay vẫy chào, tail = ngoe nguẩy đuôi
  const play = (id) => {
    if (id === 'sit') state.sitT = 0;
    else if (id === 'yarn') {
      if (state.yarnT < 0) state.yarnT = 0;
    } else if (id === 'hello') give();
    else if (id === 'tail') wave();
    else hop();
  };

  // Đang ngồi thì Wanderer giữ bé tại chỗ (không trượt đi khi ngồi)
  const holding = () => state.sitT >= 0 || state.pose > 0.05;

  applyPose(0);
  return { root, head, eyes, update, setMood, setStage, hop, wave, give, play, holding, dispose };
}
