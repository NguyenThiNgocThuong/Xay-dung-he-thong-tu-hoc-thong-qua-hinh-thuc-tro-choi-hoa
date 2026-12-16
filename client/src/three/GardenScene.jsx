import { useEffect, useRef } from 'react';
import { MOUSE, Plane, Raycaster, Spherical, TOUCH, Vector2, Vector3 } from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import Plant from './Plant.jsx';
import Obstacle from './Obstacles.jsx';
import Zones from './Zones.jsx';
import { RIM, SPACING, hash, lockedTint, makeRimBlocks } from './layout.js';
import Landmarks, { LANDMARKS } from './Landmarks.jsx';
import { MAX_COLS, MAX_ROWS, nextExpansion, sizeForLevel } from '../data/gardenExpansion.js';

const CENTER_X = (MAX_COLS - 1) / 2; // tọa độ ô tính từ tâm khu vườn, nên mở khóa thêm không làm ô cũ bị dời chỗ
const CENTER_Z = (MAX_ROWS - 1) / 2;
const WIDTH = MAX_COLS * SPACING + RIM * 2;
const DEPTH = MAX_ROWS * SPACING + RIM * 2;
const PAN_LIMIT_X = WIDTH / 2 + 17; // được kéo tới hết các khu mở rộng, cộng chút đệm
const PAN_LIMIT_Z = DEPTH / 2 + 12;
const LANDMARK_BLOCK = 1.5; // ô gần công trình hơn mức này thì không trồng được

// Chủ đề theo mùa: chỉ đổi màu và loại cây mẫu, không ảnh hưởng dữ liệu
export const THEMES = {
  winter: {
    label: 'Đông',
    top: '#eaf4fb',
    tile: '#d6e8f5',
    rim: '#f6fbff',
    crystal: '#9fd6f2',
    rock: '#6b7f93',
    wild: '#8fa9b8', // màu cỏ dại/bụi gai trên ô khóa
    sky: 'radial-gradient(ellipse at 50% 0%, #8fbde6 0%, #3f6da8 50%, #1d3a66 100%)',
    kinds: ['seed_frost', 'seed_sakura', 'seed_lilac'],
  },
  spring: {
    label: 'Xuân',
    top: '#b6e3a0', // xanh lá nhạt
    tile: '#c8eeb6',
    rim: '#8fd17a',
    crystal: '#7cc96a',
    rock: '#8a6a45',
    wild: '#5aa04c',
    sky: 'radial-gradient(ellipse at 50% 0%, #eaf8df 0%, #bfe5ae 50%, #86c58f 100%)',
    kinds: ['seed_pine', 'seed_sunflower', 'seed_cactus'],
  },
  autumn: {
    label: 'Thu',
    top: '#f3e2b8',
    tile: '#f8ebc8',
    rim: '#d98a3a',
    crystal: '#e8a24a',
    rock: '#7a4a2a',
    wild: '#8a5a2a',
    sky: 'radial-gradient(ellipse at 50% 0%, #f0b27a 0%, #a85a3a 50%, #4a2418 100%)',
    kinds: ['seed_maple', 'seed_orange'],
  },
};

// Toạ độ ô (slot_x, slot_y) trong CSDL -> vị trí 3D (gốc ở tâm khu vườn)
export function slotToPosition(x, y) {
  return [(x - CENTER_X) * SPACING, 0.05, (y - CENTER_Z) * SPACING];
}

function isBlockedByLandmark(px, pz) {
  return LANDMARKS.some(({ position: [lx, , lz] }) => Math.hypot(px - lx, pz - lz) < LANDMARK_BLOCK);
}

// Ô (x, y) có nằm trong vùng chữ nhật cols x rows ở giữa khu vườn không
function isInside(x, y, { cols, rows }) {
  return Math.abs(x - CENTER_X) <= (cols - 1) / 2 && Math.abs(y - CENTER_Z) <= (rows - 1) / 2;
}

// Các ô trồng được trong vùng size = { cols, rows } (bỏ ô sát công trình).
// Truyền cỡ lớn nhất để lấy mọi ô của khu vườn, kể cả ô còn khóa.
export function getUsableSlots(size) {
  const slots = [];
  for (let y = 0; y < MAX_ROWS; y += 1) {
    for (let x = 0; x < MAX_COLS; x += 1) {
      const [px, , pz] = slotToPosition(x, y);
      if (isInside(x, y, size) && !isBlockedByLandmark(px, pz)) slots.push([x, y]);
    }
  }
  return slots;
}

// Hàng rào gỗ bao quanh vùng đã mở. Chỉ dựng ở cạnh nằm giữa khu vườn; cạnh trùng mép đất thì đã có vành băng.
function Fence({ size }) {
  const halfW = (size.cols * SPACING) / 2;
  const halfD = (size.rows * SPACING) / 2;
  const edges = [];
  if (size.rows < MAX_ROWS) {
    edges.push({ cx: 0, cz: -halfD, len: halfW * 2, alongX: true }, { cx: 0, cz: halfD, len: halfW * 2, alongX: true });
  }
  if (size.cols < MAX_COLS) {
    edges.push({ cx: -halfW, cz: 0, len: halfD * 2, alongX: false }, { cx: halfW, cz: 0, len: halfD * 2, alongX: false });
  }

  return (
    <group>
      {edges.map(({ cx, cz, len, alongX }) => {
        const posts = Math.round(len / SPACING);
        return (
          <group key={`${cx}-${cz}`} position={[cx, 0, cz]}>
            {Array.from({ length: posts + 1 }, (_, i) => {
              const o = -len / 2 + (i / posts) * len;
              return (
                <mesh key={i} castShadow position={alongX ? [o, 0.3, 0] : [0, 0.3, o]}>
                  <boxGeometry args={[0.13, 0.6, 0.13]} />
                  <meshStandardMaterial color="#8b5a2b" flatShading />
                </mesh>
              );
            })}
            {[0.25, 0.45].map((y) => (
              <mesh key={y} position={[0, y, 0]}>
                <boxGeometry args={alongX ? [len, 0.07, 0.07] : [0.07, 0.07, len]} />
                <meshStandardMaterial color="#a8703a" flatShading />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// Biển báo ở giữa hàng rào phía trước: cho biết cấp độ cần để mở thêm đất
function UnlockSign({ size, nextLevel }) {
  if (nextLevel == null) return null;
  const front = size.rows < MAX_ROWS;
  const position = front ? [0, 0, (size.rows * SPACING) / 2] : [(size.cols * SPACING) / 2, 0, 0];
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.55, 0]}>
        <boxGeometry args={[0.1, 1.1, 0.1]} />
        <meshStandardMaterial color="#7b4a22" flatShading />
      </mesh>
      <mesh castShadow position={[0, 1.15, 0]}>
        <boxGeometry args={[1.5, 0.5, 0.08]} />
        <meshStandardMaterial color="#c58a4a" flatShading />
      </mesh>
      <Html position={[0, 1.15, 0.08]} center distanceFactor={9} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className="whitespace-nowrap text-sm font-extrabold text-ink-900">🔒 Cấp {nextLevel}</div>
      </Html>
    </group>
  );
}

// Khối băng/tuyết dọc bốn mép đất
const RIM_BLOCKS = makeRimBlocks(WIDTH, DEPTH);

// Tinh thể lớn dọc mép sau, như vách băng trong ảnh tham khảo
const CRYSTALS = Array.from({ length: 11 }, (_, i) => ({
  id: i,
  x: -WIDTH / 2 + 1.5 + (i / 10) * (WIDTH - 3),
  h: 2.2 + hash(i + 100) * 2,
  r: 0.55 + hash(i + 200) * 0.35,
}));

function Island({ theme, size, nextLevel, children }) {
  const t = THEMES[theme];
  const full = { cols: MAX_COLS, rows: MAX_ROWS };
  const openSlots = new Set(getUsableSlots(size).map(([x, y]) => `${x}-${y}`));

  return (
    <group>
      {/* Khối đá bên dưới, thu nhỏ dần theo bậc */}
      {[
        [1, 1, -0.9],
        [0.86, 0.9, -1.8],
        [0.66, 0.8, -2.65],
      ].map(([k, h, y]) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[WIDTH * k, h, DEPTH * k]} />
          <meshStandardMaterial color={t.rock} flatShading />
        </mesh>
      ))}
      {/* Mặt đất */}
      <mesh receiveShadow position={[0, -0.2, 0]}>
        <boxGeometry args={[WIDTH, 0.4, DEPTH]} />
        <meshStandardMaterial color={t.top} flatShading />
      </mesh>

      {/* Ô trồng xếp kiểu bàn cờ; ô khóa tối màu hơn */}
      {getUsableSlots(full).map(([x, y]) => {
        const [px, , pz] = slotToPosition(x, y);
        const color = (x + y) % 2 ? t.tile : t.top;
        return (
          <mesh key={`${x}-${y}`} receiveShadow position={[px, 0.02, pz]}>
            <boxGeometry args={[SPACING - 0.08, 0.04, SPACING - 0.08]} />
            <meshStandardMaterial color={openSlots.has(`${x}-${y}`) ? color : lockedTint(color)} flatShading />
          </mesh>
        );
      })}

      {RIM_BLOCKS.map(({ id, x, z, s, h }) => (
        <mesh key={id} castShadow position={[x, 0.2, z]} scale={[s, h * s, s]}>
          <icosahedronGeometry args={[0.7, 0]} />
          <meshStandardMaterial color={t.rim} flatShading />
        </mesh>
      ))}

      {CRYSTALS.map(({ id, x, h, r }) => (
        <mesh key={id} castShadow position={[x, h / 2, -DEPTH / 2 - 0.5]}>
          <coneGeometry args={[r, h, 5]} />
          <meshStandardMaterial color={t.crystal} flatShading transparent opacity={0.9} />
        </mesh>
      ))}

      {/* Mỗi ô khóa có một vật cản; lên cấp thì ô mở và vật cản biến mất */}
      {getUsableSlots(full)
        .filter(([x, y]) => !openSlots.has(`${x}-${y}`))
        .map(([x, y]) => (
          <Obstacle
            key={`${x}-${y}`}
            seed={x * 31 + y * 17 + 5}
            position={slotToPosition(x, y)}
            color={t.wild}
            snowy={theme === 'winter'}
          />
        ))}

      <Fence size={size} />
      <UnlockSign size={size} nextLevel={nextLevel} />
      <Landmarks size={size} />
      {children}
    </group>
  );
}

// Đổi vị trí con trỏ trên màn hình thành ô trồng (x, y) bằng cách bắn tia xuống mặt đất.
// Đăng ký hàm vào pickRef để trang bên ngoài canvas (kéo thả hạt giống) gọi được.
function SlotPicker({ pickRef }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const ray = new Raycaster();
    const ground = new Plane(new Vector3(0, 1, 0), -0.05);
    const hit = new Vector3();
    pickRef.current = (clientX, clientY) => {
      const r = gl.domElement.getBoundingClientRect();
      const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(ground, hit)) return null;
      return { x: Math.round(hit.x / SPACING + CENTER_X), y: Math.round(hit.z / SPACING + CENTER_Z) };
    };
    return () => {
      pickRef.current = null;
    };
  }, [camera, gl, pickRef]);
  return null;
}

// Vòng sáng báo ô đang rê hạt giống qua: xanh là trồng được, đỏ là không
function SlotHighlight({ slot }) {
  if (!slot) return null;
  const [px, , pz] = slotToPosition(slot.x, slot.y);
  const color = slot.ok ? '#3ddc6b' : '#ff5a5a';
  return (
    <mesh position={[px, 0.08, pz]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[SPACING * 0.3, SPACING * 0.45, 4, 1, Math.PI / 4]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} />
    </mesh>
  );
}

// Các góc nhìn có sẵn: theta = xoay quanh trục đứng (0 là nhìn từ phía trước), phi = độ nghiêng (0 là nhìn thẳng từ trên xuống)
export const VIEW_PRESETS = {
  iso: { label: 'Góc chéo', theta: Math.PI / 4, phi: 0.95, radius: 30 },
  all: { label: 'Toàn cảnh', theta: Math.PI / 6, phi: 0.9, radius: 62 },
  front: { label: 'Chính diện', theta: 0, phi: 1.25, radius: 28 },
  side: { label: 'Bên cạnh', theta: Math.PI / 2, phi: 1.1, radius: 28 },
  top: { label: 'Từ trên', theta: 0, phi: 0.05, radius: 34 },
};
const MAX_POLAR = Math.PI / 2.05; // không cho nhìn xuyên xuống dưới đất

// Di chuyển camera mượt tới góc nhìn mới khi nhận lệnh (preset, xoay, nghiêng, zoom); người dùng chạm vào thì dừng.
// command: { type: 'preset' | 'rotate' | 'tilt' | 'zoom', ... } (đổi object là một lệnh mới)
function CameraRig({ command, controlsRef, goalRef }) {
  const { camera } = useThree();

  useEffect(() => {
    const controls = controlsRef.current;
    if (!command || !controls) return;
    const cur = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const goal = { theta: cur.theta, phi: cur.phi, radius: cur.radius, target: controls.target.clone() };
    if (command.type === 'preset') {
      const v = VIEW_PRESETS[command.name];
      Object.assign(goal, { theta: v.theta, phi: v.phi, radius: v.radius });
      goal.target.set(0, 0.5, 0);
    } else if (command.type === 'rotate') {
      goal.theta += command.delta;
    } else if (command.type === 'tilt') {
      goal.phi = Math.min(MAX_POLAR, Math.max(0.05, goal.phi + command.delta));
    } else if (command.type === 'zoom') {
      goal.radius = Math.min(150, Math.max(2, goal.radius * command.factor));
    }
    goalRef.current = goal;
  }, [command, camera, controlsRef, goalRef]);

  useFrame((_, dt) => {
    const goal = goalRef.current;
    const controls = controlsRef.current;
    if (!goal || !controls) return;

    const k = 1 - Math.exp(-dt * 6);
    const cur = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    // góc xoay đi theo đường ngắn nhất
    const dTheta = Math.atan2(Math.sin(goal.theta - cur.theta), Math.cos(goal.theta - cur.theta));
    cur.theta += dTheta * k;
    cur.phi += (goal.phi - cur.phi) * k;
    cur.radius += (goal.radius - cur.radius) * k;
    controls.target.lerp(goal.target, k);
    camera.position.copy(controls.target).add(new Vector3().setFromSpherical(cur));
    controls.update();

    const done =
      Math.abs(dTheta) < 0.002 &&
      Math.abs(goal.phi - cur.phi) < 0.002 &&
      Math.abs(goal.radius - cur.radius) < 0.05 &&
      controls.target.distanceTo(goal.target) < 0.02;
    if (done) goalRef.current = null;
  });

  return null;
}

// plants: { id, kind, x, y, stage, withered }; level quyết định vùng được mở khóa
// pickRef: nhận hàm (clientX, clientY) -> ô {x, y}; highlight: ô cần tô sáng {x, y, ok}
// command: lệnh đổi góc nhìn (xem CameraRig); dragMode: 'pan' (kéo để dời) hoặc 'rotate' (kéo để xoay); autoRotate: tự quay quanh khu vườn
export default function GardenScene({
  plants = [],
  theme = 'spring',
  level = 1,
  command = null,
  dragMode = 'pan',
  autoRotate = false,
  pickRef = null,
  highlight = null,
}) {
  const size = sizeForLevel(level);
  const nextLevel = nextExpansion(level)?.level ?? null;
  const controlsRef = useRef();
  const goalRef = useRef(null);
  const panning = dragMode === 'pan';

  // Cho kéo ra tận mép nhưng không để lạc khỏi khu vườn
  const clampTarget = () => {
    const t = controlsRef.current?.target;
    if (!t) return;
    t.x = Math.max(-PAN_LIMIT_X, Math.min(PAN_LIMIT_X, t.x));
    t.z = Math.max(-PAN_LIMIT_Z, Math.min(PAN_LIMIT_Z, t.z));
  };

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 17, 24], fov: 38, far: 2000 }}
      style={{ background: THEMES[theme].sky }}
    >
      <hemisphereLight args={['#fffbe8', '#7f9bb5', 0.95]} />
      <directionalLight
        castShadow
        position={[8, 16, 10]}
        intensity={1.8}
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
      />

      <Island theme={theme} size={size} nextLevel={nextLevel}>
        {plants
          .filter((p) => !p.zone)
          .map((p) => (
          <Plant
            key={p.id}
            kind={p.kind}
            stage={p.stage}
            withered={p.withered}
            position={slotToPosition(p.x, p.y)}
          />
        ))}
      </Island>

      <Zones
        level={level}
        mainW={WIDTH}
        mainD={DEPTH}
        rimColor={THEMES[theme].rim}
        rockColor={THEMES[theme].rock}
        wildColor={THEMES[theme].wild}
        plants={plants}
      />

      {pickRef && <SlotPicker pickRef={pickRef} />}
      <SlotHighlight slot={highlight} />
      <CameraRig command={command} controlsRef={controlsRef} goalRef={goalRef} />
      <OrbitControls
        ref={controlsRef}
        // Chế độ 'pan': chuột trái/một ngón dời khu vườn trên mặt đất, chuột phải/hai ngón xoay.
        // Chế độ 'rotate': ngược lại. Cuộn hoặc chụm hai ngón để zoom về phía con trỏ.
        enablePan
        screenSpacePanning={false}
        zoomToCursor
        panSpeed={1.3}
        autoRotate={autoRotate}
        autoRotateSpeed={0.9}
        mouseButtons={{
          LEFT: panning ? MOUSE.PAN : MOUSE.ROTATE,
          MIDDLE: MOUSE.DOLLY,
          RIGHT: panning ? MOUSE.ROTATE : MOUSE.PAN,
        }}
        touches={{ ONE: panning ? TOUCH.PAN : TOUCH.ROTATE, TWO: panning ? TOUCH.DOLLY_ROTATE : TOUCH.DOLLY_PAN }}
        onStart={() => {
          goalRef.current = null;
        }}
        target={[0, 0.5, 0]}
        minDistance={2}
        maxDistance={150}
        minPolarAngle={0}
        maxPolarAngle={MAX_POLAR}
        onChange={clampTarget}
      />
    </Canvas>
  );
}
