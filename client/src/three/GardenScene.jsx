import { useEffect, useMemo, useRef, useState } from 'react';
import { MOUSE, Plane, Raycaster, Spherical, TOUCH, Vector2, Vector3 } from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import Plant from './Plant.jsx';
import Obstacle from './Obstacles.jsx';
import Zones, { BRIDGE_GAP_HALF, zoneLayout, zoneSlotToPosition } from './Zones.jsx';
import { IslandBase, ShadowOnce, StaticBake, WoodFence } from './islandKit.jsx';
import { TILE_GEO } from './tiles.js';
import { PLOT_TOP, PlotField } from './plots.jsx';
import { plankTex } from './textures.js';
import { ZONES } from '../data/gardenZones.js';
import { RIM, SPACING, hash, lockedTint, makeRimBlocks, rimBushes } from './layout.js';
import { MAX_COLS, MAX_ROWS, nextExpansion, sizeForLevel } from '../data/gardenExpansion.js';
import { Clouds, Flora, FloraWind, Meadow } from './sceneKit.jsx';
import PresetLights from './lightPresets.jsx';
import { createPine, createShrubs, createTree, grassGroundTexture } from './flora.js';
import { DECOR_MODELS } from './gardenDecor.js';
import { footprintOf } from '../data/gardenDecor.js';
import { makeRenderer } from './renderer.js';
import { Precompile } from './sceneKit.jsx';

const CENTER_X = (MAX_COLS - 1) / 2; // tọa độ ô tính từ tâm khu vườn, nên mở khóa thêm không làm ô cũ bị dời chỗ
const CENTER_Z = (MAX_ROWS - 1) / 2;
const WIDTH = MAX_COLS * SPACING + RIM * 2;
const DEPTH = MAX_ROWS * SPACING + RIM * 2;
const PAN_LIMIT_X = WIDTH / 2 + 17; // được kéo tới hết các khu mở rộng, cộng chút đệm
const PAN_LIMIT_Z = DEPTH / 2 + 12;

// Cỏ hoa chỉ mọc ở dải đất viền quanh lưới ô trồng, không lấn vào ô
const GRID_HALF_X = (MAX_COLS * SPACING) / 2 + 0.05;
const GRID_HALF_Z = (MAX_ROWS * SPACING) / 2 + 0.05;
const RIM_AREA = { minX: -WIDTH / 2 + 0.15, maxX: WIDTH / 2 - 0.15, minZ: -DEPTH / 2 + 0.15, maxZ: DEPTH / 2 - 0.15 };
const onRim = (x, z) => Math.abs(x) > GRID_HALF_X || Math.abs(z) > GRID_HALF_Z;

// Chủ đề theo mùa: chỉ đổi màu, không ảnh hưởng dữ liệu
export const THEMES = {
  winter: {
    label: 'Đông',
    top: '#eaf4fb',
    tile: '#d6e8f5',
    rim: '#f6fbff',
    crystal: '#9fd6f2',
    rock: '#6b7f93',
    soil: '#8193a8', // vách đất bên hông đảo
    lip: '#f6fbff', // mép trên vách: tuyết phủ
    wild: '#8fa9b8', // màu cỏ dại/bụi gai trên ô khóa
    grass: '#e6f1f8', // cỏ phủ tuyết ở dải viền
    plot: { color: '#eef6fb', textured: false }, // ô trồng phủ tuyết
    flowers: [],
    shrub: null, // mùa đông giữ khối băng và tinh thể, không có bụi lá / rừng thông
    cloud: '#f4f9ff',
    sky: 'radial-gradient(ellipse at 50% 0%, #8fbde6 0%, #3f6da8 50%, #1d3a66 100%)',
  },
  spring: {
    label: 'Xuân',
    top: '#86c766', // xanh lá cỏ
    tile: '#97d474',
    rim: '#8fd17a',
    crystal: '#7cc96a',
    rock: '#8c8577',
    soil: '#9a6a3e',
    lip: '#5fae4c',
    wild: '#5aa04c',
    grass: '#6fc46a',
    plot: { color: '#ffffff', textured: true, tuft: '#6fc46a' }, // ô cỏ nổi xanh tươi
    flowers: ['#ffffff', '#ffb3cf', '#fff3a8', '#c6a2f0'],
    shrub: { palette: ['#4f9f4a', '#5fb052', '#3f8f40', '#6cbc5a', '#478f44'], core: '#2f6b30', flowers: ['#ffffff', '#ffd6e6', '#fff3a8'] },
    cloud: '#ffffff',
    sky: 'radial-gradient(ellipse at 50% 0%, #eaf8df 0%, #bfe5ae 50%, #86c58f 100%)',
  },
  autumn: {
    label: 'Thu',
    top: '#d9c27a',
    tile: '#e4cf8c',
    rim: '#d98a3a',
    crystal: '#e8a24a',
    rock: '#7d6b5c',
    soil: '#8a5a32',
    lip: '#b8923e',
    wild: '#8a5a2a',
    grass: '#c9a24a',
    lawn: '#e9bf72', // nhuộm thảm cỏ vùng trồng cây sang vàng úa mùa thu
    plot: { color: '#f2d08a', textured: true, tuft: '#c9a24a' }, // ô cỏ ngả vàng
    flowers: ['#e86a3a', '#f2c046', '#fff1d6'],
    shrub: { palette: ['#e8783a', '#d95f26', '#f2a03a', '#c9481c', '#e9b54a'], core: '#8a3f1a' },
    cloud: '#fff1e4',
    sky: 'radial-gradient(ellipse at 50% 0%, #f0b27a 0%, #a85a3a 50%, #4a2418 100%)',
  },
  // Phong cảnh mua bằng xu (theme_sakura): cỏ xanh non, bụi hoa hồng phấn, hàng anh đào thay hàng thông, trời hồng
  sakura: {
    label: 'Anh đào',
    top: '#9fd48a',
    tile: '#b0dc98',
    rim: '#ffc7dc',
    crystal: '#ffb6d0',
    rock: '#9a8a8e',
    soil: '#a36f52',
    lip: '#7fc06a',
    wild: '#6aa85a',
    grass: '#8fd07a',
    lawn: '#d8f0c4',
    plot: { color: '#fff4f8', textured: true, tuft: '#8fd07a' },
    flowers: ['#ffc2d8', '#ff9ec0', '#ffffff', '#ffe1ec'],
    shrub: { palette: ['#f7a8c6', '#ffbfd6', '#ee94b6', '#ffd3e2', '#5fae52'], core: '#3f7f3a', flowers: ['#ffffff', '#ff7fae'] },
    backTree: 'sakura', // cây sau đảo là anh đào (mặc định thông)
    cloud: '#fff5fa',
    sky: 'radial-gradient(ellipse at 50% 0%, #fff0f6 0%, #f7c6da 50%, #c98aa8 100%)',
  },
};

// Toạ độ ô (slot_x, slot_y) trong CSDL -> vị trí 3D (gốc ở tâm khu vườn)
export function slotToPosition(x, y) {
  return [(x - CENTER_X) * SPACING, 0.05, (y - CENTER_Z) * SPACING];
}

// Ô (x, y) có nằm trong vùng chữ nhật cols x rows ở giữa khu vườn không
function isInside(x, y, { cols, rows }) {
  return Math.abs(x - CENTER_X) <= (cols - 1) / 2 && Math.abs(y - CENTER_Z) <= (rows - 1) / 2;
}

// Các ô trồng được trong vùng size = { cols, rows } (công trình nằm ở đảo "Làng nhỏ" riêng nên không chặn ô nào).
// Truyền cỡ lớn nhất để lấy mọi ô của khu vườn, kể cả ô còn khóa.
export function getUsableSlots(size) {
  const slots = [];
  for (let y = 0; y < MAX_ROWS; y += 1) {
    for (let x = 0; x < MAX_COLS; x += 1) {
      if (isInside(x, y, size)) slots.push([x, y]);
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
  return <WoodFence edges={edges} />;
}

// Biển báo ở giữa hàng rào phía trước: cho biết cấp độ cần để mở thêm đất
function UnlockSign({ size, nextLevel }) {
  if (nextLevel == null) return null;
  const front = size.rows < MAX_ROWS;
  const position = front ? [0, 0, (size.rows * SPACING) / 2] : [(size.cols * SPACING) / 2, 0, 0];
  return (
    <group position={position}>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} castShadow position={[x, 0.6, 0]}>
          <cylinderGeometry args={[0.06, 0.07, 1.2, 8]} />
          <meshStandardMaterial map={plankTex()} color="#7b4a22" roughness={0.9} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 1.15, 0.02]}>
        <boxGeometry args={[1.5, 0.5, 0.08]} />
        <meshStandardMaterial map={plankTex()} color="#e8b87a" roughness={0.85} />
      </mesh>
      <Html position={[0, 1.15, 0.08]} center distanceFactor={9} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className="whitespace-nowrap text-sm font-extrabold text-ink-900">🔒 Cấp {nextLevel}</div>
      </Html>
    </group>
  );
}

// Khối băng/tuyết (đông) hoặc bụi cây (xuân, thu) dọc bốn mép đất, chừa lối ở bốn đầu cầu
const RIM_BLOCKS = makeRimBlocks(WIDTH, DEPTH, 0, [
  { side: 'left', at: 0, half: BRIDGE_GAP_HALF },
  { side: 'right', at: 0, half: BRIDGE_GAP_HALF },
  { side: 'front', at: 0, half: BRIDGE_GAP_HALF },
  { side: 'back', at: 0, half: BRIDGE_GAP_HALF },
]);

// Tinh thể băng (đông) / cây thông (xuân, thu) đứng trên dải đất mép sau, như vách băng trong ảnh tham khảo.
// Chừa trống đầu cầu phía sau (sang Núi đá) để không che lối.
const CRYSTALS = Array.from({ length: 13 }, (_, i) => ({
  id: i,
  x: -WIDTH / 2 + 1 + (i / 12) * (WIDTH - 2),
  z: -DEPTH / 2 + 0.35 + (hash(i + 300) - 0.5) * 0.3,
  h: 1.6 + hash(i + 100) * 1.4,
  r: 0.4 + hash(i + 200) * 0.25,
})).filter(({ x }) => Math.abs(x) > 2);

function Island({ theme, size, nextLevel, plants, children }) {
  const t = THEMES[theme];
  const full = { cols: MAX_COLS, rows: MAX_ROWS };
  const openSlots = new Set(getUsableSlots(size).map(([x, y]) => `${x}-${y}`));

  return (
    <group>
      {/* Phần tĩnh (đất, ô khóa, vật cản, hàng rào, biển) gộp thành vài mesh để giảm số lần vẽ */}
      <StaticBake deps={[theme, size.cols, size.rows, nextLevel]}>
      <IslandBase w={WIDTH} d={DEPTH} top={t.top} lip={t.lip} soil={t.soil} rock={t.rock} seed={3} lawn={t.shrub ? lawnTex(WIDTH, DEPTH) : null} lawnTint={t.lawn} />

      {/* Vùng đã mở là thảm cỏ liền (cây trồng trong chậu); chỉ ô còn khóa mới lát ô tối màu */}
      {getUsableSlots(full)
        .filter(([x, y]) => !openSlots.has(`${x}-${y}`))
        .map(([x, y]) => {
          const [px, , pz] = slotToPosition(x, y);
          const color = (x + y) % 2 ? t.tile : t.top;
          return (
            <mesh key={`${x}-${y}`} receiveShadow geometry={TILE_GEO} position={[px, 0, pz]}>
              <meshStandardMaterial color={lockedTint(color)} roughness={0.9} />
            </mesh>
          );
        })}

      {t.shrub ? (
        <>
          {/* Xuân, thu: bụi cây phủ lá dọc mép đất và hàng thông phía sau */}
          <Flora deps={[theme]} create={() => createShrubs(rimBushes(RIM_BLOCKS), { ...t.shrub, seed: 31 })} />
          {CRYSTALS.map(({ id, x, z, h }) =>
            t.backTree ? (
              <Flora key={`${theme}-${id}`} create={() => createTree(t.backTree)} position={[x, 0, z]} scale={h * 0.95} rotation={[0, id * 1.3, 0]} />
            ) : (
              <Flora key={id} create={createPine} position={[x, 0, z]} scale={h / 1.1} rotation={[0, id * 1.3, 0]} />
            ),
          )}
        </>
      ) : (
        <>
          {RIM_BLOCKS.map(({ id, x, z, s, h }) => (
            <mesh key={id} castShadow position={[x, 0.2, z]} scale={[s, h * s, s]}>
              <icosahedronGeometry args={[0.7, 0]} />
              <meshStandardMaterial color={t.rim} flatShading />
            </mesh>
          ))}
          {CRYSTALS.map(({ id, x, z, h, r }) => (
            <mesh key={id} castShadow position={[x, h / 2, z]}>
              <coneGeometry args={[r, h, 5]} />
              <meshStandardMaterial color={t.crystal} flatShading transparent opacity={0.9} />
            </mesh>
          ))}
        </>
      )}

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

      <Meadow area={RIM_AREA} accept={onRim} grass={t.grass} flowers={t.flowers} tufts={900} blooms={120} seed={21} />

      <Fence size={size} />
      <UnlockSign size={size} nextLevel={nextLevel} />
      </StaticBake>
      {/* Ô trồng kiểu nông trại: ô cỏ nổi ở ô trống đã mở, luống đất xới ở ô có cây */}
      <PlotField
        look={t.plot}
        cells={getUsableSlots(size).map(([x, y]) => {
          const [px, , pz] = slotToPosition(x, y);
          return { key: `${x}-${y}`, x: px, z: pz, plant: plants.find((p) => p.x === x && p.y === y) ?? null };
        })}
      />
      {children}
    </group>
  );
}

// Thảm cỏ phủ mặt đảo (lặp texture theo kích thước, ~2 đơn vị một ô texture)
export const lawnTex = (w, d) => grassGroundTexture(Math.round(w / 2), Math.round(d / 2));

export const MAIN_ZONE = 'main'; // khớp plant.mainZone trong gamification.config.js

// Ô { zone, x, y } -> vị trí 3D trong cảnh
function slotWorldPosition({ zone = MAIN_ZONE, x, y }) {
  if (zone === MAIN_ZONE) return slotToPosition(x, y);
  const z = ZONES.find((item) => item.id === zone);
  const [ox, , oz] = zoneLayout(z, WIDTH, DEPTH).position;
  const [px, py, pz] = zoneSlotToPosition(z, x, y);
  return [ox + px, py, oz + pz];
}

// Điểm (hx, hz) trên mặt đất -> ô { zone, x, y } của khu vườn chính hoặc khu mở rộng, ngoài mọi khu thì null
function worldToSlot(hx, hz) {
  const x = Math.round(hx / SPACING + CENTER_X);
  const y = Math.round(hz / SPACING + CENTER_Z);
  if (x >= 0 && y >= 0 && x < MAX_COLS && y < MAX_ROWS) return { zone: MAIN_ZONE, x, y };
  for (const z of ZONES) {
    const [ox, , oz] = zoneLayout(z, WIDTH, DEPTH).position;
    const zx = Math.round((hx - ox) / SPACING + (z.cols - 1) / 2);
    const zy = Math.round((hz - oz) / SPACING + (z.rows - 1) / 2);
    if (zx >= 0 && zy >= 0 && zx < z.cols && zy < z.rows) return { zone: z.id, x: zx, y: zy };
  }
  return null;
}

// Đổi vị trí con trỏ trên màn hình thành ô trồng { zone, x, y } bằng cách bắn tia xuống mặt đất.
// Đăng ký hàm vào pickRef để trang bên ngoài canvas (kéo thả hạt giống) gọi được.
function SlotPicker({ pickRef }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const ray = new Raycaster();
    const ground = new Plane(new Vector3(0, 1, 0), -PLOT_TOP); // mặt trên ô trồng
    const hit = new Vector3();
    pickRef.current = (clientX, clientY) => {
      const r = gl.domElement.getBoundingClientRect();
      const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(ground, hit)) return null;
      return worldToSlot(hit.x, hit.z);
    };
    return () => {
      pickRef.current = null;
    };
  }, [camera, gl, pickRef]);
  return null;
}

// Lưới ô trống trồng được, chỉ hiện mờ khi đang chọn ô / kéo hạt (bình thường vùng đã mở là thảm cỏ liền)
function SlotGrid({ slots }) {
  if (!slots?.length) return null;
  return (
    <group>
      {slots.map((slot) => {
        const [px, , pz] = slotWorldPosition(slot);
        return (
          <mesh key={`${slot.zone}:${slot.x}-${slot.y}`} position={[px, PLOT_TOP + 0.04, pz]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
            <ringGeometry args={[SPACING * 0.36, SPACING * 0.42, 4, 1]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

// Các ô đã đánh dấu khi gieo hàng loạt: vòng xanh đậm + vòng trong vàng
function SlotMarks({ marks }) {
  if (!marks?.length) return null;
  return (
    <group>
      {marks.map((slot) => {
        const [px, , pz] = slotWorldPosition(slot);
        return (
          <group key={`${slot.zone}:${slot.x}-${slot.y}`} position={[px, PLOT_TOP + 0.05, pz]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
            <mesh>
              <ringGeometry args={[SPACING * 0.3, SPACING * 0.45, 4, 1]} />
              <meshBasicMaterial color="#3ddc6b" transparent opacity={0.9} depthWrite={false} />
            </mesh>
            <mesh>
              <circleGeometry args={[SPACING * 0.3, 4]} />
              <meshBasicMaterial color="#ffe27a" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// Vòng sáng báo ô đang rê hạt giống qua: xanh là trồng được, đỏ là không
// slot.w, slot.h: công trình chiếm nhiều ô thì tô cả vùng w x h (góc trên trái là ô đang rê)
function SlotHighlight({ slot }) {
  if (!slot) return null;
  const w = slot.w ?? 1;
  const h = slot.h ?? 1;
  const [px, , pz] = footprintCenter(slot, w, h);
  const color = slot.ok ? '#3ddc6b' : '#ff5a5a';
  if (w === 1 && h === 1) {
    return (
      <mesh position={[px, PLOT_TOP + 0.06, pz]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[SPACING * 0.3, SPACING * 0.45, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
    );
  }
  return (
    <mesh position={[px, PLOT_TOP + 0.06, pz]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w * SPACING - 0.1, h * SPACING - 0.1]} />
      <meshBasicMaterial color={color} transparent opacity={0.45} depthWrite={false} />
    </mesh>
  );
}

// Tâm vùng w x h ô có góc trên trái ở slot (trung bình vị trí ô đầu và ô cuối)
function footprintCenter(slot, w, h) {
  const a = slotWorldPosition(slot);
  const b = slotWorldPosition({ ...slot, x: slot.x + w - 1, y: slot.y + h - 1 });
  return [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
}

// Một công trình trang trí (nhà, cối xay, ghế...) đặt giữa vùng ô nó chiếm; cánh quạt (userData.spin) quay mỗi khung
function GardenDecor({ decor }) {
  const obj = useMemo(() => {
    const make = DECOR_MODELS[decor.modelKey];
    return make ? make() : null;
  }, [decor.modelKey]);
  const spinners = useMemo(() => {
    const list = [];
    obj?.traverse((o) => o.userData.spin && list.push(o));
    return list;
  }, [obj]);
  useFrame((_, dt) => spinners.forEach((o) => (o.rotation.z += o.userData.spin * dt)));
  if (!obj) return null;
  const [w, h] = footprintOf(decor.modelKey);
  const [px, , pz] = footprintCenter(decor, w, h);
  return <primitive object={obj} position={[px, PLOT_TOP, pz]} />;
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
    } else if (command.type === 'view') {
      // góc tùy ý { theta, phi, radius, target: [x, y, z] } (trang xem trước dùng để chụp ảnh)
      Object.assign(goal, { theta: command.theta, phi: command.phi, radius: command.radius });
      goal.target.set(...command.target);
    } else if (command.type === 'rotate') {
      goal.theta += command.delta;
    } else if (command.type === 'tilt') {
      goal.phi = Math.min(MAX_POLAR, Math.max(0.05, goal.phi + command.delta));
    } else if (command.type === 'zoom') {
      goal.radius = Math.min(150, Math.max(2, goal.radius * command.factor));
    }
    if (command.instant) {
      // nhảy thẳng tới góc nhìn, không chạy hiệu ứng
      controls.target.copy(goal.target);
      camera.position.copy(goal.target).add(new Vector3().setFromSpherical(new Spherical(goal.radius, goal.phi, goal.theta)));
      controls.update();
      goalRef.current = null;
      return;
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
  gridSlots = null, // [{ zone, x, y }] ô trống trồng được, hiện lưới mờ khi đang chọn ô
  onCreated = undefined, // (state R3F) => void, để trang xem trước đo hiệu năng
  marks = null, // [{ zone, x, y }] ô đã chọn khi gieo hàng loạt
  decors = [], // [{ id, modelKey, zone, x, y }] công trình trang trí (góc trên trái của vùng ô)
  controlsEnabled = true, // false: tắt kéo camera (đang gieo hàng loạt / dời cây, kéo chuột dùng để chọn ô)
}) {
  const [ready, setReady] = useState(false); // shader đã biên dịch trước xong, bắt đầu vẽ
  const size = sizeForLevel(level);
  const mainPlants = plants.filter((p) => (p.zone ?? MAIN_ZONE) === MAIN_ZONE);
  const nextLevel = nextExpansion(level)?.level ?? null;
  const controlsRef = useRef();
  // Độ phân giải vẽ tự điều chỉnh: máy yếu (FPS tụt) thì hạ dần về 1x, máy khỏe thì giữ tối đa 1.5x
  const [dpr, setDpr] = useState(1.5);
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
      frameloop={ready ? 'always' : 'never'} // chỉ vẽ khi shader đã biên dịch trước xong (Precompile)
      gl={makeRenderer()}
      shadows
      dpr={Math.min(dpr, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)} // tối đa 1.5x (không vẽ 2x), PerformanceMonitor hạ khi giật
      camera={{ position: [0, 17, 24], fov: 38, far: 2000 }}
      style={{ background: (THEMES[theme] ?? THEMES.spring).sky }}
      onCreated={onCreated}
    >
      <PerformanceMonitor onIncline={() => setDpr((d) => Math.min(1.5, d + 0.25))} onDecline={() => setDpr((d) => Math.max(1, d - 0.25))} flipflops={3} onFallback={() => setDpr(1)} />
      <FloraWind />
      {/* Bóng đổ chỉ vẽ lại khi vườn đổi (trồng/nhổ/tưới/đổi chậu, lên cấp, đổi mùa) */}
      <ShadowOnce deps={[plants, level, theme, decors]} />
      <PresetLights preset="ban-ngay" shadow={{ range: 34, mapSize: 2048, scale: 3.5 }} />
      {/* Mây trôi phía sau và hai bên; không dùng sương mù vì che cây phía trước */}
      <Clouds count={9} area={[-60, 60]} height={[15, 24]} depth={[-48, -20]} scale={[2, 3.5]} color={THEMES[theme].cloud} seed={5} />

      <Island theme={theme} size={size} nextLevel={nextLevel} plants={mainPlants}>
        {mainPlants.map((p) => (
          <Plant key={p.id} kind={p.kind} stage={p.stage} withered={p.withered} dead={p.dead} position={slotToPosition(p.x, p.y)} />
        ))}
      </Island>

      <Zones
        level={level}
        mainW={WIDTH}
        mainD={DEPTH}
        rimColor={THEMES[theme].rim}
        shrub={THEMES[theme].shrub}
        rockColor={THEMES[theme].rock}
        soilColor={THEMES[theme].soil}
        lipColor={THEMES[theme].lip}
        lawnTint={THEMES[theme].lawn}
        plotLook={THEMES[theme].plot}
        wildColor={THEMES[theme].wild}
        plants={plants}
      />


      {decors.map((d) => (
        <GardenDecor key={d.id} decor={d} />
      ))}

      {pickRef && <SlotPicker pickRef={pickRef} />}
      <SlotGrid slots={gridSlots} />
      <SlotMarks marks={marks} />
      <SlotHighlight slot={highlight} />
      <CameraRig command={command} controlsRef={controlsRef} goalRef={goalRef} />
      <OrbitControls
        ref={controlsRef}
        enabled={controlsEnabled}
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
      <Precompile onReady={() => setReady(true)} />
      </Canvas>
  );
}
