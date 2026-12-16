import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SPACING, hash } from './layout.js';
import { plankTex, soilTex } from './textures.js';

// Phần dựng chung cho các đảo nổi của khu vườn (khu chính, khu mở rộng, đảo làng):
// thân đảo (mặt đất bo góc + vách đất có mép cỏ + chóp đá nhọn phía dưới) và cầu gỗ nối hai đảo.

const BAND = 0.75; // chiều cao vách đất (tính từ mặt đất y = 0 xuống)

// Hộp có UV tính theo đơn vị cảnh ở bốn mặt bên (1 ô texture = 2 đơn vị ngang), để vách đất không bị kéo giãn
// trên đảo dài; v chạy từ đỉnh (1) xuống đáy (0) nên mép cỏ luôn ở trên.
function bandGeometry(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const v = (p.getY(i) + h / 2) / h;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, (p.getZ(i) * Math.sign(n.getX(i)) + d / 2) / 2, v);
    else if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, (p.getX(i) * -Math.sign(n.getZ(i)) + w / 2) / 2, v);
  }
  return g;
}

// Chóp đá dưới đáy đảo: hình tháp vuông cụt, thu nhỏ dần thành mũi nhọn, các đỉnh bị đẩy lệch cho ra dáng đá tự nhiên.
// Tô màu theo đỉnh: sẫm dần về phía mũi.
function rockGeometry(w, d, depth, seed) {
  const seg = 24;
  const rows = 6;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, false);
  const p = g.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const t = 0.5 - p.getY(i); // 0 ở đỉnh, 1 ở mũi
    const a = Math.atan2(z, x);
    // vòng tròn -> hình vuông (đáy đảo là hình chữ nhật)
    const k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const taper = (1 - t) ** 1.35 * 0.96 + 0.04;
    const col = Math.round((((a / (Math.PI * 2)) + 1) % 1) * seg) % seg; // cột đỉnh (hai mép đường nối trùng nhau)
    const n = t < 0.02 ? 0 : (hash(seed + col * 7 + Math.round(t * rows) * 131) - 0.5) * 0.28;
    const s = taper * (1 + n);
    p.setXYZ(i, Math.cos(a) * k * s * (w / 2), -t * depth + (t > 0.02 && t < 0.98 ? n * 0.4 : 0), Math.sin(a) * k * s * (d / 2));
    const shade = 1 - t * 0.45 + n * 0.6;
    colors.push(shade, shade, shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// Thân một đảo nổi rộng w x d, mặt đất ở y = 0. top = màu mặt đất, lip = màu mép cỏ ở vách, soil = màu đất,
// rock = màu chóp đá. Đặt trong group của đảo (tọa độ theo tâm đảo).
// lawn = texture thảm cỏ phủ mặt đất (xuân, thu); bỏ trống thì mặt đất một màu `top`
export function IslandBase({ w, d, top, lip = top, soil = '#9a6a3e', rock = '#8a7a6a', seed = 1, lawn = null, lawnTint = '#ffffff' }) {
  const slab = useMemo(() => new RoundedBoxGeometry(w + 0.12, 0.3, d + 0.12, 2, 0.1), [w, d]);
  const band = useMemo(() => bandGeometry(w, BAND, d), [w, d]);
  const stone = useMemo(() => rockGeometry(w * 0.98, d * 0.98, Math.min(w, d) * 0.42 + 1.6, seed), [w, d, seed]);
  useLayoutEffect(() => () => [slab, band, stone].forEach((g) => g.dispose()), [slab, band, stone]);
  const side = soilTex(lip, soil);
  return (
    <group>
      {/* mặt đất bo mép, nhô ra một chút so với vách cho có mép cỏ */}
      <mesh receiveShadow geometry={slab} position={[0, -0.15, 0]}>
        <meshStandardMaterial color={lawn ? lawnTint : top} map={lawn} roughness={0.95} />
      </mesh>
      <mesh geometry={band} position={[0, -BAND / 2 - 0.08, 0]}>
        <meshStandardMaterial attach="material-0" map={side} roughness={1} />
        <meshStandardMaterial attach="material-1" map={side} roughness={1} />
        <meshStandardMaterial attach="material-2" color={soil} roughness={1} />
        <meshStandardMaterial attach="material-3" color={soil} roughness={1} />
        <meshStandardMaterial attach="material-4" map={side} roughness={1} />
        <meshStandardMaterial attach="material-5" map={side} roughness={1} />
      </mesh>
      <mesh geometry={stone} position={[0, -BAND - 0.05, 0]}>
        <meshStandardMaterial color={rock} vertexColors flatShading roughness={1} />
      </mesh>
    </group>
  );
}

// Cầu ván gỗ thẳng giữa hai điểm (x, z) trên mặt đất: ván ngang so le lệch nhẹ, hai dầm dọc, cột ở bốn góc và tay vịn.
const PLANK_COLORS = ['#b98a55', '#a97a48', '#c49460', '#ad7f4c'];
export function WoodBridge({ from, to, width = 1.6, rails = true }) {
  const ref = useRef();
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz); // trục dọc cầu = trục z cục bộ
  const count = Math.max(2, Math.round(len / 0.3));
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const z = -len / 2 + ((i + 0.5) / count) * len;
      const j = hash(i * 3.7 + len);
      q.setFromEuler(new THREE.Euler(0, (j - 0.5) * 0.06, 0));
      m.compose(new THREE.Vector3((j - 0.5) * 0.06, 0.02 + j * 0.015, z), q, new THREE.Vector3(width * (0.96 + j * 0.06), 1, 1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(PLANK_COLORS[i % PLANK_COLORS.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, len, width]);
  const wood = plankTex();
  const half = width / 2;
  return (
    <group position={[(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]} rotation={[0, angle, 0]}>
      <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow receiveShadow>
        <boxGeometry args={[1, 0.06, (len / count) * 0.86]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      {/* dầm đỡ dưới ván */}
      {[-1, 1].map((s) => (
        <mesh key={s} castShadow position={[s * (half - 0.08), -0.06, 0]}>
          <boxGeometry args={[0.12, 0.12, len + 0.2]} />
          <meshStandardMaterial map={wood} color="#8a5a33" roughness={0.9} />
        </mesh>
      ))}
      {rails &&
        [-1, 1].map((s) => (
          <group key={s} position={[s * (half - 0.04), 0, 0]}>
            {[-1, 1].map((e) => (
              <mesh key={e} castShadow position={[0, 0.3, e * (len / 2 + 0.02)]}>
                <cylinderGeometry args={[0.06, 0.07, 0.62, 8]} />
                <meshStandardMaterial map={wood} color="#7b4a22" roughness={0.9} />
              </mesh>
            ))}
            {/* tay vịn võng nhẹ ở giữa */}
            <mesh castShadow position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, len + 0.04, 6]} />
              <meshStandardMaterial color="#a8703a" roughness={0.9} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

// Hàng rào cọc tròn đầu vát, hai thanh ván ngang; edges = [{ cx, cz, len, alongX }]
export function WoodFence({ edges, wood = plankTex() }) {
  return (
    <group>
      {edges.map(({ cx, cz, len, alongX }) => {
        const posts = Math.round(len / SPACING);
        return (
          <group key={`${cx}-${cz}`} position={[cx, 0, cz]} rotation={[0, alongX ? 0 : Math.PI / 2, 0]}>
            {Array.from({ length: posts + 1 }, (_, i) => {
              const o = -len / 2 + (i / posts) * len;
              return (
                <group key={i} position={[o, 0, 0]}>
                  <mesh castShadow position={[0, 0.3, 0]}>
                    <cylinderGeometry args={[0.065, 0.075, 0.6, 8]} />
                    <meshStandardMaterial map={wood} color="#8b5a2b" roughness={0.9} />
                  </mesh>
                  <mesh castShadow position={[0, 0.65, 0]}>
                    <coneGeometry args={[0.065, 0.1, 8]} />
                    <meshStandardMaterial color="#7b4a22" roughness={0.9} />
                  </mesh>
                </group>
              );
            })}
            {[0.22, 0.44].map((y) => (
              <mesh key={y} castShadow position={[0, y, 0.07]}>
                <boxGeometry args={[len, 0.09, 0.035]} />
                <meshStandardMaterial map={wood} color="#c08a52" roughness={0.9} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// Khóa gộp theo thuộc tính vật liệu (không theo đối tượng): JSX tạo một vật liệu riêng cho mỗi mesh nên phải so thuộc tính
// thì các mesh cùng màu/kiểu mới gộp được với nhau
function matKey(m) {
  const hex = (c) => (c ? c.getHexString() : '-');
  return [
    m.type,
    hex(m.color),
    hex(m.emissive),
    m.emissiveIntensity ?? '',
    m.map?.uuid ?? '',
    m.roughness ?? '',
    m.metalness ?? '',
    m.flatShading ? 1 : 0,
    m.transparent ? m.opacity : 1,
    m.side,
    m.vertexColors ? 1 : 0,
    m.envMapIntensity ?? '',
  ].join('|');
}

// Gộp các mesh tĩnh bên trong (vật cản, hàng rào, cầu, công trình...) thành vài mesh theo vật liệu để giảm số lần vẽ.
// Mesh gốc vẫn nằm trong cây React nhưng bị ẩn; InstancedMesh, mesh nhiều vật liệu và nhánh có userData.noBake
// (phần chuyển động, vd giọt nước đài phun) được giữ nguyên. deps đổi thì gộp lại.
export function StaticBake({ children, deps = [] }) {
  const src = useRef();
  const out = useRef();
  useLayoutEffect(() => {
    const root = src.current;
    const dst = out.current;
    if (!root || !dst) return undefined;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const m = new THREE.Matrix4();
    const groups = new Map();
    const skip = (o) => {
      for (let p = o; p && p !== root; p = p.parent) if (p.userData?.noBake) return true;
      return false;
    };
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || skip(o)) return;
      const g0 = o.geometry;
      const names = ['position', 'normal', 'uv', 'color'].filter((n) => g0.attributes[n]);
      if (!names.includes('normal')) return;
      const key = `${matKey(o.material)}|${names.join(',')}`;
      const g = g0.index ? g0.toNonIndexed() : g0.clone();
      Object.keys(g.attributes).forEach((n) => !names.includes(n) && g.deleteAttribute(n));
      g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      if (!groups.has(key)) groups.set(key, { material: o.material, parts: [], cast: false });
      const entry = groups.get(key);
      entry.parts.push(g);
      entry.cast = entry.cast || o.castShadow;
      o.visible = false;
    });
    const baked = [];
    groups.forEach(({ material, parts, cast }) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      if (!geometry) return;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      dst.add(mesh);
      baked.push(mesh);
    });
    // Nhánh chỉ còn mesh đã ẩn thì tắt hẳn: không vẽ và không tính lại ma trận mỗi khung hình
    // (updateMatrixWorld duyệt cả nghìn mesh ẩn là chỗ tốn CPU nhất). Nhóm rỗng (neo của <Html>) giữ nguyên.
    const frozen = [];
    const dead = (o) => {
      if (o.isMesh) return !o.visible;
      if (o.children.length === 0) return false;
      return o.children.map(dead).every(Boolean);
    };
    const freeze = (o) => {
      if (o !== root && dead(o)) {
        o.visible = false;
        o.matrixAutoUpdate = false;
        o.matrixWorldAutoUpdate = false;
        frozen.push(o);
        return;
      }
      o.children.forEach(freeze);
    };
    freeze(root);
    return () => {
      frozen.forEach((o) => {
        o.matrixAutoUpdate = true;
        o.matrixWorldAutoUpdate = true;
      });
      baked.forEach((b) => {
        dst.remove(b);
        b.geometry.dispose();
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return (
    <>
      <group ref={src}>{children}</group>
      <group ref={out} />
    </>
  );
}

// Bóng đổ chỉ vẽ lại khi khu vườn thay đổi (deps), không vẽ lại mỗi khung hình: cảnh gần như tĩnh nên khỏi tốn
// một lượt vẽ toàn cảnh cho bóng mỗi khung hình. Vài khung hình đầu sau khi đổi vẫn vẽ để chờ cây/chậu dựng xong.
export function ShadowOnce({ deps = [] }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const left = useRef(10);
  // WebGPU cập nhật bóng theo từng đèn (light.shadow.autoUpdate/needsUpdate); WebGL dùng renderer.shadowMap
  const shadows = () => {
    const list = [];
    scene.traverse((o) => o.isLight && o.castShadow && o.shadow && list.push(o.shadow));
    return list;
  };
  useEffect(() => {
    if (gl.shadowMap) gl.shadowMap.autoUpdate = false;
    return () => {
      if (gl.shadowMap) gl.shadowMap.autoUpdate = true;
      shadows().forEach((sh) => (sh.autoUpdate = true));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene]);
  useEffect(() => {
    left.current = 10;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useFrame(() => {
    const list = shadows();
    list.forEach((sh) => (sh.autoUpdate = false));
    if (left.current > 0) {
      if (gl.shadowMap) gl.shadowMap.needsUpdate = true;
      list.forEach((sh) => (sh.needsUpdate = true));
      left.current -= 1;
    }
  });
  return null;
}
