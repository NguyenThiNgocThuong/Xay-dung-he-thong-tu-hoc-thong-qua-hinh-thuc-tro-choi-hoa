import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { frame, makeStage, setupRenderer } from './icons.js';
import { HouseVariant, WellVariant, FountainVariant } from '../three/yardLandmarks.jsx';
import { Pumpkin, LeafPile, Snowman, SnowMound } from '../three/yardExtras.jsx';
import { YARD_THEMES, Kennel, Well, Fountain } from '../three/PetScene.jsx';
import { THEMES } from '../three/GardenScene.jsx';
import { Flora } from '../three/sceneKit.jsx';
import { createTree, createShrubs, createLavender, createTulipClump } from '../three/flora.js';

/*
 * Xưởng Icon cảnh (icon-scenes.html): icon cho vật phẩm vốn là component R3F, chụp bằng cùng ánh sáng và góc chụp của
 * Xưởng Icon (makeStage/frame trong icons.js) nên đồng bộ với bộ icon đất sét.
 * - Công trình sân (lm_*): chụp đúng mô hình đặt trên sân thú cưng.
 * - Phong cảnh sân (yard_*): bãi cỏ tròn nhỏ có cây và chi tiết đặc trưng của phong cảnh.
 * - Phong cảnh vườn (theme_*): khối đảo nổi vuông (giống khu vườn) có cây, bụi và chi tiết theo mùa.
 * - Tranh ngang phong cảnh vườn (banner_*): phủ kín thẻ chọn phong cảnh trong khay Trang trí, vẽ cả bầu trời, tỉ lệ 2:1.
 * Xuất: python scripts/export-icons.py (script đọc cả trang này), nhớ thêm khóa vào ICON_IMAGES của data/itemIcons.js.
 */

// Dựng đối tượng flora.js rồi thu phóng cho cao đúng `height`, đặt gốc chạm mặt đất
function Fit({ create, height, position = [0, 0, 0], turn = 0 }) {
  const obj = useMemo(() => {
    const o = create();
    const box = new THREE.Box3().setFromObject(o);
    const s = height / (box.max.y - box.min.y);
    o.scale.multiplyScalar(s);
    o.position.y -= box.min.y * s;
    o.traverse((m) => {
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    const g = new THREE.Group();
    g.add(o);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <primitive object={obj} position={position} rotation={[0, turn, 0]} />;
}

const Bush = ({ look, position, r = 0.42, seed = 3 }) => (
  <Flora
    position={position}
    create={() => createShrubs([{ x: 0, y: r * 0.8, z: 0, rx: r, ry: r * 0.85, rz: r }], { ...look, density: 320, seed })}
  />
);

// Bãi cỏ tròn của phong cảnh sân thú cưng: mặt cỏ theo màu phong cảnh, vành đất
function YardDisc({ look, children }) {
  return (
    <group>
      <mesh position={[0, -0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.72, 1.55, 0.32, 48]} />
        <meshStandardMaterial color={look.soil} roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.03, 0]} receiveShadow>
        <cylinderGeometry args={[1.76, 1.76, 0.08, 48]} />
        <meshStandardMaterial color={look.lawn ?? look.grass} roughness={0.95} />
      </mesh>
      {children}
    </group>
  );
}

// Khối đảo nổi vuông của phong cảnh khu vườn: mặt cỏ/tuyết, vách đất, chóp đá dưới đáy, một luống đất xới
function Island({ t, children }) {
  return (
    <group>
      <mesh position={[0, -0.04, 0]} receiveShadow castShadow>
        <boxGeometry args={[3.2, 0.1, 3.2]} />
        <meshStandardMaterial color={t.top} roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.12, 0]} castShadow>
        <boxGeometry args={[3.24, 0.08, 3.24]} />
        <meshStandardMaterial color={t.lip} roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.42, 0]} castShadow>
        <boxGeometry args={[3.1, 0.55, 3.1]} />
        <meshStandardMaterial color={t.soil} roughness={0.9} />
      </mesh>
      <mesh position={[0, -1.25, 0]} rotation={[Math.PI, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.9, 1.15, 4]} />
        <meshStandardMaterial color={t.rock} roughness={0.9} flatShading />
      </mesh>
      {/* luống đất xới: dấu hiệu đây là khu vườn trồng cây */}
      <group position={[0.62, 0.02, 0.72]}>
        {[-0.3, 0, 0.3].map((x) => (
          <mesh key={x} position={[x, 0.06, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.24, 0.12, 1.1]} />
            <meshStandardMaterial color="#7a4a2a" roughness={1} />
          </mesh>
        ))}
      </group>
      {children}
    </group>
  );
}

// Cụm tinh thể băng của khu vườn mùa đông
function Crystals({ position, color }) {
  return (
    <group position={position}>
      {[
        [0, 0.9, 0, 0],
        [0.22, 0.6, 0.1, 0.35],
        [-0.2, 0.55, 0.12, -0.4],
      ].map(([x, h, z, lean], i) => (
        <mesh key={i} position={[x, h / 2, z]} rotation={[0, i, lean]} castShadow>
          <cylinderGeometry args={[0.02, 0.14, h, 6]} />
          <meshPhysicalMaterial color={color} roughness={0.15} clearcoat={1} emissive={color} emissiveIntensity={0.15} />
        </mesh>
      ))}
    </group>
  );
}

// Món bẹt/rộng (bãi cỏ, đảo, ao) nghiêng về phía camera để thấy mặt trên, và canh khung chặt hơn
const TILT = { lm_house_igloo: 0.25, lm_fountain_birdbath: 0.3 };
const PAD = {};
for (const k of ['yard_sakura', 'yard_autumn', 'yard_winter', 'yard_lilac', 'yard_rainbow', 'theme_autumn', 'theme_winter', 'theme_sakura']) {
  TILT[k] = 0.3;
  PAD[k] = 0.92;
}

const RAINBOW = ['#ff7b8a', '#ffb066', '#ffe066', '#8fe388', '#7fc8f8', '#8f9bff', '#c79be8'];

// Khóa *_kennel/_classic/yard_sakura là mẫu miễn phí (không phải vật phẩm), chỉ dùng cho thẻ chọn trong khay Trang trí
const SCENES = {
  lm_house_kennel: () => <Kennel position={[0, 0, 0]} />,
  lm_well_classic: () => <Well position={[0, 0, 0]} />,
  lm_fountain_classic: () => <Fountain position={[0, 0, 0]} />,
  lm_house_mushroom: () => <HouseVariant variant="mushroom" />,
  lm_house_igloo: () => <HouseVariant variant="igloo" />,
  lm_house_teepee: () => <HouseVariant variant="teepee" />,
  lm_well_stone: () => <WellVariant variant="stone" />,
  lm_well_flower: () => <WellVariant variant="flower" />,
  // ao cá nằm bẹt: nghiêng về phía camera để thấy mặt nước và cá
  lm_fountain_koi: () => (
    <group rotation={[0.55, 0, 0]}>
      <FountainVariant variant="koi" />
    </group>
  ),
  lm_fountain_birdbath: () => <FountainVariant variant="birdbath" />,

  yard_sakura: () => (
    <YardDisc look={YARD_THEMES.sakura}>
      <Fit create={() => createTree('sakuraBig')} height={2.3} position={[-0.45, 0, -0.45]} />
      <Bush look={{ palette: YARD_THEMES.sakura.hedge, core: YARD_THEMES.sakura.hedgeCore, flowers: ['#ffffff', '#ffd6e6'] }} position={[0.85, 0, 0.35]} r={0.36} />
    </YardDisc>
  ),
  yard_autumn: () => (
    <YardDisc look={YARD_THEMES.autumn}>
      <Fit create={() => createTree('maple')} height={2.3} position={[-0.45, 0, -0.45]} />
      <Pumpkin position={[0.75, 0, 0.55]} scale={1.25} turn={0.4} />
      <Pumpkin position={[0.2, 0, 1.05]} scale={0.8} color="#f2a03a" turn={1.2} />
      <LeafPile position={[0.95, 0, -0.55]} seed={3} radius={0.5} />
    </YardDisc>
  ),
  yard_winter: () => (
    <YardDisc look={YARD_THEMES.winter}>
      <Fit create={() => createTree('frost')} height={2.3} position={[-0.5, 0, -0.5]} />
      <Snowman position={[0.65, 0, 0.45]} scale={0.95} turn={-0.3} />
      <SnowMound position={[-0.3, 0, 0.9]} r={0.45} />
    </YardDisc>
  ),
  yard_lilac: () => (
    <YardDisc look={YARD_THEMES.lilac}>
      <Fit create={() => createTree('lilac')} height={2.3} position={[-0.45, 0, -0.5]} />
      {[
        [0.35, 0.95],
        [0.95, 0.4],
        [1.0, -0.35],
        [-0.35, 1.05],
      ].map(([x, z], i) => (
        <Fit key={i} create={() => createLavender()} height={0.75} position={[x, 0, z]} turn={i * 1.7} />
      ))}
    </YardDisc>
  ),
  yard_rainbow: () => (
    <YardDisc look={YARD_THEMES.rainbow}>
      <group position={[0, 0, -1.1]}>
        {RAINBOW.map((c, i) => (
          <mesh key={c}>
            <torusGeometry args={[1.62 - i * 0.13, 0.068, 10, 48, Math.PI]} />
            <meshStandardMaterial color={c} roughness={0.5} />
          </mesh>
        ))}
      </group>
      <Fit create={() => createTree('rainbow')} height={1.9} position={[0.35, 0, 0.15]} />
    </YardDisc>
  ),

  theme_autumn: () => (
    <Island t={THEMES.autumn}>
      <Fit create={() => createTree('maple')} height={2.3} position={[-0.75, 0, -0.7]} />
      <Bush look={THEMES.autumn.shrub} position={[0.75, 0, -0.85]} />
      <Pumpkin position={[-0.75, 0, 0.85]} scale={1.1} />
    </Island>
  ),
  theme_winter: () => (
    <Island t={THEMES.winter}>
      <Fit create={() => createTree('frost')} height={2.3} position={[-0.75, 0, -0.7]} />
      <Crystals position={[0.8, 0, -0.8]} color={THEMES.winter.crystal} />
      <SnowMound position={[-0.75, 0, 0.85]} r={0.45} />
    </Island>
  ),
  theme_sakura: () => (
    <Island t={THEMES.sakura}>
      <Fit create={() => createTree('sakura')} height={2.3} position={[-0.75, 0, -0.7]} />
      <Bush look={THEMES.sakura.shrub} position={[0.75, 0, -0.85]} />
      <Bush look={THEMES.sakura.shrub} position={[-0.8, 0, 0.85]} r={0.32} seed={9} />
    </Island>
  ),
};

// Nền đồi của tranh ngang: gò đất rộng tràn khỏi hai mép khung, thêm hai đồi xa nhạt màu tạo chiều sâu
function Hills({ ground, far }) {
  return (
    <group>
      <mesh position={[0, -3, 0.6]} scale={[7, 3, 4.2]} receiveShadow>
        <sphereGeometry args={[1, 64, 40]} />
        <meshStandardMaterial color={ground} roughness={1} />
      </mesh>
      {[
        [-3.4, -1.5, -4.5, 4],
        [3.2, -1.7, -5, 4.6],
      ].map(([x, y, z, w]) => (
        <mesh key={x} position={[x, y, z]} scale={[w, 2.5, 1.6]}>
          <sphereGeometry args={[1, 48, 32]} />
          <meshStandardMaterial color={far} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

// Hàng rào gỗ thấp phía sau: dấu hiệu chung của khu vườn ở cả bốn mùa
function Fence({ color, snow }) {
  const posts = [-2.4, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.4];
  return (
    <group position={[0, -0.12, -0.75]}>
      {posts.map((x) => (
        <group key={x} position={[x, -x * x * 0.035, 0]}>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.13, 0.62, 0.08]} />
            <meshStandardMaterial color={color} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.6, 0]} scale={[1, 0.6, 0.8]} castShadow>
            <sphereGeometry args={[0.09, 16, 12]} />
            <meshStandardMaterial color={snow ? '#ffffff' : color} roughness={0.8} />
          </mesh>
        </group>
      ))}
      {[0.2, 0.42].map((y) => (
        <mesh key={y} position={[0, y - 0.06, -0.05]} castShadow>
          <boxGeometry args={[5.4, 0.08, 0.05]} />
          <meshStandardMaterial color={color} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

// Cây thông đất sét ba tầng tròn mập: ở cỡ nhỏ rõ dáng hơn createPine nhiều cành mảnh
function ClayPine({ position, height = 1.5, color, snow }) {
  return (
    <group position={position} scale={height / 1.5}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 0.3, 16]} />
        <meshStandardMaterial color="#7a4e30" roughness={0.9} />
      </mesh>
      {[
        [0.5, 0.52, 0.62],
        [0.85, 0.41, 0.55],
        [1.17, 0.29, 0.5],
      ].map(([y, r, h]) => (
        <group key={y} position={[0, y, 0]}>
          <mesh castShadow receiveShadow>
            <coneGeometry args={[r, h, 32]} />
            <meshStandardMaterial color={color} roughness={0.75} />
          </mesh>
          {snow && (
            <mesh position={[0, h * 0.26, 0]}>
              <coneGeometry args={[r * 0.55, h * 0.55, 32]} />
              <meshStandardMaterial color="#ffffff" roughness={0.8} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

// Tranh ngang: sky = [màu trên, màu chân trời], sun = màu mặt trời/trăng
const BANNERS = {
  banner_spring: {
    sky: ['#7cc8f2', '#e6f7e0'],
    sun: '#fffbe0',
    scene: () => (
      <>
        <Hills ground="#5aa83a" far="#7dbb62" />
        <Fence color="#b98350" />
        <ClayPine height={1.85} position={[-1.95, -0.2, -0.2]} color="#3f9a4c" />
        <ClayPine height={1.3} position={[-1.3, -0.1, -0.35]} color="#58b25a" />
        <Bush look={THEMES.spring.shrub} position={[1.95, -0.2, -0.2]} r={0.5} />
        {[
          [-0.75, 0.55, ['#ff6f91', '#ff8fab']],
          [-0.15, 0.8, ['#ffd34d', '#ffe07a']],
          [0.45, 0.5, ['#ff7fb0', '#ffa6c9']],
          [1.05, 0.8, ['#b58cf0', '#c9a8f7']],
        ].map(([x, z, colors], i) => (
          <Fit key={x} create={() => createTulipClump({ colors })} height={0.78} position={[x, -0.06, z]} turn={i * 1.3} />
        ))}
      </>
    ),
  },
  banner_autumn: {
    sky: ['#f29a5c', '#ffe9bf'],
    sun: '#fff2c4',
    scene: () => (
      <>
        <Hills ground="#c08a2c" far="#cf7f40" />
        <Fence color="#9a6236" />
        <Fit create={() => createTree('maple')} height={2.15} position={[-1.45, -0.15, 0]} />
        <Fit create={() => createTree('maple')} height={1.5} position={[1.95, -0.2, -0.5]} turn={2} />
        <LeafPile position={[-0.35, -0.02, 0.7]} seed={3} radius={0.42} />
        <Pumpkin position={[0.5, 0, 0.65]} scale={0.95} turn={0.4} />
        <Pumpkin position={[0.98, -0.03, 0.85]} scale={0.62} color="#f2a03a" turn={1.2} />
      </>
    ),
  },
  banner_winter: {
    sky: ['#5b93d6', '#dceefb'],
    sun: '#ffffff',
    snow: true,
    scene: () => (
      <>
        <Hills ground="#dcecf8" far="#93bcdf" />
        <Fence color="#8d6b52" snow />
        <Fit create={() => createTree('frost')} height={2.1} position={[-1.45, -0.15, 0]} />
        <ClayPine height={1.65} position={[1.95, -0.2, -0.2]} color="#3d8f7c" snow />
        <Crystals position={[1.35, -0.08, 0.4]} color={THEMES.winter.crystal} />
        <Snowman position={[0.35, -0.03, 0.5]} scale={0.68} turn={-0.15} />
        <SnowMound position={[-0.5, -0.04, 0.9]} r={0.36} />
      </>
    ),
  },
  banner_sakura: {
    sky: ['#f9a9c8', '#fff3f7'],
    sun: '#ffffff',
    scene: () => (
      <>
        <Hills ground="#74b552" far="#e58fb0" />
        <Fence color="#fff4ee" />
        <Fit create={() => createTree('sakura')} height={2.15} position={[-1.25, -0.12, 0.1]} />
        <Fit create={() => createTree('sakura')} height={1.6} position={[1.85, -0.2, -0.4]} turn={2} />
        <Bush look={THEMES.sakura.shrub} position={[0.35, -0.04, 0.55]} r={0.36} />
        <Bush look={THEMES.sakura.shrub} position={[0.98, -0.06, 0.75]} r={0.27} seed={9} />
      </>
    ),
  },
};
for (const [k, b] of Object.entries(BANNERS)) SCENES[k] = b.scene;

const WIDE = [640, 320];
// Chụp tranh ngang: camera thấp nhìn vào vườn, bầu trời tô bằng canvas 2D phía sau cảnh
function shootBanner({ gl, scene }, { sky, sun, snow }) {
  const [w, h] = WIDE;
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50);
  cam.position.set(0, 1.15, 6.6);
  cam.lookAt(0, 0.68, 0);
  const { key } = stage;
  key.position.set(-3, 5, 5);
  key.target.position.set(0, 0, 0);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 16 });
  key.shadow.camera.updateProjectionMatrix();
  key.target.updateMatrixWorld();
  const exposure = gl.toneMappingExposure;
  gl.toneMappingExposure = exposure * 0.82; // cảnh nhiều mặt sáng, giảm phơi sáng cho màu đậm
  gl.setPixelRatio(1);
  gl.setSize(w * 2, h * 2, false);
  gl.render(scene, cam);
  gl.toneMappingExposure = exposure;

  const c = document.createElement('canvas');
  [c.width, c.height] = WIDE;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, h * 0.75);
  bg.addColorStop(0, sky[0]);
  bg.addColorStop(1, sky[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(w * 0.66, h * 0.24, h * 0.09, w * 0.66, h * 0.24, h * 0.4);
  glow.addColorStop(0, sun);
  glow.addColorStop(0.02, `${sun}77`);
  glow.addColorStop(1, `${sun}00`);
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(gl.domElement, 0, 0, w, h);
  if (snow) {
    g.fillStyle = '#ffffffdd';
    for (let i = 0; i < 34; i += 1) {
      g.beginPath();
      g.arc((i * 0.618034 * w) % w, ((i * 0.754878) % 1) * h * 0.8, 2 + (i % 3), 0, 7);
      g.fill();
    }
  }
  return { wide: c.toDataURL('image/webp', 0.9) };
}

let stage = null;
// Ánh sáng/cảnh của Xưởng Icon chuyển sang scene của R3F; camera chụp là camera của makeStage
function onCreated({ gl, scene }) {
  setupRenderer(gl);
  gl.setClearColor(0x000000, 0);
  const S = makeStage(gl);
  for (const c of [...S.scene.children]) scene.add(c);
  scene.environment = S.scene.environment;
  scene.environmentIntensity = S.scene.environmentIntensity;
  stage = S;
}

// Chờ hai khung hình cho cây cỏ dựng xong, canh khung, vẽ một lần rồi thu nhỏ ra 128/256
function Shooter({ name, onShot }) {
  const { gl, scene } = useThree();
  const ref = useRef();
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        if (BANNERS[name]) {
          onShot(shootBanner({ gl, scene }, BANNERS[name]));
          return;
        }
        const cam = stage.camera;
        frame(cam, ref.current, PAD[name] ?? 1.08);
        gl.render(scene, cam);
        const urls = {};
        for (const size of [128, 256]) {
          const c = document.createElement('canvas');
          c.width = c.height = size;
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(gl.domElement, 0, 0, size, size);
          urls[size] = c.toDataURL('image/webp', 0.92);
        }
        onShot(urls);
      });
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <group ref={ref}>
      <group rotation={[TILT[name] ?? 0, 0, 0]}>{SCENES[name]()}</group>
    </group>
  );
}

const params = new URLSearchParams(location.search);
const only = params.get('only')?.split(',');
const NAMES = Object.keys(SCENES).filter((n) => !only || only.includes(n));

function App() {
  const [i, setI] = useState(0);
  const out = useRef({});
  const name = NAMES[i];
  const onShot = (urls) => {
    for (const [size, url] of Object.entries(urls)) out.current[`${name}@${size}`] = url;
    const fig = document.createElement('figure');
    fig.innerHTML = `<img src="${urls.wide ?? urls[256]}" alt=""><figcaption>${name}</figcaption>`;
    document.getElementById('grid').appendChild(fig);
    if (i + 1 >= NAMES.length) {
      document.getElementById('out').textContent = JSON.stringify(out.current);
      document.title = `EXPORTED ${Object.keys(out.current).length}`;
    }
    setI(i + 1);
  };
  if (!name) return null;
  return (
    <Canvas frameloop="never" shadows dpr={1} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} onCreated={onCreated}>
      <Shooter key={name} name={name} onShot={onShot} />
    </Canvas>
  );
}

// ?list=1: chỉ ghi danh sách khóa (script xuất chụp từng khóa một lần chạy Chrome, vì chụp liền nhiều cảnh dưới
// --virtual-time-budget của Chrome headless bị dừng giữa chừng)
if (params.has('list')) {
  document.getElementById('out').textContent = JSON.stringify(NAMES);
  document.title = 'LIST';
} else createRoot(document.getElementById('stage')).render(<App />);
