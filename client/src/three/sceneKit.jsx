import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PMREMGenerator as GPUPMREMGenerator } from 'three/webgpu';
import { WIND, daisyGeometry, daisyMaterial, grassMaterial, grassTuftGeometry, seeded } from './flora.js';

// Phần dùng chung để làm đẹp các cảnh 3D (sân thú cưng, khu vườn): ánh sáng môi trường, mây, cỏ hoa rải, cánh hoa rơi.
// Mọi thứ dựng bằng three.js tại chỗ, không tải ảnh hay HDR từ mạng.

export { seeded };

// Đặt một đối tượng three.js dựng sẵn (cây, hoa, bụi trong flora.js) vào cảnh. create() chỉ chạy lại khi deps đổi;
// geometry/vật liệu dùng chung nên không dispose khi gỡ.
export function Flora({ create, deps = [], ...props }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(create, deps);
  return <primitive object={obj} {...props} />;
}

// Cập nhật đồng hồ gió cho lá, cỏ, hoa (flora.js) mỗi khung hình; đặt một lần trong mỗi Canvas có cây cỏ
export function FloraWind() {
  useFrame(({ clock }) => {
    WIND.value = clock.elapsedTime;
  });
  return null;
}

// Ánh sáng môi trường: chụp phòng mẫu RoomEnvironment của three.js thành envmap (PMREM) một lần, gán cho scene.environment.
// Bề mặt bóng (lông thú cưng, nước, kính) có ánh phản chiếu mềm thay vì chỉ có đèn trực tiếp; nền CSS giữ nguyên.
// Không dùng <Environment> có Lightformer của drei vì nó làm các nhãn <Html> trong khu vườn bị gỡ/gắn lại gây lỗi React.
// Envmap chỉ dùng cho phản chiếu mờ nên dựng ở cỡ 128 (mặc định 256) cho nhanh. Dựng một lần cho mỗi scene (scene.userData).
function buildEnv(gl, scene) {
  if (scene.userData.softEnv) return scene.userData.softEnv;
  const pmrem = gl.isWebGPURenderer ? new GPUPMREMGenerator(gl) : new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const tex = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 128 }).texture;
  room.dispose?.();
  pmrem.dispose();
  gl.setRenderTarget(null);
  scene.environment = tex;
  scene.environmentIntensity = scene.userData.envIntensity ?? 0.3;
  scene.userData.softEnv = tex;
  return tex;
}

export function SoftEnvironment({ intensity = 0.3 }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  // Dựng envmap ở khung hình đầu tiên (hoặc sớm hơn trong Precompile); dựng ngay khi gắn component có lúc làm canvas trống
  useFrame(() => {
    if (!scene.userData.softEnv) buildEnv(gl, scene);
  });
  useEffect(() => {
    scene.userData.envIntensity = intensity;
    if (scene.userData.softEnv) scene.environmentIntensity = intensity;
  }, [scene, intensity]);
  useEffect(
    () => () => {
      const tex = scene.userData.softEnv;
      if (scene.environment === tex) scene.environment = null;
      tex?.dispose();
      delete scene.userData.softEnv;
    },
    [scene],
  );
  return null;
}

// Biên dịch trước mọi shader của cảnh trước khi vẽ khung hình đầu, song song trên luồng của driver (KHR_parallel_shader_compile
// qua renderer.compileAsync) để trang không đứng hình vài giây khi mở; dựng envmap trước để shader không phải biên dịch lại
// khi có scene.environment. <Canvas> phải khởi đầu với frameloop="never" và chỉ chuyển "always" khi onReady được gọi
// (renderer tạo bất đồng bộ nên nếu để R3F tự chạy, khung hình đầu sẽ vẽ trước và biên dịch chặn luồng chính).
// Đặt làm con cuối cùng trong <Canvas> (sau các phần tử cảnh).
export function Precompile({ onReady }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    let alive = true;
    const id = requestAnimationFrame(async () => {
      try {
        buildEnv(gl, scene);
        if (gl.compileAsync) await gl.compileAsync(scene, camera);
      } catch {
        // biên dịch trước thất bại thì để khung hình đầu tự biên dịch như bình thường
      }
      if (alive) onReady();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene]);
  return null;
}

// Mây bông low-poly trôi chậm theo trục x, ra khỏi biên thì quay lại phía bên kia
const CLOUD_PUFFS = [
  [0, 0, 0, 1],
  [1.1, -0.15, 0.1, 0.8],
  [-1.1, -0.2, -0.1, 0.75],
  [0.5, 0.45, -0.1, 0.7],
  [-0.45, 0.35, 0.2, 0.65],
];
export function Clouds({ count = 6, area = [-30, 30], height = [10, 15], depth = [-25, -8], scale = [1.2, 2.2], color = '#ffffff', seed = 7 }) {
  const items = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: count }, () => ({
      x: area[0] + r() * (area[1] - area[0]),
      y: height[0] + r() * (height[1] - height[0]),
      z: depth[0] + r() * (depth[1] - depth[0]),
      s: scale[0] + r() * (scale[1] - scale[0]),
      speed: 0.25 + r() * 0.35,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed]);
  const refs = useRef([]);
  useFrame((_, dt) => {
    const span = area[1] - area[0];
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.position.x += items[i].speed * Math.min(dt, 0.05);
      if (g.position.x > area[1]) g.position.x -= span;
    });
  });
  return (
    <group>
      {items.map((c, i) => (
        <group key={i} ref={(g) => (refs.current[i] = g)} position={[c.x, c.y, c.z]} scale={[c.s * 1.4, c.s, c.s]}>
          {CLOUD_PUFFS.map(([x, y, z, r], j) => (
            <mesh key={j} position={[x, y, z]}>
              <icosahedronGeometry args={[r, 2]} />
              <meshStandardMaterial color={color} roughness={1} emissive={color} emissiveIntensity={0.25} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

// Rải đồ vật nhỏ (cỏ, hoa) bằng InstancedMesh: một lần vẽ cho cả nghìn bản sao.
// area = { minX, maxX, minZ, maxZ }; accept(x, z) = false thì bỏ điểm đó (tránh đường đi, đài phun nước, ô trồng...).
function Scatter({ geometry, material, count, area, accept = () => true, seed = 1, scale = [0.8, 1.3], colors, y = 0 }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const r = seeded(seed);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    let n = 0;
    for (let tries = 0; n < count && tries < count * 8; tries++) {
      const x = area.minX + r() * (area.maxX - area.minX);
      const z = area.minZ + r() * (area.maxZ - area.minZ);
      if (!accept(x, z)) continue;
      const s = scale[0] + r() * (scale[1] - scale[0]);
      q.setFromEuler(e.set(0, r() * Math.PI * 2, 0));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(n, m);
      if (colors) mesh.setColorAt(n, c.set(colors[Math.floor(r() * colors.length)]));
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, area, accept, seed, scale, colors, y]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} receiveShadow />;
}

const TUFT_SCALE = [0.7, 1.4];
const BLOOM_SCALE = [0.8, 1.2];
const DEFAULT_FLOWERS = ['#ffffff', '#ffb3cf', '#fff3a8', '#c6a2f0'];

// Thảm cỏ thật (túm lá cỏ cong, lắc theo gió) điểm hoa cúc dại. area, accept, flowers nên là hằng số (khai báo ngoài
// component) để không phải rải lại mỗi lần vẽ. grass: màu cỏ (đổi theo mùa ở khu vườn); flowers: màu hoa, rỗng thì không có hoa
export function Meadow({ area, accept, grass = '#7ccf7a', flowers = DEFAULT_FLOWERS, tufts = 500, blooms = 120, seed = 3 }) {
  return (
    <group>
      <Scatter geometry={grassTuftGeometry()} material={grassMaterial(grass)} count={tufts} area={area} accept={accept} seed={seed} scale={TUFT_SCALE} />
      {flowers.length > 0 && (
        <Scatter geometry={daisyGeometry()} material={daisyMaterial()} count={blooms} area={area} accept={accept} seed={seed + 99} scale={BLOOM_SCALE} colors={flowers} />
      )}
    </group>
  );
}

// Cánh hoa anh đào rơi lả tả: mỗi cánh là một mảnh dẹt, rơi chậm, đung đưa, xoay; chạm đất thì bay lại từ trên cao.
// sources: các tán cây [x, y, z, bán kính] để cánh hoa rơi ra từ đó
// colors: nhiều màu thì mỗi cánh một màu (cánh hoa cầu vồng, lá thu); size: hệ số cỡ (lá phong to, bông tuyết nhỏ)
export function FallingPetals({ sources, count = 70, color = '#f9b8cc', colors = null, size = 1, seed = 11 }) {
  const ref = useRef();
  const geo = useMemo(() => new THREE.CircleGeometry(0.06 * size, 6).scale(1, 0.6, 1), [size]);
  const petals = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: count }, () => {
      const [sx, sy, sz, sr] = sources[Math.floor(r() * sources.length)];
      // Lúc đầu rải sẵn ở nhiều độ cao để cánh hoa không rơi đồng loạt
      const a = r() * Math.PI * 2;
      const d = r() * sr;
      return { sx, sy, sz, sr, x: sx + Math.cos(a) * d, y: r() * sy, z: sz + Math.sin(a) * d, phase: r() * 10, spin: 0.5 + r() * 1.5, speed: 0.35 + r() * 0.35, r };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }), []);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  const colorKey = colors?.join(',') ?? '';
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !colors?.length) return;
    const c = new THREE.Color();
    for (let i = 0; i < count; i += 1) mesh.setColorAt(i, c.set(colors[i % colors.length]));
    mesh.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorKey, count]);

  useFrame(({ clock }, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    petals.forEach((p, i) => {
      if (p.y < 0.03) {
        // Bay lại từ một điểm ngẫu nhiên trong tán cây
        const a = p.r() * Math.PI * 2;
        const d = p.r() * p.sr;
        p.x = p.sx + Math.cos(a) * d;
        p.z = p.sz + Math.sin(a) * d;
        p.y = p.sy - p.r() * p.sr * 0.5;
      }
      p.y -= p.speed * dt;
      p.x += Math.sin(t * 1.3 + p.phase) * 0.25 * dt + 0.12 * dt; // gió nhẹ thổi sang phải
      p.z += Math.cos(t * 1.1 + p.phase) * 0.2 * dt;
      tmp.q.setFromEuler(tmp.e.set(t * p.spin + p.phase, t * p.spin * 0.7, p.phase));
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p.set(p.x, p.y, p.z), tmp.q, tmp.s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial color={colors?.length ? '#ffffff' : color} side={THREE.DoubleSide} roughness={0.7} />
    </instancedMesh>
  );
}
