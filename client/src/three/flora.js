import * as THREE from 'three';
import { Fn, cos, float, modelWorldMatrix, positionGeometry, positionLocal, sin, texture, uniform, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Thư viện cây cỏ dựng thủ tục bằng three.js thuần (không tải model hay ảnh ngoài), dùng cho sân thú cưng và khu vườn:
//  - Cây thân gỗ: thân/cành phân nhánh ngẫu nhiên có vân vỏ cây, tán là hàng trăm mảnh lá/hoa vẽ bằng canvas (InstancedMesh)
//  - Thông: tầng cành mọc vòng, phủ chùm lá kim
//  - Hoa (tulip, hướng dương, cẩm tú cầu, xương rồng): hình học thật, tô màu theo đỉnh, gộp thành một lưới mỗi cây
//  - Cỏ: túm lá cỏ cong, đậm ở gốc nhạt ở ngọn; bụi cây phủ lá
// Geometry, texture, vật liệu được dựng một lần rồi dùng chung (không dispose); mỗi cây chỉ tạo đối tượng Mesh mới.
// Lá, cỏ, hoa đung đưa theo gió bằng shader (uniform WIND, cập nhật mỗi khung hình bởi <FloraWind /> trong sceneKit).

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Đồng hồ gió: một uniform TSL (có .value như uniform GLSL nên dùng được cho cả WebGL lẫn WebGPU)
export const WIND = uniform(0);

const Y = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const rand = (r, a, b) => a + r() * (b - a);
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

function randInSphere(r, out = new THREE.Vector3()) {
  do out.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
  while (out.lengthSq() > 1);
  return out;
}
function randDir(r, out = new THREE.Vector3()) {
  return randInSphere(r, out).normalize();
}

/* ---------------- Gió ---------------- */

// Chèn dao động vào vertex shader. mode 'tip': lệch theo y² (cỏ, thân hoa: gốc đứng yên, ngọn lắc);
// 'flutter': lệch đều (mảnh lá rung). Pha lấy theo vị trí thế giới của bản sao để mỗi cây/lá lắc lệch nhịp.
// WebGPU (node material) không chạy onBeforeCompile: cùng hiệu ứng viết bằng TSL gắn vào positionNode. WebGPURenderer chuyển
// vật liệu thường sang node material bằng cách chép mọi thuộc tính nên positionNode được giữ; WebGLRenderer bỏ qua nó.
// positionNode chạy SAU instancing nên: tip lấy độ cao theo positionGeometry, flutter dùng biên độ tuyệt đối (thẻ lá ~0.08).
function swayNode(mode, amount) {
  return Fn(() => {
    // gốc của bản sao (instanced) hoặc của cả lưới: positionLocal - positionGeometry ~ dịch chuyển của bản sao
    const origin = modelWorldMatrix.mul(vec4(positionLocal.sub(positionGeometry), 1)).xyz;
    const ph = WIND.mul(1.7).add(origin.x.mul(0.8)).add(origin.z.mul(0.6));
    const k = mode === 'tip' ? positionGeometry.y.mul(positionGeometry.y).mul(amount) : float(amount * 0.08);
    return positionLocal.add(vec3(sin(ph).mul(k), 0, cos(ph.mul(0.83).add(1.3)).mul(k).mul(0.6)));
  })();
}

function addSway(mat, mode, amount, key = '') {
  mat.positionNode = swayNode(mode, amount);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND;
    sh.vertexShader =
      'uniform float uWind;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 swO = vec3(0.0);
        #ifdef USE_INSTANCING
          swO = instanceMatrix[3].xyz;
        #endif
        swO = (modelMatrix * vec4(swO, 1.0)).xyz;
        float swP = uWind * 1.7 + swO.x * 0.8 + swO.z * 0.6;
        float swK = ${mode === 'tip' ? `position.y * position.y * ${amount.toFixed(4)}` : amount.toFixed(4)};
        transformed.x += sin(swP) * swK;
        transformed.z += cos(swP * 0.83 + 1.3) * swK * 0.6;`,
      );
  };
  // khóa chương trình dùng cho cả WebGL lẫn WebGPU (WebGPU lấy hàm này thay cho khóa theo node), nên gồm mọi thứ làm đồ thị
  // node khác nhau (kiểu, biên độ, texture bóng)
  mat.customProgramCacheKey = () => `sway-${mode}-${amount}-${key}`;
  return mat;
}

/* ---------------- Texture vẽ bằng canvas (xám/trắng, màu thật lấy từ màu bản sao) ---------------- */

const TEX = {};
function canvasTex(key, size, draw) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  TEX[key] = t;
  return t;
}

// Lá hình trứng nhọn, gốc ở giữa cạnh dưới, có gân giữa và gân phụ
function drawLeaf(g, s) {
  g.translate(s / 2, s);
  g.beginPath();
  g.moveTo(0, -s * 0.04);
  g.bezierCurveTo(s * 0.4, -s * 0.22, s * 0.36, -s * 0.72, 0, -s * 0.98);
  g.bezierCurveTo(-s * 0.36, -s * 0.72, -s * 0.4, -s * 0.22, 0, -s * 0.04);
  const gr = g.createLinearGradient(-s * 0.35, 0, s * 0.35, 0);
  gr.addColorStop(0, '#bdbdbd');
  gr.addColorStop(0.45, '#ffffff');
  gr.addColorStop(1, '#a9a9a9');
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = s * 0.022;
  g.beginPath();
  g.moveTo(0, -s * 0.04);
  g.lineTo(0, -s * 0.9);
  g.stroke();
  g.lineWidth = s * 0.012;
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  for (let i = 1; i <= 5; i++) {
    const y = -s * (0.12 + i * 0.14);
    for (const k of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(k * s * 0.12, y - s * 0.05, k * s * 0.24 * Math.sin((i / 6) * Math.PI + 0.4), y - s * 0.12);
      g.stroke();
    }
  }
}

// Lá phong năm thùy
function drawMaple(g, s) {
  g.translate(s / 2, s * 0.62);
  g.beginPath();
  const lobes = [
    [-90, 0.58],
    [-38, 0.5],
    [10, 0.36],
    [170, 0.36],
    [218, 0.5],
  ];
  const pts = [];
  for (let a = 0; a < 360; a += 4) {
    let r = 0.14;
    for (const [la, lr] of lobes) {
      const d = Math.abs((((a - la + 540) % 360) - 180) / 180);
      r = Math.max(r, lr * Math.pow(Math.max(0, 1 - d * 4.2), 1.6));
    }
    r *= 1 + 0.06 * Math.sin(a * 0.7);
    pts.push([Math.cos((a * Math.PI) / 180) * r * s, Math.sin((a * Math.PI) / 180) * r * s]);
  }
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  const gr = g.createRadialGradient(0, 0, 2, 0, 0, s * 0.55);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(1, '#b8b8b8');
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = s * 0.015;
  for (const [la, lr] of lobes) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos((la * Math.PI) / 180) * lr * s * 0.85, Math.sin((la * Math.PI) / 180) * lr * s * 0.85);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, s * 0.36);
  g.stroke();
}

// Hoa anh đào năm cánh có khía ở đầu cánh, nhụy hồng đậm, chỉ nhị vàng
function drawBlossom(g, s) {
  g.translate(s / 2, s / 2);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(s * 0.2, -s * 0.1, s * 0.22, -s * 0.38, s * 0.06, -s * 0.46);
    g.lineTo(0, -s * 0.4);
    g.lineTo(-s * 0.06, -s * 0.46);
    g.bezierCurveTo(-s * 0.22, -s * 0.38, -s * 0.2, -s * 0.1, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, -s * 0.46);
    gr.addColorStop(0, '#f6a3bb');
    gr.addColorStop(0.35, '#ffe9f0');
    gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr;
    g.fill();
    g.restore();
  }
  g.fillStyle = '#e0607e';
  g.beginPath();
  g.arc(0, 0, s * 0.07, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffd76a';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * s * 0.11, Math.sin(a) * s * 0.11, s * 0.018, 0, Math.PI * 2);
    g.fill();
  }
}

// Một bông anh đào năm cánh (khía đầu cánh) tại (x, y), bán kính R, xoay rot; nhụy hồng sẫm, chỉ nhị vàng
function blossomAt(g, x, y, R, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(R * 0.45, -R * 0.2, R * 0.48, -R * 0.82, R * 0.13, -R);
    g.lineTo(0, -R * 0.86);
    g.lineTo(-R * 0.13, -R);
    g.bezierCurveTo(-R * 0.48, -R * 0.82, -R * 0.45, -R * 0.2, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, -R);
    gr.addColorStop(0, '#e98aa6');
    gr.addColorStop(0.3, '#ffd9e4');
    gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(200,120,150,0.35)';
    g.lineWidth = R * 0.03;
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#c94a72';
  g.beginPath();
  g.arc(0, 0, R * 0.16, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(240,200,120,0.9)';
  g.lineWidth = R * 0.025;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * R * 0.1, Math.sin(a) * R * 0.1);
    g.lineTo(Math.cos(a) * R * 0.34, Math.sin(a) * R * 0.34);
    g.stroke();
    g.fillStyle = '#ffd24a';
    g.beginPath();
    g.arc(Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36, R * 0.04, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Chùm hoa anh đào: 4 bông to nhỏ trên cuống mảnh tụ về một điểm, thêm 2 nụ hồng đậm (như chùm hoa thật trên cành)
function drawBlossomCluster(g, s) {
  const hub = [s * 0.5, s * 0.56];
  const flowers = [
    [0.33, 0.36, 0.17, 0.2],
    [0.66, 0.33, 0.16, 1.1],
    [0.5, 0.7, 0.15, 2.3],
    [0.75, 0.66, 0.12, 0.7],
  ];
  const buds = [
    [0.18, 0.62, 0.05],
    [0.84, 0.18, 0.045],
  ];
  g.strokeStyle = '#8a8a8a';
  g.lineWidth = s * 0.012;
  for (const [x, y] of [...flowers, ...buds]) {
    g.beginPath();
    g.moveTo(hub[0], hub[1]);
    g.quadraticCurveTo((hub[0] + x * s) / 2, hub[1] - s * 0.02, x * s, y * s);
    g.stroke();
  }
  for (const [x, y, r] of buds) {
    const gr = g.createRadialGradient(x * s - r * s * 0.3, y * s - r * s * 0.3, 1, x * s, y * s, r * s);
    gr.addColorStop(0, '#ffc2d4');
    gr.addColorStop(1, '#d9567f');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x * s, y * s, r * s * 0.8, r * s, 0.4, 0, Math.PI * 2);
    g.fill();
  }
  for (const [x, y, r, rot] of flowers) blossomAt(g, x * s, y * s, r * s, rot);
}

// Một cánh hoa rơi: hình giọt có khía ở đầu, hồng nhạt dần ra mép
function drawPetal(g, s) {
  g.translate(s / 2, s * 0.9);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(s * 0.4, -s * 0.2, s * 0.4, -s * 0.7, s * 0.1, -s * 0.8);
  g.lineTo(0, -s * 0.68);
  g.lineTo(-s * 0.1, -s * 0.8);
  g.bezierCurveTo(-s * 0.4, -s * 0.7, -s * 0.4, -s * 0.2, 0, 0);
  const gr = g.createLinearGradient(0, 0, 0, -s * 0.8);
  gr.addColorStop(0, '#f2a9bf');
  gr.addColorStop(1, '#ffffff');
  g.fillStyle = gr;
  g.fill();
}

// Chùm lá kim xòe ra từ gốc
function drawNeedles(g, s) {
  g.translate(s / 2, s);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const a = (t - 0.5) * 1.5;
    const len = s * (0.6 + 0.35 * Math.sin(t * Math.PI));
    g.strokeStyle = i % 3 ? '#e8e8e8' : '#ffffff';
    g.lineWidth = s * 0.014;
    g.beginPath();
    g.moveTo(Math.sin(a) * s * 0.04, -s * 0.02 - t * s * 0.25);
    g.lineTo(Math.sin(a) * len * 0.45, -s * 0.05 - Math.cos(a) * len * 0.95);
    g.stroke();
  }
  g.strokeStyle = '#9a9a9a';
  g.lineWidth = s * 0.025;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -s * 0.5);
  g.stroke();
}

// Bông nhỏ bốn cánh (tử đinh hương, cẩm tú cầu)
function drawFloret(g, s) {
  g.translate(s / 2, s / 2);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate((i / 4) * Math.PI * 2 + 0.3);
    g.beginPath();
    g.ellipse(0, -s * 0.22, s * 0.16, s * 0.22, 0, 0, Math.PI * 2);
    const gr = g.createLinearGradient(0, 0, 0, -s * 0.44);
    gr.addColorStop(0, '#d9d9d9');
    gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr;
    g.fill();
    g.restore();
  }
  g.fillStyle = '#f3e7a6';
  g.beginPath();
  g.arc(0, 0, s * 0.05, 0, Math.PI * 2);
  g.fill();
}

// Vỏ cây: sọc dọc sẫm sáng xen kẽ
function drawBark(g, s) {
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, s, s);
  const r = seeded(9);
  for (let i = 0; i < 70; i++) {
    const x = r() * s;
    g.strokeStyle = r() > 0.5 ? 'rgba(70,70,70,0.45)' : 'rgba(255,255,255,0.35)';
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    g.moveTo(x, 0);
    let y = 0;
    let cx = x;
    while (y < s) {
      y += s * 0.1;
      cx += (r() - 0.5) * 4;
      g.lineTo(cx, y);
    }
    g.stroke();
  }
}

// Cành lá nhỏ cho bụi cây: cuống mảnh cong, 5 lá bầu mọc so le và một lá ngọn, mỗi lá có gân giữa và sáng tối hai nửa
function drawSprig(g, s) {
  const leaf = (x, y, ang, L, W) => {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(W, -L * 0.25, W * 0.85, -L * 0.75, 0, -L);
    g.bezierCurveTo(-W * 0.85, -L * 0.75, -W, -L * 0.25, 0, 0);
    const gr = g.createLinearGradient(-W, 0, W, 0);
    gr.addColorStop(0, '#a8a8a8');
    gr.addColorStop(0.48, '#f4f4f4');
    gr.addColorStop(0.52, '#d0d0d0');
    gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(90,90,90,0.5)';
    g.lineWidth = s * 0.006;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = s * 0.008;
    g.beginPath();
    g.moveTo(0, -L * 0.05);
    g.lineTo(0, -L * 0.88);
    g.stroke();
    g.restore();
  };
  const stemAt = (t) => [s * 0.5 + Math.sin(t * 2.4) * s * 0.05, s * (0.99 - t * 0.8)];
  g.strokeStyle = '#8a8a8a';
  g.lineCap = 'round';
  g.lineWidth = s * 0.018;
  g.beginPath();
  for (let i = 0; i <= 20; i++) {
    const [x, y] = stemAt(i / 20);
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 5; i++) {
    const t = 0.16 + i * 0.13;
    const [x, y] = stemAt(t);
    const side = i % 2 ? 1 : -1;
    const L = s * (0.36 - i * 0.025);
    leaf(x, y, side * (0.85 - i * 0.06), L, L * 0.52);
  }
  const [tx, ty] = stemAt(0.8);
  leaf(tx, ty, 0.05, s * 0.26, s * 0.13);
}

const TEXTURES = {
  leaf: () => canvasTex('leaf', 128, drawLeaf),
  sprig: () => canvasTex('sprig', 256, drawSprig),
  maple: () => canvasTex('maple', 128, drawMaple),
  blossom: () => canvasTex('blossom', 128, drawBlossom),
  blossomCluster: () => canvasTex('blossomCluster', 256, drawBlossomCluster),
  petal: () => canvasTex('petal', 64, drawPetal),
  needles: () => canvasTex('needles', 128, drawNeedles),
  floret: () => canvasTex('floret', 64, drawFloret),
  bark: () => {
    const t = canvasTex('bark', 128, drawBark);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  },
};

/* ---------------- Vật liệu dùng chung ---------------- */

const WITHER = new THREE.Color('#b39a66');
const MATS = {};
function cached(key, make) {
  if (!MATS[key]) {
    MATS[key] = make();
    MATS[key].name ||= key; // tên để đo hiệu năng theo từng loại
  }
  return MATS[key];
}

// Mảnh lá/hoa: texture có viền trong suốt (alphaTest), hai mặt, rung theo gió; bóng đổ cũng cắt theo hình lá
function cardMaterial(tex, withered = false) {
  return cached(`card-${tex}-${withered}`, () => {
    const map = TEXTURES[tex]();
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78 });
    if (withered) m.color.copy(WITHER);
    addSway(m, 'flutter', 0.1, `card-${tex}`);
    // WebGPU không dùng customDepthMaterial: bóng cắt theo hình lá bằng alpha của texture (alphaTest được chép sang lượt vẽ bóng)
    m.castShadowNode = vec4(1, 1, 1, texture(map).a);
    m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
    return m;
  });
}
function barkMaterial(withered = false) {
  return cached(`bark-${withered}`, () => {
    const map = TEXTURES.bark();
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.95 });
    if (withered) m.color.set('#cdbb9a');
    return m;
  });
}
// Hoa, cỏ, xương rồng: màu theo đỉnh, hai mặt, ngọn lắc theo gió
function plantMaterial(sway = 0.08, withered = false) {
  return cached(`plant-${sway}-${withered}`, () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
    if (withered) m.color.copy(WITHER);
    return addSway(m, 'tip', sway);
  });
}

/* ---------------- Tiện ích dựng hình ---------------- */

const _c = new THREE.Color();

// Lưới (cols x rows) với vị trí và màu theo tham số (u, v) trong [0, 1]
function gridGeometry(cols, rows, pos, col) {
  const n = (cols + 1) * (rows + 1);
  const P = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const UV = new Float32Array(n * 2);
  const out = [0, 0, 0];
  let k = 0;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      pos(u, v, out);
      P.set(out, k * 3);
      col(u, v, _c);
      C[k * 3] = _c.r;
      C[k * 3 + 1] = _c.g;
      C[k * 3 + 2] = _c.b;
      UV[k * 2] = u;
      UV[k * 2 + 1] = v;
      k++;
    }
  }
  const idx = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const c = a + cols + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Tô một màu (hoặc theo hàm vị trí) cho geometry có sẵn để gộp được với lưới màu theo đỉnh
function paint(g, color) {
  const p = g.attributes.position;
  const C = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    if (typeof color === 'function') color(p.getX(i), p.getY(i), p.getZ(i), _c);
    else _c.set(color);
    C[i * 3] = _c.r;
    C[i * 3 + 1] = _c.g;
    C[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}
// Gộp nhiều phần (đều có index và cùng thuộc tính position/normal/uv/color) thành một geometry
const merge = (parts) => {
  // lẫn hình có chỉ mục (index) và không có thì đưa hết về dạng không chỉ mục để ghép được
  const mixed = parts.some((p) => p.index) && parts.some((p) => !p.index);
  const ready = mixed ? parts.map((p) => (p.index ? p.toNonIndexed() : p)) : parts;
  const g = mergeGeometries(ready);
  new Set([...parts, ...ready]).forEach((p) => p.dispose());
  return g;
};

// Ma trận đặt một mảnh lá: trục y của mảnh theo `dir`, mặt hướng `normal`, cỡ `size`
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
function cardMatrix(pos, dir, normal, size, out = new THREE.Matrix4()) {
  _y.copy(dir).normalize();
  _z.copy(normal).addScaledVector(_y, -normal.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _z.normalize();
  _x.crossVectors(_y, _z);
  out.makeBasis(_x.multiplyScalar(size), _y.multiplyScalar(size), _z.multiplyScalar(size));
  return out.setPosition(pos);
}

// Mảnh lá: gốc ở (0,0), dài theo +y; mảnh hoa tròn: tâm ở giữa
const CARD = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const CARD_CENTER = new THREE.PlaneGeometry(1, 1);

class Cards {
  constructor() {
    this.m = [];
    this.c = [];
  }
  add(matrix, color) {
    this.m.push(...matrix.elements);
    this.c.push(color.r, color.g, color.b);
  }
  get count() {
    return this.c.length / 3;
  }
  // Tạo InstancedMesh mới dùng chung mảng dữ liệu đã dựng
  mesh(geometry, material, castShadow = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, this.count);
    if (!this.mArr) {
      this.mArr = new Float32Array(this.m);
      this.cArr = new Float32Array(this.c);
    }
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.mArr, 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(this.cArr, 3);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (material.userData.depth) mesh.customDepthMaterial = material.userData.depth;
    mesh.computeBoundingSphere();
    return mesh;
  }
}

/* ---------------- Cây thân gỗ ---------------- */

// Bộ khung cành: đệ quy, mỗi cành chia 3 đoạn cong nhẹ, sinh cành con nghiêng `spread` quanh hướng cành mẹ
function growSkeleton(r, o) {
  const segs = [];
  const tips = [];
  const tmp = new THREE.Vector3();
  function tilt(dir, angle, az) {
    const u = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? Y : new THREE.Vector3(1, 0, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(dir, u);
    return dir
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(u, Math.cos(az) * Math.sin(angle))
      .addScaledVector(v, Math.sin(az) * Math.sin(angle))
      .normalize();
  }
  function branch(start, dir, len, rad, level) {
    const pts = [start.clone()];
    const d = dir.clone();
    const n = 3;
    for (let i = 0; i < n; i++) {
      d.addScaledVector(randDir(r, tmp), o.gnarl).normalize();
      d.y += o.up / n;
      d.normalize();
      pts.push(pts[i].clone().addScaledVector(d, len / n));
    }
    for (let i = 0; i < n; i++) {
      segs.push({ a: pts[i], b: pts[i + 1], r0: rad * (1 - (i / n) * 0.4), r1: rad * (1 - ((i + 1) / n) * 0.4) });
    }
    if (level >= o.splits.length) {
      tips.push({ pos: pts[n], dir: d.clone() });
      tips.push({ pos: pts[n - 1].clone().lerp(pts[n], 0.4), dir: d.clone() }); // thêm một chùm giữa cành cho tán dày
      return;
    }
    const k = o.splits[level];
    const az0 = r() * Math.PI * 2;
    for (let c = 0; c < k; c++) {
      const at = pts[Math.min(n, 1 + Math.floor(r() * n * 0.999 + (level === 0 ? 1 : 0)))];
      const cd = tilt(d, o.spread * rand(r, 0.75, 1.2), az0 + (c / k) * Math.PI * 2 + rand(r, -0.4, 0.4));
      branch(at, cd, len * o.lenK * rand(r, 0.85, 1.1), rad * 0.62, level + 1);
    }
  }
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(rand(r, -0.08, 0.08), 1, rand(r, -0.08, 0.08)).normalize(), o.height, o.radius, 0);
  return { segs, tips };
}

function barkGeometry(segs, color, r) {
  const q = new THREE.Quaternion();
  const parts = segs.map(({ a, b, r0, r1 }, i) => {
    const d = b.clone().sub(a);
    const len = d.length();
    // gốc thân loe rộng như rễ bám đất
    const flare = i === 0 ? 1.45 : 1;
    const g = new THREE.CylinderGeometry(r1, r0 * flare, len + r0 * 0.5, 8, 2, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(q.setFromUnitVectors(Y, d.normalize()));
    g.translate(a.x, a.y, a.z);
    const shade = _c.set(color).multiplyScalar(rand(r, 0.82, 1.08)).clone();
    return paint(g, shade);
  });
  return merge(parts);
}

// Cấu hình từng loại cây (kích thước theo đơn vị khu vườn: cây trưởng thành cao ~1.1)
const TREE_KINDS = {
  // Anh đào (hạt anh đào): thân gốc xù xì hơi nghiêng, cành vươn ngang thành tán ô rộng, mỗi mảnh là một chùm 4 hoa + 2 nụ;
  // lẫn vài lá non màu đồng, cánh hoa rụng rải quanh gốc
  sakura: {
    bark: '#4e3029',
    tex: 'blossomCluster',
    center: true,
    palette: ['#ffc4d4', '#ffb0c6', '#ffe0ea', '#f79bb8', '#fff2f6', '#ffd0dd'],
    skel: { height: 0.38, radius: 0.062, splits: [3, 3, 3], spread: 0.86, lenK: 0.7, gnarl: 0.3, up: 0.27 },
    perTip: 12,
    cluster: 0.11,
    size: [0.1, 0.14],
    extraSize: [0.035, 0.05],
    extraTex: 'leaf',
    extraPalette: ['#9fb65a', '#b5874a', '#8fae52'],
    extraPerTip: 1,
    groundPetals: { count: 46, radius: 0.5, palette: ['#ffd0dd', '#ffb8cb', '#fff0f4'] },
    seed: 4,
  },
  // Cây cầu vồng (hạt quà mốc cấp 15, không bán): dáng tán ô như anh đào, hoa năm cánh đủ bảy sắc cầu vồng pastel,
  // cánh hoa nhiều màu rụng quanh gốc
  rainbow: {
    bark: '#5a3d4a',
    tex: 'blossom',
    center: true,
    palette: ['#ff8fa3', '#ffb86b', '#ffe66b', '#8fe388', '#7fc8f8', '#9fa8ff', '#d39ddb'],
    skel: { height: 0.38, radius: 0.06, splits: [3, 3, 3], spread: 0.86, lenK: 0.7, gnarl: 0.28, up: 0.27 },
    perTip: 14,
    cluster: 0.11,
    size: [0.08, 0.12],
    extraTex: 'leaf',
    extraPalette: ['#7cae5a', '#8dbd64'],
    extraPerTip: 1,
    groundPetals: { count: 40, radius: 0.5, palette: ['#ffb3c1', '#ffd59e', '#fff1a6', '#b8f0b0', '#b3dcfa', '#d9c2f0'] },
    seed: 23,
  },
  // Anh đào lớn ở sân thú cưng: nhiều tầng cành hơn, phóng to bằng scale
  sakuraBig: {
    bark: '#5e3c2e',
    tex: 'blossom',
    center: true,
    palette: ['#ffd1dc', '#ffc2d3', '#ffe6ee', '#f8aac3', '#ffffff', '#fbb6c9'],
    skel: { height: 0.42, radius: 0.05, splits: [3, 3, 3, 2], spread: 0.68, lenK: 0.66, gnarl: 0.3, up: 0.22 },
    perTip: 9,
    cluster: 0.075,
    size: [0.042, 0.062],
    extraTex: 'leaf',
    extraPalette: ['#7cae5a', '#8dbd64'],
    extraPerTip: 1,
    seed: 17,
  },
  maple: {
    bark: '#5a3b2c',
    tex: 'maple',
    palette: ['#e8572a', '#f07a2e', '#d8401f', '#f2a03a', '#c9341c', '#f5b742'],
    skel: { height: 0.36, radius: 0.05, splits: [3, 3, 2], spread: 0.7, lenK: 0.66, gnarl: 0.22, up: 0.35 },
    perTip: 20,
    cluster: 0.16,
    size: [0.1, 0.14],
    seed: 5,
  },
  orange: {
    bark: '#6a4a33',
    tex: 'leaf',
    palette: ['#2f7a3a', '#3d8c45', '#2a6b33', '#4d9c50', '#367f3e'],
    skel: { height: 0.32, radius: 0.052, splits: [3, 3, 2], spread: 0.85, lenK: 0.64, gnarl: 0.24, up: 0.2 },
    perTip: 20,
    cluster: 0.16,
    size: [0.085, 0.115],
    fruit: '#ff9a2e',
    seed: 7,
  },
  frost: {
    bark: '#8c97a3',
    tex: 'leaf',
    palette: ['#d8eef8', '#b8dcef', '#e9f6fc', '#a7cfe6', '#c6e6f5'],
    skel: { height: 0.38, radius: 0.05, splits: [3, 3, 2], spread: 0.65, lenK: 0.66, gnarl: 0.2, up: 0.4 },
    perTip: 18,
    cluster: 0.14,
    size: [0.08, 0.11],
    seed: 9,
  },
  lilac: {
    bark: '#5c4434',
    tex: 'leaf',
    palette: ['#4f8f45', '#5f9f50', '#437f3c'],
    skel: { height: 0.34, radius: 0.05, splits: [3, 3, 2], spread: 0.75, lenK: 0.64, gnarl: 0.24, up: 0.3 },
    perTip: 14,
    cluster: 0.14,
    size: [0.08, 0.11],
    panicle: ['#b48ce8', '#a074d8', '#c9a6f2', '#8f62c8', '#d8bdf7'],
    seed: 11,
  },
};

// Giai đoạn trước khi ra hoa của cây thân gỗ (khu vườn): cùng khung cành giống loài nhưng
//   young  = cây con: thân mảnh, chỉ hai tầng cành, lá xanh non thưa;
//   mature = tán lá xanh đầy đủ (phong còn xanh chưa đỏ, cây sương còn xanh lục chưa phủ băng), kèm dấu hiệu sắp ra hoa:
//            anh đào lấm tấm nụ hồng, tử đinh hương nụ tím, cam có quả xanh.
const LEAF_GREENS = ['#3f8f3c', '#4f9f45', '#5aa84a', '#367f37', '#6db554'];
const STAGE_LEAVES = {
  maple: ['#7fae3f', '#93b844', '#6c9e3a', '#a8c24e', '#88b341'],
  frost: ['#4f9a6a', '#5fab78', '#468c60', '#6cb585'], // còn xanh lục, ra hoa mới phủ trắng băng
};
const MATURE_HINT = {
  sakura: { extraTex: 'petal', extraPalette: ['#ffb6c9', '#f79bb8', '#ffd0dd'], extraSize: [0.022, 0.032], extraPerTip: 3 },
  lilac: { extraTex: 'floret', extraPalette: ['#8a9a6a', '#9a86bf', '#7f9a62'], extraSize: [0.022, 0.03], extraPerTip: 1 }, // nụ xanh ửng tím
  orange: { fruit: '#8dbb45' },
  rainbow: { extraTex: 'petal', extraPalette: ['#ffb3c1', '#ffe08a', '#b3dcfa', '#c9b3f0'], extraSize: [0.022, 0.032], extraPerTip: 3 },
};
function stageTreeOptions(kind, stage) {
  const o = TREE_KINDS[kind];
  const tex = kind === 'maple' ? 'maple' : 'leaf';
  const palette = STAGE_LEAVES[kind] ?? LEAF_GREENS;
  if (stage === 'young') {
    return {
      bark: o.bark,
      tex,
      palette,
      skel: { ...o.skel, height: o.skel.height * 0.85, radius: o.skel.radius * 0.45, splits: [2, 2], lenK: 0.72, gnarl: o.skel.gnarl * 0.6 },
      perTip: 7,
      cluster: 0.075,
      size: [0.075, 0.1],
      seed: o.seed + 100,
    };
  }
  return { bark: o.bark, tex, palette, skel: o.skel, perTip: 16, cluster: o.cluster, size: [0.085, 0.12], seed: o.seed, ...MATURE_HINT[kind] };
}

const TEMPLATES = {};
function treeTemplate(kind, stage = 'bloom') {
  const key = `${kind}-${stage}`;
  if (TEMPLATES[key]) return TEMPLATES[key];
  const o = stage === 'bloom' ? TREE_KINDS[kind] : stageTreeOptions(kind, stage);
  const r = seeded(o.seed);
  const { segs, tips } = growSkeleton(r, o.skel);
  const bark = barkGeometry(segs, o.bark, r);
  const crown = new THREE.Vector3();
  tips.forEach((t) => crown.add(t.pos));
  crown.divideScalar(tips.length);
  crown.y -= 0.08;

  const cards = new Cards();
  const extra = new Cards();
  const panicles = new Cards();
  const fruits = new Cards();
  const petals = new Cards();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const d = new THREE.Vector3();
  const place = (set, palette, center, size, cluster, tip) => {
    p.copy(tip.pos).addScaledVector(randInSphere(r), cluster).addScaledVector(tip.dir, cluster * 0.3);
    n.copy(p).sub(crown).normalize().addScaledVector(randDir(r), 0.9).normalize();
    d.copy(randDir(r));
    const s = rand(r, size[0], size[1]);
    if (center) p.addScaledVector(n, s * 0.2);
    set.add(cardMatrix(p, d, n, s, m), _c.set(pick(r, palette)).multiplyScalar(rand(r, 0.9, 1.05)));
  };
  for (const tip of tips) {
    for (let i = 0; i < o.perTip; i++) place(cards, o.palette, o.center, o.size, o.cluster, tip);
    for (let i = 0; i < (o.extraPerTip ?? 0); i++) place(extra, o.extraPalette, false, o.extraSize ?? o.size, o.cluster, tip);
    // Chùm hoa tử đinh hương: hình nón dựng đứng ở đầu cành, nhiều bông nhỏ hướng ra ngoài
    if (o.panicle && r() < 0.75) {
      for (let i = 0; i < 16; i++) {
        const t = i / 16;
        const a = r() * Math.PI * 2;
        const rad = 0.045 * (1 - t * 0.8);
        p.copy(tip.pos).add(new THREE.Vector3(Math.cos(a) * rad, 0.02 + t * 0.15, Math.sin(a) * rad));
        n.set(Math.cos(a), 0.4, Math.sin(a)).normalize();
        panicles.add(cardMatrix(p, randDir(r, d), n, rand(r, 0.035, 0.05), m), _c.set(pick(r, o.panicle)));
      }
    }
    if (o.fruit && r() < 0.45) {
      p.copy(tip.pos).addScaledVector(randInSphere(r), o.cluster * 0.6);
      p.addScaledVector(n.copy(p).sub(crown).normalize(), 0.03);
      const s = rand(r, 0.032, 0.042);
      m.compose(p, new THREE.Quaternion(), new THREE.Vector3(s, s, s));
      fruits.add(m, _c.set(o.fruit).multiplyScalar(rand(r, 0.9, 1.05)));
    }
  }
  // Cánh hoa rụng nằm rải quanh gốc (dày gần gốc, thưa dần ra ngoài), mặt hướng lên, hơi nghiêng
  if (o.groundPetals) {
    const { count, radius, palette } = o.groundPetals;
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const rr = radius * Math.sqrt(r()) * rand(r, 0.3, 1);
      p.set(Math.cos(a) * rr, 0.004 + r() * 0.004, Math.sin(a) * rr);
      n.set(rand(r, -0.25, 0.25), 1, rand(r, -0.25, 0.25)).normalize();
      d.set(Math.cos(r() * 6.3), 0, Math.sin(r() * 6.3));
      petals.add(cardMatrix(p, d, n, rand(r, 0.035, 0.05), m), _c.set(pick(r, palette)));
    }
  }
  TEMPLATES[key] = { o, bark, cards, extra, panicles, fruits, petals };
  return TEMPLATES[key];
}

const FRUIT_GEO = new THREE.SphereGeometry(1, 12, 10);
const FRUIT_MAT = new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.4 });

// Cây thân gỗ theo loại (TREE_KINDS) và giai đoạn (sprout = cây mầm, young, mature, bloom = dáng đầy đủ);
// trả về Group mới (dùng chung geometry/vật liệu)
export function createTree(kind, { withered = false, stage = 'bloom' } = {}) {
  if (stage === 'sprout') {
    const m = plantMesh(TREE_SPROUTS[kind] ? TREE_SPROUTS[kind]() : seedlingGeometry('tree'), 0.2, withered);
    m.scale.setScalar(1.3); // mầm cây thân gỗ to hơn chút để thấy rõ dáng lá riêng từng loài
    return m;
  }
  const t = treeTemplate(kind, stage);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(t.bark, barkMaterial(withered));
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);
  g.add(t.cards.mesh(t.o.center ? CARD_CENTER : CARD, cardMaterial(t.o.tex, withered)));
  if (t.extra.count) g.add(t.extra.mesh(CARD, cardMaterial(t.o.extraTex, withered)));
  if (t.petals.count) g.add(t.petals.mesh(CARD_CENTER, cardMaterial('petal', withered), false));
  if (t.panicles.count && !withered) g.add(t.panicles.mesh(CARD_CENTER, cardMaterial('floret', false), false));
  if (t.fruits.count && !withered) g.add(t.fruits.mesh(FRUIT_GEO, FRUIT_MAT));
  return g;
}

/* ---------------- Thông ---------------- */

let PINE = null;
function pineTemplate() {
  if (PINE) return PINE;
  const r = seeded(21);
  const H = 1.2;
  const parts = [paint(new THREE.CylinderGeometry(0.008, 0.06, H, 9, 3).translate(0, H / 2, 0), '#5a3d2b')];
  const cards = new Cards();
  const m = new THREE.Matrix4();
  const palette = ['#2f6b4f', '#3a7a58', '#285f45', '#44855f', '#336f52'];
  const q = new THREE.Quaternion();
  const whorls = 10;
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1);
    const y = H * (0.16 + 0.78 * t);
    const L = 0.46 * Math.pow(1 - t, 0.85) + 0.06;
    const k = 7 - Math.round(t * 3);
    for (let b = 0; b < k; b++) {
      const a = (b / k) * Math.PI * 2 + i * 0.7 + rand(r, -0.2, 0.2);
      const dir = new THREE.Vector3(Math.cos(a), -0.18 - 0.12 * (1 - t), Math.sin(a)).normalize();
      const start = new THREE.Vector3(0, y, 0);
      const br = new THREE.CylinderGeometry(0.003, 0.011 * (1 - t) + 0.004, L, 5).translate(0, L / 2, 0);
      br.applyQuaternion(q.setFromUnitVectors(Y, dir));
      br.translate(0, y, 0);
      parts.push(paint(br, '#4e3626'));
      // Chùm lá kim dọc cành, xòe sang hai bên và rủ nhẹ xuống
      for (let s = 0.12; s <= 1.001; s += 0.16) {
        const p = start.clone().addScaledVector(dir, L * s);
        for (const side of [-1, 1]) {
          const leafDir = dir.clone().applyAxisAngle(Y, side * rand(r, 0.5, 0.9)).add(new THREE.Vector3(0, rand(r, -0.35, 0.05), 0));
          const normal = new THREE.Vector3(0, 1, 0).addScaledVector(dir, 0.3);
          cards.add(cardMatrix(p, leafDir, normal, rand(r, 0.11, 0.15) * (1 - t * 0.35), m), _c.set(pick(r, palette)));
        }
      }
    }
  }
  // Ngọn
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    cards.add(
      cardMatrix(new THREE.Vector3(0, H * 0.92, 0), new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.16, m),
      _c.set(pick(r, palette)),
    );
  }
  PINE = { bark: merge(parts), cards };
  return PINE;
}

export function createPine({ withered = false } = {}) {
  const t = pineTemplate();
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(t.bark, barkMaterial(withered));
  trunk.castShadow = true;
  g.add(trunk);
  g.add(t.cards.mesh(CARD, cardMaterial('needles', withered)));
  return g;
}

/* ---------------- Hoa ---------------- */

const GREEN_DARK = new THREE.Color('#215c24');
const GREEN = new THREE.Color('#3b8c35');
const GREEN_LIGHT = new THREE.Color('#6cb34f');

function stem(points, radius, color = '#4c8f3f') {
  return paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 10, radius, 6, false), color);
}

// Lá dài mọc từ gốc, cong ra ngoài, gập nhẹ theo gân giữa (tulip, cỏ lá to)
function strapLeaf(L, W, out, angle) {
  return gridGeometry(
    4,
    10,
    (u, v, o) => {
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.75);
      const x = (u * 2 - 1) * w;
      o[0] = x;
      o[1] = L * v * (1 - 0.3 * v);
      o[2] = out * L * v * v + Math.abs(x) * 0.4;
    },
    (u, v, c) => c.copy(GREEN_DARK).lerp(GREEN_LIGHT, v * 0.8),
  ).rotateY(angle);
}

// Lá tulip: bản rộng hình mác (rộng nhất ở khoảng 1/3 gốc, thuôn nhọn ở chóp), ôm sát gốc rồi cong ra ngoài (arch:
// 0 = dựng đứng, 1 = cong ngả hẳn), lòng lá khum lòng máng dọc gân giữa, mép lượn sóng nhẹ; màu xanh xám phủ phấn,
// gân giữa sẫm hơn, mép nhạt. Gốc ở (0,0,0), lá ngả về +z rồi xoay quanh trục y theo `angle`.
const TULIP_DEEP = new THREE.Color('#25472e');
const TULIP_MID = new THREE.Color('#3a7046');
const TULIP_BLOOM = new THREE.Color('#6a9a77');
function tulipLeaf(L, W, arch, angle, seed = 1) {
  const wave = 1 + (seed % 3);
  return gridGeometry(
    6,
    14,
    (u, v, o) => {
      const side = u * 2 - 1;
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.65) * (1.15 - 0.45 * v) * (v < 0.12 ? 0.55 + v * 3.7 : 1);
      const x = side * w * (1 + 0.04 * Math.sin(v * 22 + wave) * side * side);
      // đường gân giữa cong dần ra ngoài
      const y = L * v * (1 - 0.42 * arch * v);
      const z = L * arch * 0.55 * v * v;
      const cup = 0.28 * w * (1 - side * side); // lòng máng: gân giữa lõm vào trong, hai mép vểnh lên
      o[0] = x;
      o[1] = y + cup * arch * 0.6;
      o[2] = z - cup * (1 - arch * 0.5) + (v < 0.15 ? -Math.abs(side) * w * 0.6 : 0); // gốc lá cuộn ôm thân
    },
    (u, v, c) => {
      const side = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(side * side) / 0.01);
      c.copy(TULIP_MID)
        .lerp(TULIP_BLOOM, 0.25 * side + 0.15 * v)
        .lerp(TULIP_DEEP, mid * 0.55 + (v < 0.1 ? 0.3 : 0));
    },
  ).rotateY(angle);
}

// Lá bản rộng có cuống, rủ xuống (hướng dương, cẩm tú cầu)
function broadLeaf(L, W, droop) {
  return gridGeometry(
    4,
    8,
    (u, v, o) => {
      const w = W * Math.pow(Math.sin(Math.PI * v), 0.6) * (1 + 0.35 * (1 - v));
      const x = (u * 2 - 1) * w;
      o[0] = x;
      o[1] = L * (0.35 * v - droop * v * v) + Math.abs(x) * 0.25;
      o[2] = L * v;
    },
    (u, v, c) => c.copy(GREEN_DARK).lerp(GREEN, 0.4 + 0.6 * Math.abs(u * 2 - 1) * 0.5 + 0.3 * v),
  );
}

// Cánh hoa phẳng hơi khum, gốc ở tâm, dài theo +z (xếp vòng quanh trục y)
function flatPetal(r0, len, wid, cup, base, tip) {
  const cb = new THREE.Color(base);
  const ct = new THREE.Color(tip);
  return gridGeometry(
    2,
    5,
    (u, v, o) => {
      const w = wid * Math.pow(Math.sin(Math.PI * (0.12 + 0.86 * v)), 0.7);
      o[0] = (u * 2 - 1) * w;
      o[1] = cup * v * v + Math.abs(u * 2 - 1) * w * 0.3;
      o[2] = r0 + len * v;
    },
    (u, v, c) => c.copy(cb).lerp(ct, smooth(0, 0.6, v)),
  );
}

const GEOS = {};
function geoCached(key, make) {
  return GEOS[key] ?? (GEOS[key] = make());
}

// Tulip: sáu cánh khum thành chén, đầu cánh nhọn khép vào; thân cong nhẹ, hai lá dài
function tulipGeometry(color, seed = 1) {
  return geoCached(`tulip-${color}-${seed}`, () => {
    const r = seeded(seed * 31 + 7);
    const h = rand(r, 0.36, 0.46);
    const lean = rand(r, -0.04, 0.04);
    const col = new THREE.Color(color);
    const base = col.clone().lerp(new THREE.Color('#f6e27a'), 0.45);
    const parts = [
      stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.5, h * 0.5, 0.01), new THREE.Vector3(lean, h, 0)], 0.011),
      tulipLeaf(0.24, 0.05, 0.75, rand(r, 0, Math.PI), seed),
      tulipLeaf(0.2, 0.045, 0.85, rand(r, Math.PI, Math.PI * 2), seed + 1),
    ];
    for (let i = 0; i < 6; i++) {
      const R = i % 2 ? 0.05 : 0.046;
      const H = 0.1;
      const petal = gridGeometry(
        6,
        8,
        (u, v, o) => {
          const w = Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * v)), 0.65);
          const phi = (u * 2 - 1) * 0.6 * w;
          const rr = R * (0.5 + 0.55 * Math.sin(Math.PI * v * 0.9));
          o[0] = rr * Math.sin(phi);
          o[1] = v * H;
          o[2] = rr * Math.cos(phi);
        },
        (u, v, c) => c.copy(base).lerp(col, smooth(0, 0.4, v)).multiplyScalar(0.85 + 0.2 * v),
      );
      petal.rotateY((i / 6) * Math.PI * 2 + (i % 2) * 0.1);
      petal.translate(lean, h - 0.015, 0);
      parts.push(petal);
    }
    return merge(parts);
  });
}

// Lá hướng dương: cuống lá ngắn rồi phiến lá hình tim to bản, mép răng cưa nhẹ, gân giữa và gân phụ sáng hơn,
// phiến lá khum lòng máng và rủ xuống ở chóp (droop). Gốc ở thân (0,0,0), lá vươn theo +z.
function sunflowerLeaf(L, droop, seed) {
  const r = seeded(seed * 17 + 3);
  const P = L * 0.28; // cuống
  const petiole = stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, P * 0.35, P * 0.6), new THREE.Vector3(0, P * 0.45, P)], 0.006, '#5f9a3c');
  const blade = gridGeometry(
    8,
    14,
    (u, v, o) => {
      // tim: rộng nhất ở 1/3 gốc, gốc lõm, chóp nhọn
      const w = L * 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)), 0.85) * (1 + 0.5 * Math.exp(-((v - 0.25) ** 2) / 0.04));
      const side = u * 2 - 1;
      const serr = 1 + 0.06 * Math.sin(v * 38) * Math.abs(side); // răng cưa ở mép
      const x = side * w * serr;
      const z = P + L * v - (v < 0.08 ? 0.03 * L * (1 - Math.abs(side)) : 0); // gốc phiến lõm vào chỗ cuống
      o[0] = x;
      o[1] = P * 0.45 + L * (0.25 * v - droop * v * v) + Math.abs(side) ** 2 * w * 0.35 + rand(r, -0.003, 0.003);
      o[2] = z;
    },
    (u, v, c) => {
      const side = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(side * side) / 0.004); // gân giữa
      const vein = Math.pow(Math.max(0, Math.sin((v * 7 - side * 2.2) * Math.PI)), 12) * (1 - side) * 0.6; // gân phụ chéo
      c.copy(GREEN_DARK)
        .lerp(GREEN, 0.35 + 0.35 * v + 0.25 * side)
        .lerp(GREEN_LIGHT, Math.min(1, mid * 0.7 + vein))
        .multiplyScalar(0.82);
    },
  );
  return merge([petiole, blade]);
}

// Hướng dương: thân cao, bảy lá to hình tim mọc so le (sunflowerLeaf), đĩa hạt nâu với hai vòng cánh vàng, đài xanh phía sau; mặt hoa ngửa về phía trước
function sunflowerGeometry() {
  return geoCached('sunflower', () => {
    const H = 0.78;
    const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, H * 0.5, -0.01), new THREE.Vector3(0, H, 0.03)], 0.017)];
    // 7 lá to hình tim mọc so le dọc thân (góc lệch ~137°), lá dưới to rủ nhiều, lá trên nhỏ hướng lên
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = 0.08 + t * 0.56;
      const L = 0.2 - t * 0.09;
      parts.push(sunflowerLeaf(L, 0.55 - t * 0.3, i).rotateY(i * 2.4 + 0.5).translate(0.02 * t, y, 0));
    }
    const head = [];
    const disk = new THREE.CylinderGeometry(0.075, 0.08, 0.035, 28, 3);
    head.push(
      paint(disk, (x, y, z, c) => {
        const d = Math.hypot(x, z) / 0.08;
        c.set('#3a2213').lerp(new THREE.Color('#7a4a1e'), smooth(0.55, 1, d));
        if (y < 0) c.set('#5f8f3a');
      }),
    );
    for (let i = 0; i < 16; i++) head.push(flatPetal(0.065, 0.1, 0.024, 0.02, '#f08a00', '#ffc800').rotateY((i / 16) * Math.PI * 2).translate(0, 0.012, 0));
    for (let i = 0; i < 16; i++) head.push(flatPetal(0.06, 0.09, 0.022, 0.03, '#e07800', '#ffbb00').rotateY(((i + 0.5) / 16) * Math.PI * 2).translate(0, 0.002, 0));
    for (let i = 0; i < 12; i++) head.push(flatPetal(0.05, 0.05, 0.016, -0.01, '#3f7a2a', '#5f9a3c').rotateY((i / 12) * Math.PI * 2).translate(0, -0.012, 0));
    const headGeo = merge(head);
    headGeo.rotateX(1.05);
    headGeo.translate(0, H + 0.02, 0.06);
    parts.push(headGeo);
    return merge(parts);
  });
}

// Cẩm tú cầu: quả cầu hàng chục bông nhỏ bốn cánh (màu biến thiên), lá to bên dưới
function hydrangeaGeometry(palette, seed = 1) {
  return geoCached(`hydrangea-${palette.join()}-${seed}`, () => {
    const r = seeded(seed * 13 + 3);
    const R = 0.2;
    const parts = [];
    const floretBase = [];
    for (let i = 0; i < 4; i++) floretBase.push(flatPetal(0.004, 0.026, 0.017, 0.006, '#ffffff', '#ffffff').rotateY((i / 4) * Math.PI * 2));
    const floret = merge(floretBase);
    const N = 90;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      // Phân bố đều trên nửa trên quả cầu (xoắn ốc Fibonacci)
      const y = 1 - (i / (N - 1)) * 1.25;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.399963;
      const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).normalize();
      const f = floret.clone();
      const col = new THREE.Color(pick(r, palette)).lerp(new THREE.Color('#ffffff'), rand(r, 0, 0.25));
      paint(f, (x, yy, z, c) => c.copy(col).multiplyScalar(0.8 + Math.hypot(x, z) * 8));
      m.compose(dir.clone().multiplyScalar(R).add(new THREE.Vector3(0, 0.26, 0)), q.setFromUnitVectors(Y, dir), new THREE.Vector3(1, 1, 1));
      f.applyMatrix4(m);
      parts.push(f);
    }
    floret.dispose();
    for (let i = 0; i < 6; i++) parts.push(broadLeaf(0.2, 0.08, 0.7).rotateY((i / 6) * Math.PI * 2 + rand(r, -0.3, 0.3)).translate(0, 0.08, 0));
    parts.push(stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.15, 0)], 0.02));
    return merge(parts);
  });
}

// Xương rồng: thân trụ có 9 khía, đỉnh tròn, hai nhánh tay, gai trắng dọc sống khía, hoa hồng trên đỉnh.
// Theo giai đoạn: sprout = cục tròn nhỏ có gai; young = trụ thấp chưa có nhánh; mature = đủ hai nhánh, nụ hồng trên đỉnh;
// bloom = nở hoa.
const CACTUS_STAGE = {
  sprout: { R: 0.05, H: 0.08, rows: 2, arms: false, top: null },
  young: { R: 0.075, H: 0.34, rows: 4, arms: false, top: null },
  mature: { R: 0.09, H: 0.62, rows: 6, arms: true, top: 'bud' },
  bloom: { R: 0.09, H: 0.62, rows: 6, arms: true, top: 'flower' },
};
function cactusGeometry(stage = 'bloom') {
  const st = CACTUS_STAGE[stage] ?? CACTUS_STAGE.bloom;
  return geoCached(`cactus-${stage}`, () => {
    const RIBS = 9;
    const column = (R, H) =>
      gridGeometry(
        36,
        16,
        (u, v, o) => {
          const th = u * Math.PI * 2;
          let rr = R * (1 + 0.1 * Math.cos(RIBS * th));
          let y = v * H;
          if (v > 0.8) {
            const k = (v - 0.8) / 0.2;
            rr *= Math.sqrt(Math.max(0, 1 - k * k));
            y = 0.8 * H + R * Math.sin((k * Math.PI) / 2);
          }
          o[0] = Math.cos(th) * rr;
          o[1] = y;
          o[2] = Math.sin(th) * rr;
        },
        (u, v, c) => c.set('#2f7a3e').lerp(new THREE.Color('#62a85a'), 0.5 + 0.5 * Math.cos(RIBS * u * Math.PI * 2)).multiplyScalar(0.85 + 0.2 * v),
      );
    const parts = [column(st.R, st.H)];
    const spines = [];
    const addSpines = (R, H, ox, oy, rows) => {
      for (let k = 0; k < RIBS; k++) {
        const th = (k / RIBS) * Math.PI * 2;
        for (let j = 1; j <= rows; j++) {
          const y = (j / (rows + 1)) * H * 0.85;
          const dir = new THREE.Vector3(Math.cos(th), 0.2, Math.sin(th)).normalize();
          const g = new THREE.ConeGeometry(0.003, 0.03, 3).translate(0, 0.015, 0);
          g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir));
          g.translate(ox + Math.cos(th) * R * 1.1, oy + y, Math.sin(th) * R * 1.1);
          spines.push(paint(g, '#f4f0dc'));
        }
      }
    };
    addSpines(st.R, st.H, 0, 0, st.rows);
    for (const [s, y, H] of st.arms
      ? [
          [1, 0.2, 0.24],
          [-1, 0.3, 0.18],
        ]
      : []) {
      const ax = s * 0.15;
      parts.push(column(0.045, H).translate(ax, y + 0.05, 0));
      parts.push(
        paint(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.06, y, 0), new THREE.Vector3(s * 0.12, y + 0.01, 0), new THREE.Vector3(ax, y + 0.07, 0)]),
            8,
            0.042,
            10,
            false,
          ),
          '#3f8a48',
        ),
      );
      addSpines(0.045, H, ax, y + 0.05, 3);
    }
    parts.push(...spines);
    const topY = st.H + st.R * 0.9;
    if (st.top === 'flower') {
      for (let i = 0; i < 8; i++) parts.push(flatPetal(0.01, 0.045, 0.014, 0.03, '#f27aa0', '#ffb3cc').rotateY((i / 8) * Math.PI * 2).translate(0, 0.7, 0));
      parts.push(paint(new THREE.SphereGeometry(0.014, 8, 6).translate(0, 0.705, 0), '#ffd84a'));
    } else if (st.top === 'bud') {
      // nụ hoa: bầu xanh có vảy, chóp hồng hé
      parts.push(paint(new THREE.SphereGeometry(0.022, 12, 10).scale(1, 1.35, 1).translate(0, topY + 0.01, 0), (x, y, z, c) => c.set('#6aa84a').lerp(new THREE.Color('#f27aa0'), smooth(topY + 0.012, topY + 0.035, y))));
    }
    return merge(parts);
  });
}

// Lá mầm: phiến bầu dục dày, mở ngang ra hai bên (dài theo +z)
function cotyledon(L, W) {
  return gridGeometry(
    4,
    6,
    (u, v, o) => {
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)), 0.8);
      const x = (u * 2 - 1) * w;
      o[0] = x;
      o[1] = L * 0.3 * v - L * 0.2 * v * v + Math.abs(x) * 0.35;
      o[2] = L * v;
    },
    (u, v, c) => c.copy(GREEN).lerp(GREEN_LIGHT, 0.35 + 0.5 * v),
  );
}
// Cây mầm (giai đoạn Nảy mầm): thân non cong nhẹ, hai lá mầm tròn mở hai bên, lá thật đầu tiên nhú giữa, vỏ hạt cạnh gốc.
// kind: 'sunflower' (vỏ hạt hướng dương sọc đen trắng, lá thật hình tim), 'rose' (thân đỏ nâu có gai, lá kép ba chét),
// 'tree' (thân hóa gỗ nâu, đôi lá thật có cuống)
function seedlingGeometry(kind) {
  return geoCached(`seedling-${kind}`, () => {
    const H = { sunflower: 0.15, rose: 0.12, tree: 0.17 }[kind];
    const stemColor = { sunflower: '#8fbf5a', rose: '#7a4a3a', tree: '#6b5a3a' }[kind];
    const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.012, H * 0.5, 0), new THREE.Vector3(0, H, 0.005)], kind === 'tree' ? 0.008 : 0.006, stemColor)];
    const capY = kind === 'tree' ? H * 0.55 : H;
    parts.push(cotyledon(0.065, 0.028).rotateY(Math.PI / 2).translate(0, capY, 0), cotyledon(0.065, 0.028).rotateY(-Math.PI / 2).translate(0, capY, 0));
    if (kind === 'sunflower') {
      parts.push(sunflowerLeaf(0.045, 0.05, 21).translate(0, H - 0.005, 0), sunflowerLeaf(0.04, 0.05, 22).rotateY(Math.PI).translate(0, H - 0.005, 0));
      // vỏ hạt hướng dương: hình giọt dẹt, sọc đen xám
      parts.push(paint(new THREE.SphereGeometry(0.018, 10, 8).scale(0.6, 0.4, 1.3).rotateY(0.7).translate(0.05, 0.006, 0.03), (x, y, z, c) => c.set(Math.sin(x * 260 + z * 120) > 0.3 ? '#e8e4da' : '#2a2622')));
    } else if (kind === 'rose') {
      for (let i = 0; i < 3; i++) parts.push(broadLeaf(0.035, 0.016, 0.15).rotateY((i / 3) * Math.PI * 2 + 0.4).translate(0, H + 0.004, 0));
      [0.35, 0.65].forEach((t, i) => parts.push(paint(new THREE.ConeGeometry(0.004, 0.014, 4).rotateZ(i ? 1.2 : -1.2).translate(i ? 0.009 : -0.009, H * t, 0), '#b07a5a')));
    } else {
      parts.push(broadLeaf(0.07, 0.026, 0.25).rotateY(0.3).translate(0, H, 0), broadLeaf(0.07, 0.026, 0.25).rotateY(Math.PI + 0.3).translate(0, H, 0));
      parts.push(paint(new THREE.SphereGeometry(0.012, 8, 6).translate(0, H + 0.008, 0), '#7fb35a')); // chồi ngọn
    }
    return merge(parts);
  });
}

/* ---- Cây mầm riêng từng loài cây thân gỗ (khu vườn): dựng theo mầm thật để phân biệt được ngay từ lúc nảy mầm ---- */

// Phiến lá phẳng theo đường viền (đơn vị: chiều dài L, gốc lá ở (0,0), trục lá theo +y), tô màu theo vị trí dọc lá,
// rồi đặt lên cây: ngả ra ngoài một góc `lift` so với phương ngang, xoay quanh thân theo `angle`, gắn ở độ cao `y`
function shapeLeaf(outline, L, colorAt, { lift = 0.5, angle = 0, y = 0, out = 0 } = {}) {
  const shape = new THREE.Shape(outline.map(([x, yy]) => new THREE.Vector2(x * L, yy * L)));
  const g = new THREE.ShapeGeometry(shape, 12);
  paint(g, (x, yy, z, c) => colorAt(Math.max(0, Math.min(1, yy / L)), Math.abs(x) / L, c));
  // khum nhẹ dọc gân giữa cho lá có độ dày thị giác
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, (Math.abs(pos.getX(i)) / L) ** 2 * L * 0.5);
  g.computeVertexNormals();
  g.rotateX(-(Math.PI / 2 - lift));
  g.rotateY(angle);
  g.translate(Math.sin(angle) * out, y, Math.cos(angle) * out);
  return g;
}
// Đường viền lá: trả mảng điểm [x, y] (đơn vị chiều dài lá) đi vòng quanh phiến
function outlineFrom(widthAt, n = 24, teeth = 0) {
  const right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const serr = teeth ? 1 + 0.12 * (i % 2 ? 1 : -1) * Math.sin(Math.PI * t) : 1;
    right.push([widthAt(t) * serr, t]);
  }
  return [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
}
// lá phong chân vịt 5 thùy nhọn, mép răng thưa (tâm phiến ở 0.45 chiều dài)
function mapleOutline() {
  const pts = [];
  const N = 80;
  for (let i = 0; i < N; i++) {
    const phi = -Math.PI + (i / N) * Math.PI * 2; // 0 = chóp lá (+y), ±π = gốc
    const lobe = Math.pow(Math.max(0, Math.cos(2.5 * phi)), 1.6);
    const base = Math.abs(phi) > 2.6 ? 0.12 : 0.22;
    const r = (base + 0.36 * lobe) * (1 + 0.06 * Math.sin(i * 1.9));
    pts.push([Math.sin(phi) * r, 0.45 + Math.cos(phi) * r]);
  }
  return pts;
}
const leafGreen = (from, to) => (t, side, c) => c.set(from).lerp(new THREE.Color(to), Math.min(1, t * 0.9 + side * 0.3));

const TREE_SPROUTS = {
  // Phong: hai lá mầm dài như dải (đặc trưng mầm phong), đôi lá thật chân vịt năm thùy ửng đỏ, hạt cánh "chong chóng"
  // nâu nằm cạnh gốc
  maple: () =>
    geoCached('sprout-maple', () => {
      const H = 0.15;
      const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.008, H * 0.5, 0), new THREE.Vector3(0, H, 0)], 0.006, '#8a5a3a')];
      parts.push(cotyledon(0.1, 0.012).rotateY(0.2).translate(0, H * 0.55, 0), cotyledon(0.1, 0.012).rotateY(Math.PI + 0.2).translate(0, H * 0.55, 0));
      const red = leafGreen('#6f9a3a', '#d2452a');
      [0, Math.PI].forEach((a) => {
        parts.push(stem([new THREE.Vector3(0, H, 0), new THREE.Vector3(Math.sin(a) * 0.02, H + 0.012, Math.cos(a) * 0.02)], 0.003, '#a0482e'));
        parts.push(shapeLeaf(mapleOutline(), 0.095, red, { lift: 0.28, angle: a + Math.PI / 2, y: H + 0.01, out: 0.02 }));
      });
      // hạt cánh: hạt tròn nâu và cánh mỏng có gân
      const seedPos = new THREE.Vector3(0.06, 0.006, 0.04);
      parts.push(paint(new THREE.SphereGeometry(0.01, 10, 8).scale(1, 0.7, 1.3).translate(seedPos.x, seedPos.y, seedPos.z), '#7a4f2a'));
      parts.push(
        shapeLeaf(outlineFrom((t) => 0.22 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)) * (0.6 + 0.4 * t)), 0.07, (t, side, c) => c.set('#c9a46a').lerp(new THREE.Color('#9c7444'), side * 2), {
          lift: -0.15,
          angle: 0.9,
          y: 0.006,
        }).translate(seedPos.x, 0, seedPos.z),
      );
      return merge(parts);
    }),
  // Anh đào: thân nâu đỏ, hai lá mầm tròn dày, ba lá thật bầu dục mũi nhọn mép răng cưa màu xanh bóng hơi đồng ở chóp
  // ngọn, hạt anh đào màu kem nằm cạnh gốc
  sakura: () =>
    geoCached('sprout-sakura', () => {
      const H = 0.16;
      const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.01, H * 0.5, 0.004), new THREE.Vector3(0, H, 0)], 0.006, '#8c3f32')];
      parts.push(cotyledon(0.05, 0.03).rotateY(Math.PI / 2).translate(0, H * 0.45, 0), cotyledon(0.05, 0.03).rotateY(-Math.PI / 2).translate(0, H * 0.45, 0));
      const ovate = outlineFrom((t) => 0.3 * Math.pow(Math.sin(Math.PI * t), 0.8) * (1.15 - 0.45 * t), 26, 1);
      const glossy = (t, side, c) => c.set('#3f7f3a').lerp(new THREE.Color('#9a6a3a'), Math.max(0, t - 0.75) * 1.6).lerp(new THREE.Color('#5f9f4a'), side);
      [0.3, 2.4, 4.4].forEach((a, i) => parts.push(shapeLeaf(ovate, i === 0 ? 0.085 : 0.07, glossy, { lift: 0.5 + i * 0.1, angle: a, y: H - i * 0.02, out: 0.005 })));
      parts.push(paint(new THREE.SphereGeometry(0.012, 10, 8).scale(1, 0.85, 1).translate(-0.05, 0.008, 0.045), '#e9dcc0'));
      return merge(parts);
    }),
  // Cây sương: cây linh sam con phủ sương: thân gỗ nâu ngắn, ba tầng lá kim mềm cong lên (dưới xòe rộng, trên nhỏ dần
  // thành dáng tháp), lá xanh lục sẫm ở gốc nhạt dần, đầu lá trắng sương; ngọn là búp non nhọn
  frost: () =>
    geoCached('sprout-frost', () => {
      const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.004, 0.035, 0), new THREE.Vector3(0, 0.07, 0)], 0.0055, '#6b4f3a')];
      const frosted = (len) => (x, y, z, c) => {
        const t = Math.min(1, Math.hypot(x, z) / len);
        c.set('#2f6a52').lerp(new THREE.Color('#6fae9c'), smooth(0.2, 0.7, t)).lerp(new THREE.Color('#f2fcff'), smooth(0.7, 1, t));
      };
      const needle = (y, len, tilt, a) => {
        const d = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt));
        const p0 = new THREE.Vector3(0, y, 0);
        const p1 = p0.clone().addScaledVector(d, len * 0.55);
        const p2 = p0.clone().addScaledVector(d, len).add(new THREE.Vector3(0, len * 0.22, 0)); // chóp lá cong lên
        const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), 5, 0.0034, 5, false);
        g.translate(0, -y, 0);
        paint(g, frosted(len));
        return g.translate(0, y, 0);
      };
      [
        [0.07, 0.075, 1.25, 14],
        [0.095, 0.058, 1.0, 11],
        [0.118, 0.04, 0.7, 8],
      ].forEach(([y, len, tilt, n], k) => {
        for (let i = 0; i < n; i++) parts.push(needle(y, len * (0.9 + 0.2 * ((i * 7) % 3) / 2), tilt, (i / n) * Math.PI * 2 + k * 0.35));
      });
      parts.push(paint(new THREE.ConeGeometry(0.009, 0.035, 8).translate(0, 0.135, 0), (x, y, z, c) => c.set('#5f9e86').lerp(new THREE.Color('#eafaff'), smooth(0.13, 0.152, y))));
      return merge(parts);
    }),
  // Tử đinh hương: thân xanh mảnh, lá hình tim mọc đối từng cặp, cặp trên xoay vuông góc cặp dưới, búp ngọn xanh tím
  lilac: () =>
    geoCached('sprout-lilac', () => {
      const H = 0.16;
      const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.006, H * 0.5, 0), new THREE.Vector3(0, H, 0)], 0.005, '#5f8a3e')];
      const heart = [
        [0, 0],
        [0.18, -0.08],
        [0.4, 0.05],
        [0.42, 0.28],
        [0.32, 0.55],
        [0.16, 0.8],
        [0, 1],
        [-0.16, 0.8],
        [-0.32, 0.55],
        [-0.42, 0.28],
        [-0.4, 0.05],
        [-0.18, -0.08],
      ];
      const green = leafGreen('#2f6e35', '#5fa04f');
      [
        [H * 0.55, 0, 0.085, 0.3],
        [H, Math.PI / 2, 0.07, 0.5],
      ].forEach(([y, a, L, lift]) => [a, a + Math.PI].forEach((ang) => parts.push(shapeLeaf(heart, L, green, { lift, angle: ang, y, out: 0.004 }))));
      parts.push(paint(new THREE.SphereGeometry(0.01, 8, 6).scale(1, 1.5, 1).translate(0, H + 0.01, 0), '#7a6a9a'));
      return merge(parts);
    }),
};

// Hướng dương theo giai đoạn (bloom = sunflowerGeometry): young = thân nửa chiều cao, bốn lá tim, ngọn túm lá non;
// mature = cao gần đủ, bảy lá, nụ hoa to khép: đài xanh nhiều lớp ôm lấy, chóp hé cánh vàng
function sunflowerStageGeometry(stage) {
  if (stage === 'sprout') return seedlingGeometry('sunflower');
  return geoCached(`sunflower-${stage}`, () => {
    const young = stage === 'young';
    const H = young ? 0.42 : 0.74;
    const leaves = young ? 4 : 7;
    const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.015, H * 0.5, -0.008), new THREE.Vector3(0, H, 0.02)], young ? 0.012 : 0.016)];
    for (let i = 0; i < leaves; i++) {
      const t = i / Math.max(1, leaves - 1);
      const L = (young ? 0.17 : 0.2) - t * (young ? 0.07 : 0.09);
      parts.push(sunflowerLeaf(L, 0.5 - t * 0.3, i + 3).rotateY(i * 2.4 + 0.5).translate(0.015 * t, 0.07 + t * (H - 0.12), 0));
    }
    if (young) {
      // ngọn: túm lá non dựng đứng
      for (let i = 0; i < 4; i++) parts.push(sunflowerLeaf(0.06, -0.2, 40 + i).rotateX(-0.9).rotateY((i / 4) * Math.PI * 2).translate(0, H - 0.01, 0.02));
    } else {
      const bud = [];
      bud.push(paint(new THREE.SphereGeometry(0.055, 20, 14).scale(1, 0.8, 1), (x, y, z, c) => c.set('#4f8a32').lerp(new THREE.Color('#e8b400'), smooth(0.03, 0.045, y) * (Math.sin(Math.atan2(z, x) * 12) > 0 ? 1 : 0.3))));
      for (let L = 0; L < 3; L++) {
        for (let i = 0; i < 10; i++) bud.push(flatPetal(0.03 + L * 0.008, 0.045 - L * 0.006, 0.018, 0.05 - L * 0.012, '#3f7a2a', '#6aa84a').rotateY((i / 10) * Math.PI * 2 + L * 0.3).translate(0, -0.03 + L * 0.012, 0));
      }
      const head = merge(bud);
      head.rotateX(0.45);
      head.translate(0, H + 0.04, 0.03);
      parts.push(head);
    }
    return merge(parts);
  });
}

// Tulip theo giai đoạn (bloom = tulipGeometry): sprout = củ nhú khỏi đất với hai mầm lá nhọn; young = khóm lá dài chưa
// có cành hoa; mature = cành hoa vươn cao mang nụ khép thuôn, gốc nụ còn xanh, chóp đã ửng màu hoa
function tulipStageGeometry(color, seed, stage) {
  return geoCached(`tulip-${stage}-${color}-${seed}`, () => {
    const r = seeded(seed * 31 + 7);
    const parts = [];
    if (stage === 'sprout') {
      // củ nằm dưới đất, chỉ thấy mũi mầm: lá non cuộn chặt thành mũi nhọn xanh xám, chóp ửng đỏ tía, một lá ngoài vừa hé
      const a0 = rand(r, 0, Math.PI * 2);
      parts.push(
        paint(new THREE.ConeGeometry(0.014, 0.075, 10, 3).translate(0, 0.0375, 0).scale(1, 1, 0.65).rotateY(a0).rotateZ(rand(r, -0.08, 0.08)), (x, y, z, c) =>
          c.set('#5f8f5a').lerp(new THREE.Color('#9a5a6a'), smooth(0.05, 0.075, y)),
        ),
        tulipLeaf(0.075, 0.024, 0.25, a0 + Math.PI, seed),
      );
      return merge(parts);
    }
    const a = rand(r, 0, Math.PI * 2);
    if (stage === 'young') {
      // cây non: vòng 3 lá to bản xòe ra ba phía ôm sát gốc, giữa là lá non cuộn tròn dựng đứng (chưa có cành hoa)
      parts.push(
        tulipLeaf(0.25, 0.05, 0.62, a, seed),
        tulipLeaf(0.23, 0.047, 0.55, a + 2.2, seed + 1),
        tulipLeaf(0.2, 0.042, 0.42, a + 4.2, seed + 2),
        paint(new THREE.ConeGeometry(0.016, 0.13, 10, 3).translate(0, 0.055, 0).scale(1, 1, 0.6).rotateY(a + 1), (x, y, z, c) => c.copy(TULIP_MID).lerp(TULIP_BLOOM, smooth(0, 0.11, y) * 0.5)),
      );
      return merge(parts);
    }
    parts.push(tulipLeaf(0.23, 0.055, 0.8, a, seed), tulipLeaf(0.2, 0.05, 0.85, a + 2.6, seed + 1));
    const h = rand(r, 0.32, 0.4);
    const lean = rand(r, -0.03, 0.03);
    const col = new THREE.Color(color);
    parts.push(stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.5, h * 0.5, 0.01), new THREE.Vector3(lean, h, 0)], 0.01));
    parts.push(
      paint(new THREE.SphereGeometry(0.03, 14, 12).scale(1, 1.9, 1).translate(lean, h + 0.045, 0), (x, y, z, c) => c.set('#5f9a3c').lerp(col, smooth(h + 0.03, h + 0.09, y))),
    );
    return merge(parts);
  });
}

function plantMesh(geo, sway, withered) {
  const mesh = new THREE.Mesh(geo, plantMaterial(sway, withered));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export const createTulip = (color, { seed = 1, withered = false, stage = 'bloom' } = {}) =>
  plantMesh(stage === 'bloom' ? tulipGeometry(color, seed) : tulipStageGeometry(color, seed, stage), 0.35, withered);
export const createSunflower = ({ withered = false, stage = 'bloom' } = {}) =>
  plantMesh(stage === 'bloom' ? sunflowerGeometry() : sunflowerStageGeometry(stage), 0.08, withered);
export const createHydrangea = (palette, { seed = 1, withered = false } = {}) => plantMesh(hydrangeaGeometry(palette, seed), 0.15, withered);
export const createCactus = ({ withered = false, stage = 'bloom' } = {}) => plantMesh(cactusGeometry(stage), 0.01, withered);

// Oải hương: bụi tròn lá kim mảnh xanh xám bạc mọc tỏa từ gốc; ra hoa thì vươn nhiều cành thẳng mảnh, đầu cành là bông
// hình bông lúa gồm nhiều vòng hoa nhỏ (tím đậm ở dưới, tím lilac nhạt dần lên chóp). Theo giai đoạn:
// sprout = cây mầm vài cặp lá kim; young = bụi lá nhỏ; mature = bụi lá đủ cỡ, cành đã vươn mang nụ xanh ửng tím; bloom = nở tím.
const LAV_LEAF_DARK = new THREE.Color('#5d7a62');
const LAV_LEAF_LIGHT = new THREE.Color('#a9bfa6');
function lavenderLeaf(L, W, tilt, angle) {
  return gridGeometry(
    2,
    6,
    (u, v, o) => {
      const w = W * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1));
      o[0] = (u * 2 - 1) * w;
      o[1] = L * v * Math.cos(tilt) - L * 0.15 * v * v * Math.sin(tilt);
      o[2] = L * v * Math.sin(tilt);
    },
    (u, v, c) => c.copy(LAV_LEAF_DARK).lerp(LAV_LEAF_LIGHT, 0.3 + 0.6 * v),
  ).rotateY(angle);
}
function lavenderGeometry(stage) {
  return geoCached(`lavender-${stage}`, () => {
    const r = seeded(41);
    const parts = [];
    if (stage === 'sprout') {
      parts.push(stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.004, 0.04, 0), new THREE.Vector3(0, 0.08, 0)], 0.004, '#7d9a6e'));
      for (let k = 0; k < 4; k++) {
        const y = 0.025 + k * 0.018;
        for (const s of [0, Math.PI]) parts.push(lavenderLeaf(0.05 - k * 0.008, 0.006, 0.9 - k * 0.15, s + k * (Math.PI / 2)).translate(0, y, 0));
      }
      return merge(parts);
    }
    const young = stage === 'young';
    // bụi lá: nhiều chồi mảnh tỏa từ gốc, mỗi chồi mang các cặp lá kim
    const shoots = young ? 20 : 30;
    const R = young ? 0.12 : 0.2;
    for (let i = 0; i < shoots; i++) {
      const a = i * 2.39996 + rand(r, -0.2, 0.2);
      const tilt = rand(r, 0.35, 1.0);
      const len = (young ? 0.16 : 0.22) * rand(r, 0.8, 1.2);
      const dir = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt));
      const tip = dir.clone().multiplyScalar(len);
      for (let k = 0; k < 4; k++) {
        const p = dir.clone().multiplyScalar(len * (0.25 + k * 0.22));
        parts.push(lavenderLeaf(0.075 * (1 - k * 0.12), 0.008, tilt + 0.3, a + (k % 2 ? 0.8 : -0.8)).translate(p.x, p.y, p.z));
      }
      parts.push(lavenderLeaf(0.06, 0.008, tilt * 0.6, a).translate(tip.x, tip.y, tip.z));
    }
    if (young) return merge(parts);

    // cành hoa: thẳng mảnh, hơi xòe; bông hình bông lúa ở 40% trên cùng
    const bloom = stage === 'bloom';
    const deep = new THREE.Color(bloom ? '#5b3d9e' : '#6f8a5a');
    const light = new THREE.Color(bloom ? '#b7a0e8' : '#9a86b8');
    const floret = new THREE.SphereGeometry(1, 6, 4);
    const N = 22;
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996;
      const spread = rand(r, 0.05, 0.38);
      const H = rand(r, 0.42, 0.58);
      const base = new THREE.Vector3(Math.sin(a) * R * 0.4 * rand(r, 0, 1), 0.04, Math.cos(a) * R * 0.4 * rand(r, 0, 1));
      const top = base.clone().add(new THREE.Vector3(Math.sin(a) * Math.sin(spread) * H, Math.cos(spread) * H, Math.cos(a) * Math.sin(spread) * H));
      parts.push(stem([base, base.clone().lerp(top, 0.5), top], 0.0035, '#7d9a6e'));
      const spikeLen = H * 0.32;
      const axis = top.clone().sub(base).normalize();
      const whorls = 9;
      for (let k = 0; k < whorls; k++) {
        const t = k / (whorls - 1);
        const c = axis.clone().multiplyScalar(-spikeLen * (1 - t)).add(top);
        const rad = 0.014 * (1 - t * 0.55) * (bloom ? 1 : 0.75);
        const col = deep.clone().lerp(light, t);
        for (let q = 0; q < 4; q++) {
          const b = (q / 4) * Math.PI * 2 + k * 0.7;
          const g = floret.clone().scale(rad * 0.75, rad, rad * 0.75).translate(c.x + Math.cos(b) * rad, c.y, c.z + Math.sin(b) * rad);
          parts.push(paint(g, col));
        }
      }
    }
    floret.dispose();
    return merge(parts);
  });
}
export const createLavender = ({ withered = false, stage = 'bloom' } = {}) => plantMesh(lavenderGeometry(stage), 0.25, withered);

// Bông hồng: các vòng cánh khum xếp xoắn ốc, vòng trong khép chặt thành nụ giữa, vòng ngoài nở xòe;
// gốc cánh sẫm, mép cánh sáng hơn; đài xanh bên dưới. Hoa mọc theo +y, gốc ở (0, 0, 0).
function roseGeometry(color, open = 1) {
  return geoCached(`rose-${color}-${open}`, () => {
    const col = new THREE.Color(color);
    const deep = col.clone().multiplyScalar(0.45);
    const edge = col.clone().lerp(new THREE.Color('#ffffff'), 0.2);
    const parts = [];
    const LAYERS = 6;
    for (let L = 0; L < LAYERS; L++) {
      const k = L / (LAYERS - 1); // 0 = trong cùng, 1 = ngoài cùng
      const n = 3 + L; // vòng ngoài nhiều cánh hơn
      const R = 0.014 + 0.046 * k;
      const H = 0.07 - 0.012 * k;
      const flare = (0.004 + 0.028 * k * k) * open; // mép cánh cuộn ra ngoài một chút
      for (let i = 0; i < n; i++) {
        const petal = gridGeometry(
          5,
          6,
          (u, v, o) => {
            const w = Math.pow(Math.sin(Math.PI * (0.15 + 0.85 * v)), 0.5);
            const phi = (u * 2 - 1) * (Math.PI / n) * 1.4 * w;
            const rr = R * (0.6 + 0.4 * Math.sin(v * Math.PI * 0.6)) + flare * v * v * v;
            o[0] = rr * Math.sin(phi);
            o[1] = v * H * (1 - 0.25 * k * open);
            o[2] = rr * Math.cos(phi);
          },
          (u, v, c) => c.copy(deep).lerp(col, smooth(0, 0.5, v)).lerp(edge, smooth(0.75, 1, v) * 0.6),
        );
        petal.rotateY((i / n) * Math.PI * 2 + L * 0.9);
        parts.push(petal);
      }
    }
    for (let i = 0; i < 5; i++) parts.push(flatPetal(0.005, 0.05, 0.014, -0.012, '#2f6e2f', '#4f9a45').rotateY((i / 5) * Math.PI * 2 + 0.3).translate(0, 0.004, 0));
    return merge(parts);
  });
}

// Nụ hồng khép: bầu thuôn xanh, chóp ửng màu hoa, năm lá đài xanh ôm sát từ dưới lên
function roseBudGeometry(color) {
  return geoCached(`rose-bud-${color}`, () => {
    const col = new THREE.Color(color);
    const parts = [paint(new THREE.SphereGeometry(0.022, 14, 12).scale(1, 1.8, 1).translate(0, 0.035, 0), (x, y, z, c) => c.set('#5f9a3c').lerp(col, smooth(0.035, 0.065, y)))];
    for (let i = 0; i < 5; i++) parts.push(flatPetal(0.006, 0.045, 0.012, 0.05, '#2f6e2f', '#4f9a45').rotateY((i / 5) * Math.PI * 2).translate(0, 0.004, 0));
    return merge(parts);
  });
}

// Bụi hồng: lõi lá xanh sẫm tròn (như bụi cây viền) điểm nhiều bông hồng nở và vài nụ trên mặt bụi.
const ROSE_LEAVES = { palette: ['#2f6e2f', '#3c7f38', '#2a5f2c', '#4a8c3f'], core: '#1f4a22', leafSize: [0.07, 0.1], density: 520 };
// Theo giai đoạn: sprout = cây mầm thân đỏ nâu có gai; young = bụi lá nhỏ chưa có hoa; mature = bụi đủ cỡ chỉ có nụ
// khép (đài xanh ôm, chóp ửng màu hoa); bloom = nhiều bông nở xen nụ.
export function createRoseBush({ color = '#a80c22', seed = 1, withered = false, stage = 'bloom' } = {}) {
  if (stage === 'sprout') return plantMesh(seedlingGeometry('rose'), 0.2, withered);
  const r = seeded(seed * 17 + 5);
  if (stage === 'young') return createShrubs([{ x: 0, y: 0.2, z: 0, rx: 0.26, ry: 0.22, rz: 0.26 }], { ...ROSE_LEAVES, density: 260, seed: seed + 50, withered });
  const g = createShrubs([{ x: 0, y: 0.32, z: 0, rx: 0.42, ry: 0.36, rz: 0.42 }], { ...ROSE_LEAVES, seed, withered });
  const mat = plantMaterial(0.12, withered);
  if (stage === 'mature') {
    for (let i = 0; i < 7; i++) {
      const y = 1 - (i / 6) * 0.8;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.399963 + rand(r, -0.3, 0.3);
      const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).normalize();
      const m = new THREE.Mesh(roseBudGeometry(color), mat);
      m.position.set(dir.x * 0.42, 0.32 + dir.y * 0.36, dir.z * 0.42);
      m.quaternion.setFromUnitVectors(Y, dir.clone().lerp(Y, 0.55).normalize());
      m.scale.setScalar(rand(r, 1.1, 1.35));
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }
  const N = 11;
  for (let i = 0; i < N; i++) {
    // rải đều trên nửa trên mặt bụi (xoắn ốc Fibonacci), hoa nhô khỏi lá một chút
    const y = 1 - (i / (N - 1)) * 0.85;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.399963 + rand(r, -0.3, 0.3);
    const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).normalize();
    const bud = i % 4 === 3;
    const m = new THREE.Mesh(roseGeometry(color, bud ? 0.2 : 1), mat);
    m.position.set(dir.x * 0.42, 0.32 + dir.y * 0.36, dir.z * 0.42);
    m.quaternion.setFromUnitVectors(Y, dir.clone().lerp(Y, 0.45).normalize());
    m.scale.setScalar(bud ? rand(r, 0.8, 1) : rand(r, 1.1, 1.35));
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

// Hoa sen trồng trong vũng nước nhỏ trên luống: mặt nước tròn có viền bùn, lá sen nổi (tròn khía một rãnh), một lá sen
// vươn cao hình phễu, một bông sen nở ba tầng cánh nhọn (gốc trắng, chóp hồng đậm) với gương sen vàng xanh và nhị vàng,
// thêm một nụ sen khép trên cuống cao. Gốc ở mặt luống (0,0,0).
const LOTUS_PINK = new THREE.Color('#e9548a');
const LOTUS_BASE = new THREE.Color('#fff2f5');
// cánh sen: thuôn nhọn, lòng thuyền khum vào trong, đầu cánh hơi cong ra ngoài
function lotusPetal(len, wid, open) {
  return gridGeometry(
    6,
    10,
    (u, v, o) => {
      const side = u * 2 - 1;
      const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)), 0.7) * (1 - 0.35 * v);
      o[0] = side * w;
      o[1] = v * len * Math.cos(open); // trục cánh nghiêng theo open
      o[2] = v * len * Math.sin(open) - (1 - side * side) * w * 0.55 + v * v * len * 0.08;
    },
    (u, v, c) => c.copy(LOTUS_BASE).lerp(LOTUS_PINK, smooth(0.25, 1, v) * (0.75 + 0.25 * Math.abs(u * 2 - 1))),
  );
}
function lotusFlowerGeometry(scale = 1, bud = false) {
  const parts = [];
  const layers = bud
    ? [[6, 0.14, 0.055, 0.12]]
    : [
        [8, 0.16, 0.06, 1.05],
        [8, 0.15, 0.055, 0.72],
        [6, 0.13, 0.05, 0.42],
      ];
  layers.forEach(([n, len, wid, open], L) => {
    for (let i = 0; i < n; i++) parts.push(lotusPetal(len, wid, open).rotateY((i / n) * Math.PI * 2 + L * 0.4));
  });
  if (!bud) {
    // gương sen: đĩa côn xanh vàng có lỗ hạt, quanh là vòng nhị vàng
    parts.push(
      paint(new THREE.CylinderGeometry(0.045, 0.03, 0.04, 20, 1).translate(0, 0.03, 0), (x, y, z, c) => {
        c.set('#c9d65a');
        if (y > 0.045 && Math.sin(x * 140) * Math.sin(z * 140) > 0.6) c.set('#7a8a2a');
      }),
    );
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      parts.push(paint(new THREE.CylinderGeometry(0.003, 0.004, 0.045, 4).translate(0, 0.022, 0).rotateZ(0.5).rotateY(a).translate(Math.cos(a) * 0.05, 0.005, -Math.sin(a) * 0.05), '#ffd23a'));
    }
  }
  const g = merge(parts);
  g.scale(scale, scale, scale);
  return g;
}
// lá sen: đĩa tròn có một rãnh khía, gân tỏa từ tâm, mép hơi vểnh (cup > 0 thì thành phễu)
function lotusLeaf(R, cup) {
  return gridGeometry(
    24,
    6,
    (u, v, o) => {
      const a = 0.18 + u * (Math.PI * 2 - 0.36); // chừa rãnh khía
      const r = R * v;
      o[0] = Math.cos(a) * r;
      o[1] = cup * v * v * R + 0.012 * Math.sin(a * 6) * v;
      o[2] = Math.sin(a) * r;
    },
    (u, v, c) => {
      const vein = Math.pow(Math.abs(Math.sin(u * Math.PI * 11)), 18) * 0.5;
      c.copy(GREEN_DARK).lerp(GREEN, 0.35 + 0.4 * v).lerp(GREEN_LIGHT, vein + (v < 0.08 ? 0.5 : 0));
    },
  );
}
// Sen theo giai đoạn: sprout = một lá non cuộn tròn nhú khỏi mặt nước cạnh một lá nổi nhỏ; young = ba lá nổi chưa có lá
// đứng, chưa có hoa; mature = lá nổi + lá vươn cao hình phễu + nụ sen khép trên cuống cao; bloom = lotusGeometry
function lotusStageGeometry(stage) {
  return geoCached(`lotus-${stage}`, () => {
    const parts = [];
    if (stage === 'sprout') {
      parts.push(lotusLeaf(0.07, 0.05).rotateY(1.2).translate(0.07, 0.012, 0.05));
      parts.push(stem([new THREE.Vector3(-0.03, 0, -0.02), new THREE.Vector3(-0.035, 0.05, -0.02), new THREE.Vector3(-0.03, 0.09, -0.02)], 0.005, '#6a9a3e'));
      // lá non cuộn: phễu hẹp dựng đứng, mép cuộn vào
      parts.push(
        gridGeometry(
          10,
          6,
          (u, v, o) => {
            const a = u * Math.PI * 1.7;
            const rr = 0.012 + 0.02 * v;
            o[0] = Math.cos(a) * rr;
            o[1] = v * 0.07;
            o[2] = Math.sin(a) * rr;
          },
          (u, v, c) => c.copy(GREEN).lerp(GREEN_LIGHT, 0.3 + 0.5 * v),
        ).translate(-0.03, 0.085, -0.02),
      );
      return merge(parts);
    }
    const pads = stage === 'young' ? [[-0.12, 0.1, 0.13, 0.5], [0.14, -0.08, 0.11, 2.4], [0.06, 0.17, 0.08, 4.1]] : [[-0.16, 0.12, 0.17, 0.5], [0.18, -0.1, 0.13, 2.4], [0.12, 0.2, 0.1, 4.1]];
    pads.forEach(([x, z, R, a]) => parts.push(lotusLeaf(R, 0.06).rotateY(a).translate(x, 0.012, z)));
    if (stage === 'mature') {
      parts.push(stem([new THREE.Vector3(-0.12, 0, -0.1), new THREE.Vector3(-0.14, 0.2, -0.12), new THREE.Vector3(-0.18, 0.38, -0.15)], 0.007, '#5f8f3a'));
      parts.push(lotusLeaf(0.12, 0.35).rotateX(-0.25).translate(-0.18, 0.38, -0.15));
      parts.push(stem([new THREE.Vector3(0.04, 0, -0.02), new THREE.Vector3(0.06, 0.2, -0.03), new THREE.Vector3(0.05, 0.4, -0.04)], 0.007, '#6a9a3e'));
      parts.push(lotusFlowerGeometry(0.8, true).translate(0.05, 0.4, -0.04));
    }
    return merge(parts);
  });
}
function lotusGeometry() {
  return geoCached('lotus', () => {
    const parts = [];
    // lá nổi trên mặt nước
    [
      [-0.16, 0.12, 0.17, 0.5],
      [0.18, -0.1, 0.13, 2.4],
      [0.12, 0.2, 0.1, 4.1],
    ].forEach(([x, z, R, a]) => parts.push(lotusLeaf(R, 0.06).rotateY(a).translate(x, 0.012, z)));
    // lá sen vươn cao hình phễu
    parts.push(stem([new THREE.Vector3(-0.12, 0, -0.1), new THREE.Vector3(-0.14, 0.2, -0.12), new THREE.Vector3(-0.18, 0.38, -0.15)], 0.007, '#5f8f3a'));
    parts.push(lotusLeaf(0.12, 0.35).rotateX(-0.25).translate(-0.18, 0.38, -0.15));
    // bông sen nở
    parts.push(stem([new THREE.Vector3(0.02, 0, 0.0), new THREE.Vector3(0.04, 0.15, 0.02), new THREE.Vector3(0.02, 0.3, 0.03)], 0.008, '#6a9a3e'));
    parts.push(lotusFlowerGeometry(0.9).rotateX(0.12).translate(0.02, 0.3, 0.03));
    // nụ sen trên cuống cao
    parts.push(stem([new THREE.Vector3(0.14, 0, -0.06), new THREE.Vector3(0.17, 0.22, -0.08), new THREE.Vector3(0.15, 0.44, -0.1)], 0.006, '#6a9a3e'));
    parts.push(lotusFlowerGeometry(0.75, true).translate(0.15, 0.44, -0.1));
    return merge(parts);
  });
}
const POND_GEO = new THREE.CylinderGeometry(0.34, 0.35, 0.04, 40).translate(0, -0.02, 0); // khối nước nông phủ kín rãnh luống
const POND_RIM = new THREE.TorusGeometry(0.345, 0.028, 8, 40).rotateX(Math.PI / 2);
export function createLotus({ withered = false, stage = 'bloom' } = {}) {
  const g = new THREE.Group();
  const water = cached(`lotus-water-${withered}`, () => new THREE.MeshPhysicalMaterial({ color: withered ? '#7d8a74' : '#5fb7c9', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, metalness: 0.1 }));
  const pond = new THREE.Mesh(POND_GEO, water);
  pond.position.y = 0.035;
  pond.receiveShadow = true;
  g.add(pond);
  const rim = new THREE.Mesh(POND_RIM, cached('lotus-rim', () => new THREE.MeshStandardMaterial({ color: '#5a3a24', roughness: 1 })));
  rim.position.y = 0.035;
  g.add(rim);
  const plant = plantMesh(stage === 'bloom' ? lotusGeometry() : lotusStageGeometry(stage), 0.12, withered);
  plant.position.y = 0.027; // mọc từ mặt nước
  g.add(plant);
  return g;
}

// Khóm tulip (hạt tulip ở khu vườn): vài bông nhiều màu
const TULIP_CLUMP = [
  [0, 0, '#f0528a'],
  [0.12, 0.06, '#ff8c42'],
  [-0.1, 0.08, '#ffd23a'],
  [0.04, -0.12, '#f7d9e6'],
  [-0.12, -0.08, '#e0435f'],
];
// colors: thay màu từng bông (vd tulip ánh trăng: tím nhạt, xanh băng, trắng ngà)
export function createTulipClump({ withered = false, stage = 'bloom', colors = null } = {}) {
  const g = new THREE.Group();
  TULIP_CLUMP.forEach(([x, z, c], i) => {
    const t = createTulip(colors ? colors[i % colors.length] : c, { seed: i + 1, withered, stage });
    t.position.set(x, 0, z);
    t.scale.setScalar(1.25);
    g.add(t);
  });
  return g;
}

/* ---------------- Cỏ và hoa dại ---------------- */

// Một túm cỏ: chín lá mảnh nhọn cao thấp khác nhau, cong ra các phía; màu xám đậm ở gốc nhạt ở ngọn
// (màu cỏ thật lấy từ vật liệu)
export function grassTuftGeometry() {
  return geoCached('tuft', () => {
    const r = seeded(4);
    const blades = [];
    const N = 9;
    for (let i = 0; i < N; i++) {
      const h = rand(r, 0.12, 0.3);
      const lean = rand(r, 0.03, 0.1);
      const blade = gridGeometry(
        1,
        5,
        (u, v, o) => {
          const w = 0.016 * (1 - v * 0.92);
          o[0] = (u * 2 - 1) * w;
          o[1] = v * h;
          o[2] = v * v * lean;
        },
        (u, v, c) => c.setScalar(0.42 + 0.58 * v),
      );
      blade.rotateY((i / N) * Math.PI * 2 + rand(r, -0.5, 0.5));
      blade.translate(rand(r, -0.05, 0.05), 0, rand(r, -0.05, 0.05));
      blades.push(blade);
    }
    return merge(blades);
  });
}
// Thảm cỏ phủ mặt đất: nền xanh loang đậm nhạt và hàng nghìn sợi cỏ ngắn nhiều sắc (vẽ canvas, lặp lại).
// Đặt dưới các túm cỏ 3D để khoảng giữa các túm vẫn là cỏ chứ không lộ nền trơn.
export function grassGroundTexture(repeatX = 6, repeatY = 5) {
  const key = `ground-${repeatX}-${repeatY}`;
  if (TEX[key]) return TEX[key];
  const base = canvasTex(key + '-src', 256, (g, s) => {
    const r = seeded(77);
    g.fillStyle = '#6fb85a';
    g.fillRect(0, 0, s, s);
    // Mảng loang sáng tối lớn
    for (let i = 0; i < 40; i++) {
      const x = r() * s;
      const y = r() * s;
      const rad = 20 + r() * 50;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() > 0.5 ? '134,200,105' : '86,160,72';
      gr.addColorStop(0, `rgba(${c},0.45)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr;
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) g.fillRect(x - rad + dx, y - rad + dy, rad * 2, rad * 2);
    }
    // Sợi cỏ ngắn nhiều sắc
    const greens = ['#4f9a3e', '#5fae48', '#7cc65e', '#93d46f', '#3f8a35', '#a6dc80'];
    g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const x = r() * s;
      const y = r() * s;
      const len = 3 + r() * 7;
      const a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      g.strokeStyle = greens[Math.floor(r() * greens.length)];
      g.lineWidth = 0.8 + r() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
  });
  const t = base.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  TEX[key] = t;
  return t;
}

export function grassMaterial(color) {
  return cached(`grass-${color}`, () => addSway(new THREE.MeshStandardMaterial({ color, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), 'tip', 1.2));
}

// Hoa cúc dại nhỏ: tám cánh trắng, nhụy vàng trên cuống ngắn (màu bản sao pha lên)
export function daisyGeometry() {
  return geoCached('daisy', () => {
    const parts = [stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.005, 0.08, 0), new THREE.Vector3(0, 0.15, 0)], 0.004, '#5a9a45')];
    for (let i = 0; i < 8; i++) parts.push(flatPetal(0.008, 0.028, 0.008, 0.008, '#ffffff', '#ffffff').rotateY((i / 8) * Math.PI * 2).translate(0, 0.15, 0));
    parts.push(paint(new THREE.SphereGeometry(0.01, 8, 6).scale(1, 0.6, 1).translate(0, 0.152, 0), '#ffcc33'));
    return merge(parts);
  });
}
export function daisyMaterial() {
  return cached('daisy', () => addSway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), 'tip', 1.5));
}

/* ---------------- Bụi cây phủ lá ---------------- */

// Lõi bụi: khối cầu gồ ghề (nhiễu theo vị trí), sẫm dần về phía đáy; màu thật nhân với màu bản sao
const CORE_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 2); // 320 tam giác: lõi gần như bị lá che hết, không cần mịn
  const p = g.attributes.position;
  const C = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      Math.sin(v.x * 3.1 + 0.4) * Math.sin(v.y * 3.7 + 1.1) * Math.sin(v.z * 2.9 + 2.3) + 0.5 * Math.sin(v.x * 7.3 + v.z * 6.1) * Math.sin(v.y * 6.7);
    v.multiplyScalar(1 + 0.09 * n);
    p.setXYZ(i, v.x, v.y, v.z);
    const k = 0.45 + 0.55 * smooth(-1, 0.9, v.y);
    C.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.computeVertexNormals();
  return g;
})();
// Cành con lộ ra ở gốc bụi: trụ mảnh, gốc ở y = 0, dài 1
const TWIG_GEO = paint(new THREE.CylinderGeometry(0.55, 1, 1, 6, 1).translate(0, 0.5, 0), '#6b4a30');

const _t = new THREE.Vector3();
const _light = new THREE.Color();
// Ma trận cho một đoạn trụ từ `from` theo hướng `dir`, dài `len`, bán kính `rad`
function rodMatrix(from, dir, len, rad, out = new THREE.Matrix4()) {
  _y.copy(dir).normalize();
  _x.crossVectors(_y, Math.abs(_y.y) < 0.95 ? Y : _t.set(1, 0, 0)).normalize();
  _z.crossVectors(_x, _y);
  out.makeBasis(_x.multiplyScalar(rad), _y.multiplyScalar(len), _z.multiplyScalar(rad));
  return out.setPosition(from);
}

// Một dãy bụi cây (hàng rào, viền đảo, bụi hồng). Mỗi bụi gồm vài cụm lá chồng lên nhau cho dáng gồ ghề tự nhiên:
// lõi sẫm gồ ghề, lớp cành lá bên trong tối màu tạo chiều sâu, lớp lá ngoài dày sáng dần về phía ngọn (nắng chiếu),
// vài cành con lộ ra ở gốc, có thể điểm hoa nhỏ. Cả dãy gộp thành 4-5 lần vẽ (InstancedMesh).
// bushes: [{ x, y, z, rx, ry, rz }] (tâm và bán kính); palette: màu lá; core: màu lõi; leafSize: cỡ mảnh lá;
// density: độ dày lá; flowers: màu hoa nhỏ (rỗng = không hoa); withered: ngả màu héo
export function createShrubs(
  bushes,
  { palette, core, leafSize = [0.09, 0.13], density = 260, seed = 1, tex = 'sprig', withered = false, flowers = [] },
) {
  const r = seeded(seed);
  const cores = new Cards();
  const inner = new Cards();
  const outer = new Cards();
  const twigs = new Cards();
  const blooms = new Cards();
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const d = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const coreCol = new THREE.Color(core);
  const sz = (k = 1) => rand(r, leafSize[0], leafSize[1]) * 1.2 * k;

  for (const b of bushes) {
    // Cụm chính ở giữa và 3-5 cụm phụ nhô ra quanh nửa trên
    const clumps = [{ x: b.x, y: b.y - b.ry * 0.08, z: b.z, rx: b.rx * 0.82, ry: b.ry * 0.85, rz: b.rz * 0.82 }];
    const extra = 3 + Math.floor(r() * 3);
    for (let i = 0; i < extra; i++) {
      const a = (i / extra) * Math.PI * 2 + rand(r, -0.4, 0.4);
      const up = rand(r, -0.05, 0.55);
      const k = rand(r, 0.48, 0.62);
      const off = Math.sqrt(1 - up * up) * 0.45;
      clumps.push({
        x: b.x + Math.cos(a) * b.rx * off,
        y: b.y + up * b.ry * 0.5,
        z: b.z + Math.sin(a) * b.rz * off,
        rx: b.rx * k,
        ry: b.ry * k * rand(r, 0.9, 1.1),
        rz: b.rz * k,
      });
    }
    const hidden = (pt, self) =>
      clumps.some((c, j) => j !== self && ((pt.x - c.x) / c.rx) ** 2 + ((pt.y - c.y) / c.ry) ** 2 + ((pt.z - c.z) / c.rz) ** 2 < 0.8);
    const bottom = b.y - b.ry;

    clumps.forEach((c, ci) => {
      m.compose(_t.set(c.x, c.y, c.z), q.setFromEuler(e.set(0, r() * 6, 0)), sc.set(c.rx * 0.86, c.ry * 0.86, c.rz * 0.86));
      cores.add(m, _c.copy(coreCol).multiplyScalar(rand(r, 0.85, 1.1)));
      const area = c.rx * c.rz + c.ry * (c.rx + c.rz) * 0.5;
      const count = Math.round(Math.min(1600, Math.max(40, density * 5.5 * area)));
      for (let i = 0; i < count; i++) {
        randDir(r, n);
        if (n.y < -0.5) n.y = -n.y * 0.4;
        n.normalize();
        const deep = r() < 0.22; // lớp trong
        const k = deep ? rand(r, 0.72, 0.88) : rand(r, 0.88, 1.0);
        p.set(c.x + n.x * c.rx * k, c.y + n.y * c.ry * k, c.z + n.z * c.rz * k);
        if (p.y < 0.03 || hidden(p, ci)) continue;
        const h = Math.min(1, Math.max(0, (p.y - bottom) / (b.ry * 2))); // 0 ở gốc, 1 ở ngọn bụi
        const base = _c.set(pick(r, palette)).multiplyScalar(rand(r, 0.86, 1.08));
        // cành lá chĩa ra ngoài và hơi lên trên, mặt lá hướng ra ngoài lẫn lên trời
        d.copy(n).multiplyScalar(0.6).addScaledVector(randDir(r, _t), 0.9).addScaledVector(Y, 0.3).normalize();
        const nn = n.clone().addScaledVector(Y, 0.5).addScaledVector(randDir(r, _t), 0.55).normalize();
        if (deep) {
          inner.add(cardMatrix(p, d, nn, sz(0.9), m), base.multiplyScalar(0.5 + 0.2 * h));
        } else {
          base.multiplyScalar(0.55 + 0.55 * h); // gốc bụi khuất nắng, tối hẳn để từng bụi tách khỏi bụi bên cạnh
          base.lerp(_light.copy(base).offsetHSL(0.02, 0.05, 0.18), h * h * 0.6 * Math.max(0, n.y + 0.3)); // ngọn bụi bắt nắng
          outer.add(cardMatrix(p, d, nn, sz(), m), base);
        }
      }
    });

    // Cành con ở gốc: mọc từ gần mặt đất xiên ra ngoài, lộ dưới tán lá
    const nt = 4 + Math.floor(r() * 3);
    for (let i = 0; i < nt; i++) {
      const a = r() * Math.PI * 2;
      const from = new THREE.Vector3(b.x + Math.cos(a) * b.rx * 0.15, 0, b.z + Math.sin(a) * b.rz * 0.15);
      const dir = new THREE.Vector3(Math.cos(a) * rand(r, 0.6, 1.1), 1, Math.sin(a) * rand(r, 0.6, 1.1));
      twigs.add(rodMatrix(from, dir, b.ry * rand(r, 0.7, 1.1), rand(r, 0.012, 0.02), m), _c.setRGB(1, 1, 1).multiplyScalar(rand(r, 0.8, 1.1)));
    }

    // Hoa nhỏ rải trên mặt ngoài nửa trên bụi
    if (flowers.length) {
      const nf = Math.round(density * 0.12 * b.rx * b.rz * 4);
      for (let i = 0; i < nf; i++) {
        randDir(r, n);
        n.y = Math.abs(n.y) * 0.8 + 0.2;
        n.normalize();
        const ci = Math.floor(r() * clumps.length);
        const c = clumps[ci];
        p.set(c.x + n.x * c.rx * 1.06, c.y + n.y * c.ry * 1.06, c.z + n.z * c.rz * 1.06);
        if (hidden(p, ci)) continue;
        blooms.add(cardMatrix(p, randDir(r, d), n, rand(r, 0.07, 0.1), m), _c.set(pick(r, flowers)));
      }
    }
  }

  const g = new THREE.Group();
  const coreMat = cached(`shrub-core-${withered}`, () => {
    const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    if (withered) mt.color.copy(WITHER);
    return mt;
  });
  g.add(cores.mesh(CORE_GEO, coreMat));
  g.add(twigs.mesh(TWIG_GEO, barkMaterial(withered), false));
  if (inner.count) g.add(inner.mesh(CARD, cardMaterial(tex, withered), false));
  g.add(outer.mesh(CARD, cardMaterial(tex, withered)));
  if (blooms.count) g.add(blooms.mesh(CARD_CENTER, cardMaterial('floret', withered), false));
  return g;
}
