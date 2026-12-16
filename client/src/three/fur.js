import * as THREE from 'three';
import { RENDERER } from './renderer.js';
import { Discard, Fn, If, attribute, float, materialColor, mix, modelNormalMatrix, modelWorldMatrix, modelWorldMatrixInverse, normalLocal, positionLocal, sin, texture, uniform, vec3, vec4, vertexColor } from 'three/tsl';

// Phần dùng chung của các thú cưng lông xù (Bunny.js, Puppy.js): texture vẽ bằng canvas và lông xù bằng shell texturing.
// Mỗi lưới lông được vẽ thêm FUR_LAYERS lớp vỏ đẩy dần ra theo pháp tuyến; lớp càng xa càng ít điểm nhiễu được giữ lại
// nên thành sợi lông nhọn dần. Thuộc tính furMask (theo từng đỉnh) quyết định độ dài lông.

export const FUR_LAYERS = 10;

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

export function makeFurNoise() {
  const S = 256;
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const v = Math.pow(Math.random(), 0.7) * 255;
    d.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

export const ease = (k) => k * k * (3 - 2 * k);
export const envelope = (k, a = 0.25) => (k < a ? ease(k / a) : k > 1 - a ? ease((1 - k) / a) : 1);

export const plush = (color, extra = {}) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.8,
    sheen: 0.6,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5),
    sheenRoughness: 0.45,
    ...extra,
  });

// Uniform TSL (có .value như uniform GLSL nên dùng chung cho shader WebGL lẫn node WebGPU); thú cưng cập nhật uTime.value
export function furUniforms(noise, length = 0.055) {
  return {
    uFurLen: uniform(length),
    uGravity: uniform(length * 0.4),
    uFurTex: { value: noise },
    uDensity: uniform(new THREE.Vector2(150, 75)),
    uTime: uniform(0),
  };
}

// Bản TSL của lớp vỏ lông cho WebGPU: đẩy đỉnh theo pháp tuyến (đơn vị thế giới), rủ theo trọng lực, lắc nhẹ; bỏ điểm ảnh
// theo nhiễu để thành sợi; lớp ngoài sáng hơn
function furNodes(m, layer, uniforms, vertexColors) {
  const mask = attribute('furMask', 'float');
  const k = layer * layer;
  m.positionNode = Fn(() => {
    const wn = modelNormalMatrix.mul(normalLocal).normalize();
    const wy = modelWorldMatrix.mul(vec4(positionLocal, 1)).y;
    const disp = wn
      .mul(uniforms.uFurLen.mul(mask).mul(layer))
      .add(vec3(sin(uniforms.uTime.mul(1.7).add(wy.mul(6))).mul(0.006).mul(mask).mul(k), uniforms.uGravity.mul(mask).mul(-k), 0));
    return positionLocal.add(modelWorldMatrixInverse.mul(vec4(disp, 0)).xyz);
  })();
  m.colorNode = Fn(() => {
    const h = texture(uniforms.uFurTex.value, attribute('furUv', 'vec2').mul(uniforms.uDensity)).r;
    If(mask.lessThan(0.1).or(h.lessThan(float(0.08 + layer * 0.85))), () => {
      Discard();
    });
    const base = vertexColors ? materialColor.mul(vertexColor()) : materialColor;
    return vec4(base.rgb.mul(mix(0.73, 1.04, layer)), 1);
  })();
}

// Một lớp vỏ lông. vertexColors: màu lông lấy từ màu từng đỉnh (cún có mảng nâu vàng, trắng)
function furMaterial(layer, uniforms, { color, vertexColors }) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, vertexColors });
  furNodes(m, layer, uniforms, vertexColors);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uLayer: { value: layer } });
    sh.vertexShader =
      'attribute float furMask;\nattribute vec2 furUv;\nuniform float uFurLen, uGravity, uLayer, uTime;\nvarying vec2 vFurUv;\nvarying float vFurMask;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 wp = modelMatrix * vec4( transformed, 1.0 );
        vec3 wN = normalize( transpose( inverse( mat3( modelMatrix ) ) ) * objectNormal );
        float k = uLayer * uLayer;
        wp.xyz += wN * uFurLen * furMask * uLayer;
        wp.y -= uGravity * furMask * k;
        wp.x += sin( uTime * 1.7 + wp.y * 6.0 ) * 0.006 * furMask * k;
        vFurUv = furUv;
        vFurMask = furMask;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader =
      'uniform sampler2D uFurTex;\nuniform vec2 uDensity;\nuniform float uLayer;\nvarying vec2 vFurUv;\nvarying float vFurMask;\n' +
      sh.fragmentShader.replace(
        '#include <alphamap_fragment>',
        `
        float h = texture2D( uFurTex, vFurUv * uDensity ).r;
        if ( vFurMask < 0.1 || h < 0.08 + uLayer * 0.85 ) discard;
        diffuseColor.rgb *= mix( 0.73, 1.04, uLayer );`,
      );
  };
  // WebGL: 10 lớp dùng chung một chương trình shader (uLayer là uniform) -> mở trang nhanh hơn nhiều.
  // WebGPU dùng khóa này cho cả đồ thị node (độ dài lớp nằm trong node) nên phải tách theo lớp.
  m.customProgramCacheKey = () => `fur-shell-${vertexColors ? 'vc' : 'c'}${RENDERER === 'webgpu' ? `-${layer}` : ''}`;
  return m;
}

// Gắn lông cho mọi lưới dùng vật liệu `baseMaterial` bên trong `root`.
// mesh.userData.fur(x, y, z) = độ dài lông tại đỉnh (mặc định 0.8); mesh.userData.color(x, y, z) = màu đỉnh (khi vertexColors).
// Trả về các vật liệu lớp vỏ để đổi màu theo tâm trạng.
export function applyFur(root, baseMaterial, uniforms, { color = 0xffffff, vertexColors = false } = {}) {
  const layers = Array.from({ length: FUR_LAYERS }, (_, i) => furMaterial((i + 1) / FUR_LAYERS, uniforms, { color, vertexColors }));
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && o.material === baseMaterial) meshes.push(o);
  });
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const p = g.attributes.position;
    const furFn = mesh.userData.fur || (() => 0.8);
    const mask = new Float32Array(p.count);
    const col = vertexColors ? new Float32Array(p.count * 3) : null;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      mask[i] = furFn(x, y, z);
      if (col) mesh.userData.color(x, y, z).toArray(col, i * 3);
    }
    g.setAttribute('furMask', new THREE.BufferAttribute(mask, 1));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('furUv', g.attributes.uv);
    for (const mat of layers) {
      const shell = new THREE.Mesh(g, mat);
      shell.receiveShadow = true;
      shell.raycast = () => {}; // bấm chuột chỉ tính lưới gốc
      mesh.add(shell);
    }
  }
  return layers;
}

// Giải phóng geometry, vật liệu, texture của cả cây đối tượng (gọi khi gỡ thú cưng khỏi cảnh)
export function disposeTree(root, extraTextures = []) {
  const textures = new Set(extraTextures);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (m.map) textures.add(m.map);
      if (m.bumpMap) textures.add(m.bumpMap);
      m.dispose();
    });
  });
  textures.forEach((t) => t.dispose());
}
