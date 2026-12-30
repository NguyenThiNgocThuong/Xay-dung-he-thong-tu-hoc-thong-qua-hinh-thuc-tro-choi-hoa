import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import Pet from './Pet.jsx';
import { Clouds, FallingPetals, Flora, FloraWind, Meadow } from './sceneKit.jsx';
import PresetLights from './lightPresets.jsx';
import { ShadowOnce } from './islandKit.jsx';
import { canvasTex, pawPlateTex, plankTex, shingleTex } from './textures.js';
import { createHydrangea, createShrubs, createTree, createTulip, grassGroundTexture, grassMaterial, grassTuftGeometry, seeded } from './flora.js';
import { makeRenderer } from './renderer.js';
import { Precompile } from './sceneKit.jsx';
import { bloomModel } from './Plant.jsx';
import { DECOR_MODELS } from './gardenDecor.js';
import YardExtras from './yardExtras.jsx';
import { FountainVariant, HouseVariant, WellVariant } from './yardLandmarks.jsx';

// Phong cảnh sân (khóa khớp pet.yard.themes trong gamification.config.js; anh đào miễn phí, còn lại mua bằng xu):
// đổi loại cây quanh sân, màu thảm cỏ, bụi rào, cánh hoa rơi và bầu trời. Chuồng, đài phun nước, bồn hoa giữ nguyên.
export const YARD_THEMES = {
  sakura: {
    label: 'Anh đào',
    fall: { colors: ['#f9b8cc', '#ffd1dc', '#ffffff'], count: 80, size: 1 },
    tint: { color: '#ffe6ef', intensity: 0.15 },
    butterflies: ['#ffffff', '#ffd6e6', '#fff3a8'],
    desc: 'Anh đào hồng, bướm trắng bay',
    art: ['🌸', '🌸', '🌷'],
    tree: 'sakuraBig',
    sky: 'linear-gradient(#ffe1ec 0%, #eaf7ef 55%, #cdeedb 100%)',
    lawn: null,
    soil: '#9a7a62',
    grass: '#86c96c',
    flowers: undefined, // cúc dại mặc định
    hedge: ['#3f8f4a', '#4f9f55', '#2f7a3c', '#5aae5f', '#468f4f'],
    hedgeCore: '#2c6634',
    cloud: '#fff7fa',
  },
  autumn: {
    label: 'Mùa thu',
    fall: { colors: ['#e8572a', '#f07a2e', '#f2a03a', '#c9341c', '#f5b742'], count: 90, size: 1.7 }, // lá phong rơi
    tint: { color: '#ffb070', intensity: 0.3 },
    butterflies: ['#f2a03a', '#e8762e'],
    desc: 'Lá phong rơi, bí ngô, đống lá',
    art: ['🍁', '🎃', '🍂'],
    tree: 'maple',
    sky: 'linear-gradient(#f9c993 0%, #f6e2c4 55%, #e6c99a 100%)',
    lawn: '#c9a25a', // nền trơn (texture cỏ xanh nhuộm không ra vàng), cỏ 3D phủ lên
    soil: '#8a5a32',
    grass: '#c9a24a',
    flowers: ['#e86a3a', '#f2c046', '#fff1d6'],
    hedge: ['#e8783a', '#d95f26', '#f2a03a', '#c9481c', '#e9b54a'],
    hedgeCore: '#8a3f1a',
    cloud: '#fff1e4',
  },
  winter: {
    label: 'Sân tuyết',
    fall: { colors: ['#ffffff'], count: 320, size: 0.95, snow: true }, // tuyết rơi khắp sân
    tint: { color: '#bcd8ff', intensity: 0.3 },
    butterflies: [],
    desc: 'Tuyết rơi, người tuyết, cây sương',
    art: ['❄️', '⛄', '❄️'],
    tree: 'frost',
    sky: 'linear-gradient(#cfe4f7 0%, #eef6fc 55%, #dfeaf3 100%)',
    lawn: '#eef4f9', // tuyết phủ
    soil: '#8193a8',
    grass: '#e6f1f8',
    flowers: [],
    hedge: ['#dfeef7', '#c9e0ee', '#eef7fc', '#b9d6ea', '#d3e8f4'],
    hedgeCore: '#8fb3cc',
    cloud: '#ffffff',
  },
  lilac: {
    label: 'Hoa tím',
    fall: { colors: ['#c9a6f2', '#b48ce8', '#e0c8ff'], count: 80, size: 1 },
    tint: { color: '#d8bcff', intensity: 0.22 },
    butterflies: ['#b48ce8', '#ffffff', '#e0c8ff', '#9fa8ff'],
    desc: 'Luống oải hương, bướm tím',
    art: ['🦋', '🪻', '💜'],
    tree: 'lilac',
    sky: 'linear-gradient(#eadcff 0%, #f5effc 55%, #dcd2f3 100%)',
    lawn: null,
    soil: '#8a6a7a',
    grass: '#8fc97a',
    flowers: ['#c6a2f0', '#e0c8ff', '#ffffff', '#b48ce8'],
    hedge: ['#5f9f55', '#4f8f4a', '#6aae5f', '#b48ce8', '#c9a6f2'],
    hedgeCore: '#3f6f3a',
    cloud: '#fbf7ff',
  },
  rainbow: {
    label: 'Cầu vồng',
    fall: { colors: ['#ff8fa3', '#ffb86b', '#ffe66b', '#8fe388', '#7fc8f8', '#9fa8ff', '#d39ddb'], count: 100, size: 1.1 },
    tint: { color: '#fff0f6', intensity: 0.2 },
    butterflies: ['#ff8fa3', '#ffe66b', '#7fc8f8', '#8fe388', '#d39ddb'],
    desc: 'Cầu vồng, cây hoa bảy sắc',
    art: ['🌈', '🦋', '🌸'],
    tree: 'rainbow',
    sky: 'linear-gradient(#ffd6e8 0%, #fff4c7 35%, #d4f5e0 65%, #cfe4ff 100%)',
    lawn: null,
    soil: '#a07890',
    grass: '#86cf78',
    flowers: ['#ff8fa3', '#ffe66b', '#7fc8f8', '#d39ddb', '#8fe388'],
    hedge: ['#5fae52', '#4f9f4a', '#ff9ec0', '#9fa8ff', '#ffe66b'],
    hedgeCore: '#3f7f3a',
    cloud: '#ffffff',
  },
};
export const DEFAULT_YARD = 'sakura';
// Đồ trang trí sân mua bằng xu (decor_garden_*) dùng mô hình công trình vườn; món 2 x 2 ô thu nhỏ cho vừa chỗ đặt
const YARD_DECOR_SCALE = { garden_mushroom_house: 0.62, garden_windmill: 0.58 };

// Sân nhà của thú cưng, theo phong cách pastel; cây anh đào, bụi cây, hoa, cỏ dựng chân thật bằng flora.js: chuồng gỗ nhỏ mái ngói hồng, cây anh đào, đường lát đá,
// đài phun nước, bồn hoa, giếng nước và hàng rào cây xanh ngọc; mây trôi, cỏ hoa rải trên sân, cánh hoa anh đào rơi.
// Khối tròn (tán cây, bụi, đài nước) tô mượt; mái giếng giữ mặt phẳng (flat) cho rõ cạnh.
function Mat({ color, flat = false, ...rest }) {
  return <meshStandardMaterial color={color} flatShading={flat} roughness={0.85} {...rest} />;
}

// Cây anh đào thật: thân cành phân nhánh có vân vỏ, tán hàng nghìn bông hoa năm cánh (flora.js), phóng to cho sân
function Sakura({ position, scale = 1, kind = 'sakuraBig' }) {
  return <Flora deps={[kind]} create={() => createTree(kind)} position={position} scale={scale * 3.6} rotation={[0, position[0] * 1.7, 0]} />;
}

// Chuồng nhỏ của thú cưng: chuồng gỗ sơn kem trên bệ gỗ, mái hai mái lợp ngói hồng có nóc gỗ, cửa vòm viền trắng
// (bên trong tối, có nệm hồng), biển tên hình dấu chân trên cửa, cửa sổ tròn hai bên hông; trước cửa có bát thức ăn và
// khúc xương đồ chơi; hai bụi lá nhỏ ôm hai góc sau.
const K = { W: 2.3, D: 1.9, H: 1.25, R: 0.85 }; // rộng, sâu, cao tường, cao mái (tính từ đỉnh tường)
const ARCH = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-0.42, 0);
  sh.lineTo(-0.42, 0.52);
  sh.absarc(0, 0.52, 0.42, Math.PI, 0, true);
  sh.lineTo(0.42, 0);
  sh.lineTo(-0.42, 0);
  return sh;
})();
const ARCH_FRAME = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-0.53, 0);
  sh.lineTo(-0.53, 0.52);
  sh.absarc(0, 0.52, 0.53, Math.PI, 0, true);
  sh.lineTo(0.53, 0);
  sh.lineTo(-0.53, 0);
  return sh;
})();
const GABLE = new THREE.Shape([new THREE.Vector2(-K.W / 2, 0), new THREE.Vector2(K.W / 2, 0), new THREE.Vector2(0, K.R)]);
const BOWL_PROFILE = [
  [0, 0],
  [0.2, 0],
  [0.24, 0.02],
  [0.27, 0.13],
  [0.25, 0.14],
  [0.21, 0.04],
  [0, 0.04],
].map(([x, y]) => new THREE.Vector2(x, y));
const KIBBLE = Array.from({ length: 14 }, (_, i) => {
  const a = i * 2.4;
  const r = 0.04 + (i % 5) * 0.03;
  return [Math.cos(a) * r, 0.08 + (i % 3) * 0.015, Math.sin(a) * r];
});
const KENNEL_LEAVES = ['#4f9f5a', '#5fb062', '#3f8f48', '#6cbc6a'];

export function Kennel({ position, scale = 1 }) {
  const wood = plankTex();
  const roofTex = useMemo(() => {
    const t = shingleTex('#f08fb0', 'kennel').clone();
    t.repeat.set(2, 1.4);
    t.needsUpdate = true;
    return t;
  }, []);
  const slope = Math.atan2(K.R, K.W / 2);
  const slab = Math.hypot(K.W / 2, K.R) + 0.28;
  const base = 0.16; // cao bệ
  const top = base + K.H;
  return (
    <group position={position} scale={scale}>
      {/* bệ gỗ sẫm và hai thanh đà */}
      <mesh castShadow receiveShadow position={[0, base / 2, 0]}>
        <boxGeometry args={[K.W + 0.3, base, K.D + 0.3]} />
        <meshStandardMaterial map={wood} color="#b98a63" roughness={0.9} />
      </mesh>
      {/* thân chuồng: ván dọc sơn kem */}
      <mesh castShadow receiveShadow position={[0, base + K.H / 2, 0]}>
        <boxGeometry args={[K.W, K.H, K.D]} />
        <meshStandardMaterial map={wood} color="#fff1dc" roughness={0.85} />
      </mesh>
      {/* nẹp góc trắng */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} castShadow position={[sx * (K.W / 2), base + K.H / 2, sz * (K.D / 2)]}>
            <boxGeometry args={[0.1, K.H + 0.02, 0.1]} />
            <Mat color="#fff8ef" />
          </mesh>
        )),
      )}
      {/* đầu hồi tam giác trước và sau */}
      {[1, -1].map((sz) => (
        <mesh key={sz} castShadow position={[0, top, sz * (K.D / 2)]} rotation={[0, sz > 0 ? 0 : Math.PI, 0]}>
          <shapeGeometry args={[GABLE]} />
          <meshStandardMaterial map={wood} color="#fff1dc" side={THREE.DoubleSide} roughness={0.85} />
        </mesh>
      ))}
      {/* hai mái ngói hồng, nhô ra trước/sau và hai bên */}
      {[1, -1].map((sx) => (
        <mesh
          key={sx}
          castShadow
          receiveShadow
          position={[sx * (K.W / 4 + 0.04), top + K.R / 2 + 0.06, 0]}
          rotation={[0, 0, -sx * slope]}
        >
          <boxGeometry args={[slab, 0.09, K.D + 0.5]} />
          <meshStandardMaterial map={roofTex} roughness={0.6} />
        </mesh>
      ))}
      {/* nóc mái và hai đầu nóc bo tròn */}
      <mesh castShadow position={[0, top + K.R + 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, K.D + 0.56, 12]} />
        <meshStandardMaterial map={wood} color="#c98a5f" roughness={0.8} />
      </mesh>
      {[1, -1].map((sz) => (
        <mesh key={sz} position={[0, top + K.R + 0.1, sz * (K.D / 2 + 0.28)]}>
          <sphereGeometry args={[0.09, 16, 12]} />
          <Mat color="#f6c9d8" />
        </mesh>
      ))}
      {/* cửa vòm: viền trắng, lòng cửa tối, nệm hồng bên trong */}
      <group position={[0, base, K.D / 2 + 0.005]}>
        <mesh position={[0, 0, 0.004]}>
          <shapeGeometry args={[ARCH_FRAME]} />
          <Mat color="#fffaf2" />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <shapeGeometry args={[ARCH]} />
          <meshStandardMaterial color="#4a3428" roughness={1} />
        </mesh>
        <mesh position={[0, 0.07, 0.02]} scale={[1, 0.45, 0.5]}>
          <sphereGeometry args={[0.33, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Mat color="#f7a8c2" />
        </mesh>
      </group>
      {/* biển tên dấu chân trên cửa */}
      <mesh position={[0, top + 0.26, K.D / 2 + 0.03]}>
        <planeGeometry args={[0.62, 0.31]} />
        <meshStandardMaterial map={pawPlateTex()} roughness={0.7} transparent />
      </mesh>
      {/* cửa sổ tròn hai bên hông */}
      {[1, -1].map((sx) => (
        <group key={sx} position={[sx * (K.W / 2 + 0.005), base + K.H * 0.6, -0.1]} rotation={[0, sx * (Math.PI / 2), 0]}>
          <mesh>
            <circleGeometry args={[0.26, 32]} />
            <Mat color="#fffaf2" />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <circleGeometry args={[0.19, 32]} />
            <meshPhysicalMaterial color="#bfe6f2" roughness={0.1} clearcoat={1} />
          </mesh>
          {[0, Math.PI / 2].map((rz) => (
            <mesh key={rz} position={[0, 0, 0.02]} rotation={[0, 0, rz]}>
              <boxGeometry args={[0.38, 0.03, 0.02]} />
              <Mat color="#fffaf2" />
            </mesh>
          ))}
        </group>
      ))}
      {/* bát thức ăn hồng đầy hạt */}
      <group position={[0.95, 0, K.D / 2 + 0.55]}>
        <mesh castShadow receiveShadow>
          <latheGeometry args={[BOWL_PROFILE, 32]} />
          <meshPhysicalMaterial color="#f28aac" roughness={0.35} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        {KIBBLE.map(([x, y, z], i) => (
          <mesh key={i} position={[x, y, z]}>
            <dodecahedronGeometry args={[0.035, 0]} />
            <Mat color={i % 2 ? '#a86a3a' : '#c98a4a'} />
          </mesh>
        ))}
      </group>
      {/* khúc xương đồ chơi */}
      <group position={[-0.9, 0.07, K.D / 2 + 0.6]} rotation={[0, 0.6, 0]}>
        <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.045, 0.42, 12]} />
          <Mat color="#fff8ee" />
        </mesh>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} castShadow position={[sx * 0.21, 0, sz * 0.05]}>
              <sphereGeometry args={[0.065, 16, 12]} />
              <Mat color="#fff8ee" />
            </mesh>
          )),
        )}
      </group>
      {/* hai bụi lá nhỏ ôm hai góc sau chuồng */}
      <Flora
        create={() =>
          createShrubs(
            [
              { x: -K.W / 2 - 0.25, y: 0.35, z: -K.D / 2 + 0.2, rx: 0.5, ry: 0.42, rz: 0.5 },
              { x: K.W / 2 + 0.25, y: 0.3, z: -K.D / 2 + 0.1, rx: 0.44, ry: 0.36, rz: 0.44 },
            ],
            { palette: KENNEL_LEAVES, core: '#2c6634', density: 420, seed: 41, flowers: ['#ffffff', '#ffd6e6'] },
          )
        }
      />
    </group>
  );
}

export function Well({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.8, 0.9, 0.8, 28]} />
        <Mat color="#efdcc0" />
      </mesh>
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.05, 28]} />
        <meshPhysicalMaterial color="#8fd8ea" roughness={0.08} clearcoat={1} />
      </mesh>
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} castShadow position={[x, 1.3, 0]}>
          <boxGeometry args={[0.1, 1.3, 0.1]} />
          <Mat color="#8a5a44" />
        </mesh>
      ))}
      <mesh castShadow position={[0, 2.2, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.2, 1, 0.9]}>
        <coneGeometry args={[1.0, 0.8, 4]} />
        <Mat flat color="#e5668a" />
      </mesh>
    </group>
  );
}

// Đài phun nước pastel ba tầng trên bậc đá kem: bể tròn thành cong có khía như vỏ sò, miệng bể bo tròn màu kem; đáy bể rải sỏi nhìn
// xuyên qua mặt nước gợn sóng; lá súng nổi có hoa hồng; cột giữa có rãnh dọc; bát tầng giữa tràn nước thành màn chảy
// xuống bể; bát nhỏ trên cùng có tia nước phun lên rơi lại. Hình dáng dựng bằng LatheGeometry (xoay một đường viền).
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// Thành bể ngoài: phình giữa, khía dọc như vỏ sò (12 múi)
const BASIN_WALL = (() => {
  const g = lathe(
    [
      [1.18, 0],
      [1.34, 0.04],
      [1.42, 0.16],
      [1.42, 0.32],
      [1.36, 0.44],
      [1.3, 0.5],
    ],
    96,
  );
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const y = p.getY(i);
    const k = 1 + 0.035 * Math.cos(Math.atan2(z, x) * 12) * Math.sin((y / 0.5) * Math.PI);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
})();
// Lòng bể (thành trong + đáy), nhìn thấy qua mặt nước
const BASIN_INNER = lathe([
  [0, 0.12],
  [1.0, 0.12],
  [1.12, 0.2],
  [1.16, 0.5],
]);
// Cột giữa có 10 rãnh dọc, thắt ở giữa
const COLUMN = (() => {
  const g = lathe(
    [
      [0.3, 0],
      [0.3, 0.08],
      [0.22, 0.14],
      [0.17, 0.4],
      [0.15, 0.62],
      [0.19, 0.82],
      [0.26, 0.9],
    ],
    80,
  );
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const y = p.getY(i);
    if (y < 0.14 || y > 0.82) continue;
    const k = 1 - 0.07 * Math.max(0, Math.cos(Math.atan2(z, x) * 10)) ** 2;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
})();
// Bát tầng giữa (mặt ngoài cong, mép hơi loe) và bát nhỏ trên cùng
const BOWL_MID = lathe([
  [0.12, 0],
  [0.36, 0.04],
  [0.56, 0.14],
  [0.66, 0.26],
  [0.62, 0.28],
  [0.5, 0.2],
  [0, 0.2],
]);
const BOWL_TOP = lathe([
  [0.08, 0],
  [0.2, 0.03],
  [0.3, 0.1],
  [0.34, 0.17],
  [0.3, 0.18],
  [0, 0.13],
]);
const FINIAL = lathe([
  [0, 0],
  [0.09, 0],
  [0.06, 0.08],
  [0.1, 0.16],
  [0.06, 0.26],
  [0.03, 0.3],
  [0, 0.32],
]);
// Mặt nước bể: vòng tròn chia nhiều vòng đồng tâm để gợn sóng theo đỉnh
const POOL_R = 1.16;
const PEBBLES = Array.from({ length: 34 }, (_, i) => {
  const a = i * 2.39996;
  const r = 0.4 + ((i * 37) % 60) / 100;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.05 + ((i * 13) % 5) * 0.012, c: ['#e9e1d2', '#c9d6d8', '#f2c9d4', '#d8cdb8'][i % 4] };
});
const LILIES = [
  [0.82, 0.3, 0.2, true],
  [-0.7, 0.55, 0.17, false],
  [-0.45, -0.8, 0.19, true],
  [0.55, -0.72, 0.15, false],
];

export function Fountain({ position }) {
  return (
    <group position={position}>
      {/* bậc đá thấp quanh chân bể */}
      <mesh receiveShadow position={[0, 0.04, 0]}>
        <cylinderGeometry args={[1.62, 1.68, 0.08, 72]} />
        <meshStandardMaterial color="#f6e3cf" roughness={0.9} />
      </mesh>
      <mesh receiveShadow position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.62, 0.04, 8, 96]} />
        <meshStandardMaterial color="#efd4bd" roughness={0.9} />
      </mesh>
      <mesh castShadow receiveShadow geometry={BASIN_WALL} position={[0, 0.06, 0]}>
        <meshPhysicalMaterial color="#86d9dc" roughness={0.45} clearcoat={0.5} clearcoatRoughness={0.3} />
      </mesh>
      <mesh receiveShadow geometry={BASIN_INNER} position={[0, 0.06, 0]}>
        <meshStandardMaterial color="#5fbccb" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* miệng bể bo tròn màu kem */}
      <mesh castShadow receiveShadow position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.23, 0.085, 16, 96]} />
        <meshPhysicalMaterial color="#fbf3e6" roughness={0.4} clearcoat={0.6} />
      </mesh>
      {/* sỏi màu dưới đáy bể */}
      {PEBBLES.map(({ x, z, s, c }, i) => (
        <mesh key={i} position={[x, 0.19, z]} scale={[1, 0.55, 1]} rotation={[0, i, 0]}>
          <dodecahedronGeometry args={[s, 1]} />
          <meshStandardMaterial color={c} roughness={0.6} />
        </mesh>
      ))}
      <mesh castShadow geometry={COLUMN} position={[0, 0.18, 0]}>
        <meshPhysicalMaterial color="#fbf3e6" roughness={0.45} clearcoat={0.5} />
      </mesh>
      <group position={[0, 1.06, 0]}>
        <mesh castShadow receiveShadow geometry={BOWL_MID}>
          <meshPhysicalMaterial color="#86d9dc" roughness={0.4} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.64, 0.035, 10, 64]} />
          <meshPhysicalMaterial color="#fbf3e6" roughness={0.4} clearcoat={0.6} />
        </mesh>
        {/* trụ nhỏ đỡ bát trên */}
        <mesh castShadow position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.07, 0.1, 0.44, 16]} />
          <meshPhysicalMaterial color="#fbf3e6" roughness={0.45} clearcoat={0.5} />
        </mesh>
        <group position={[0, 0.62, 0]}>
          <mesh castShadow geometry={BOWL_TOP}>
            <meshPhysicalMaterial color="#f6b9cc" roughness={0.4} clearcoat={0.6} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={FINIAL} position={[0, 0.1, 0]}>
            <meshPhysicalMaterial color="#fbf3e6" roughness={0.4} clearcoat={0.6} />
          </mesh>
        </group>
      </group>
      <FountainWater />
    </group>
  );
}

// Texture màn nước tràn: sọc dọc sáng tối mờ dần, lặp theo chiều dọc để trượt xuống
function streakTex() {
  return canvasTex('water-streak', 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let seed = 9;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) {
      const x = r() * w;
      const y = r() * h;
      const len = 20 + r() * 60;
      const gr = g.createLinearGradient(0, y, 0, y + len);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, `rgba(255,255,255,${0.35 + r() * 0.5})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      for (const dy of [-h, 0, h]) g.fillRect(x, y + dy, 1.5 + r() * 2.5, len);
    }
  });
}

// Nước: mặt bể gợn sóng (dịch đỉnh mỗi khung hình), màn nước tràn từ bát giữa xuống bể, tia nước trên đỉnh phun lên rơi
// lại bát trên, giọt bắn ở chân màn nước, vòng gợn loang ra, lá súng dập dềnh
const SPOUT = 18; // số giọt của tia nước trên đỉnh
const SPLASH = 24; // số giọt bắn lên ở chân màn nước
function FountainWater() {
  const pool = useRef();
  const mid = useRef();
  const curtain = useRef();
  const spout = useRef();
  const splash = useRef();
  const ripples = useRef([]);
  const lilies = useRef([]);
  const poolGeo = useMemo(() => new THREE.RingGeometry(0.28, POOL_R, 96, 14).rotateX(-Math.PI / 2), []);
  const midGeo = useMemo(() => new THREE.CircleGeometry(0.6, 48).rotateX(-Math.PI / 2), []);
  const curtainTex = useMemo(() => {
    const t = streakTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 1);
    t.needsUpdate = true;
    return t;
  }, []);
  useEffect(
    () => () => {
      poolGeo.dispose();
      midGeo.dispose();
      curtainTex.dispose();
    },
    [poolGeo, midGeo, curtainTex],
  );
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // gợn sóng mặt bể: sóng tròn lan ra từ chân màn nước + gợn ngẫu nhiên nhỏ
    const p = poolGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const d = Math.hypot(x, z);
      const fade = Math.min(1, (POOL_R - d) * 6);
      p.setY(i, (Math.sin(d * 14 - t * 4.2) * 0.012 * Math.exp(-(d - 0.62) * 1.4) + Math.sin(x * 6 + t * 1.3) * Math.cos(z * 5 - t * 1.1) * 0.005) * fade);
    }
    p.needsUpdate = true;
    poolGeo.computeVertexNormals();
    if (curtain.current) curtainTex.offset.y = (t * 1.6) % 1;
    if (mid.current) mid.current.position.y = 1.31 + Math.sin(t * 6) * 0.004;
    // tia nước đỉnh: giọt bay lên rồi rơi xuống bát trên theo vòng nhỏ
    const sp = spout.current;
    if (sp) {
      for (let i = 0; i < SPOUT; i++) {
        const k = (t * 0.9 + i / SPOUT) % 1;
        const a = i * 2.39996;
        const r = 0.24 * k;
        tmp.p.set(Math.cos(a) * r, 2.12 + 0.55 * k - 0.72 * k * k, Math.sin(a) * r);
        tmp.s.setScalar(0.028 * (1 - k * 0.4));
        sp.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
      }
      sp.instanceMatrix.needsUpdate = true;
    }
    // giọt bắn ở chân màn nước
    const spl = splash.current;
    if (spl) {
      for (let i = 0; i < SPLASH; i++) {
        const k = (t * 1.4 + (i * 7) / SPLASH) % 1;
        const a = (i / SPLASH) * Math.PI * 2 + Math.floor(t * 1.4 + (i * 7) / SPLASH) * 1.7;
        const r = 0.66 + 0.22 * k;
        tmp.p.set(Math.cos(a) * r, 0.55 + 0.16 * k - 0.22 * k * k, Math.sin(a) * r);
        tmp.s.setScalar(0.022 * (1 - k));
        spl.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
      }
      spl.instanceMatrix.needsUpdate = true;
    }
    ripples.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.4 + i / 3) % 1;
      const sc = 0.66 + k * 0.48;
      m.scale.set(sc, sc, sc);
      m.material.opacity = 0.45 * (1 - k);
    });
    lilies.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = 0.55 + Math.sin(t * 1.3 + i * 1.7) * 0.008;
      g.rotation.y = LILIES[i][0] + Math.sin(t * 0.3 + i) * 0.25;
    });
  });

  return (
    <group>
      {/* mặt nước bể: trong, phản chiếu, nhìn thấy sỏi đáy */}
      <mesh ref={pool} geometry={poolGeo} position={[0, 0.54, 0]} receiveShadow>
        <meshPhysicalMaterial color="#8fe0ea" roughness={0.04} metalness={0} clearcoat={1} clearcoatRoughness={0.02} transparent opacity={0.72} />
      </mesh>
      {/* mặt nước bát giữa */}
      <mesh ref={mid} geometry={midGeo} position={[0, 1.31, 0]}>
        <meshPhysicalMaterial color="#aef0f4" roughness={0.04} clearcoat={1} transparent opacity={0.85} />
      </mesh>
      {/* màn nước tràn từ mép bát giữa xuống bể */}
      <mesh ref={curtain} position={[0, 0.94, 0]}>
        <cylinderGeometry args={[0.66, 0.68, 0.74, 64, 1, true]} />
        <meshStandardMaterial
          color="#d9fbff"
          map={curtainTex}
          alphaMap={curtainTex}
          transparent
          opacity={0.9}
          depthWrite={false}
          side={THREE.DoubleSide}
          roughness={0.1}
        />
      </mesh>
      <instancedMesh ref={spout} args={[undefined, undefined, SPOUT]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshPhysicalMaterial color="#e2fbff" roughness={0.05} clearcoat={1} transparent opacity={0.9} />
      </instancedMesh>
      <instancedMesh ref={splash} args={[undefined, undefined, SPLASH]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.05} clearcoat={1} transparent opacity={0.85} />
      </instancedMesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => (ripples.current[i] = m)} position={[0, 0.565, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.0, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
      {/* lá súng nổi, có lá mang hoa hồng nhỏ */}
      {LILIES.map(([x, z, r, flower], i) => (
        <group key={i} ref={(g) => (lilies.current[i] = g)} position={[x, 0.55, z]}>
          <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[r, 24, 0.3, Math.PI * 2 - 0.6]} />
            <meshStandardMaterial color={i % 2 ? '#5fae5a' : '#6cbc62'} roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
          {flower &&
            Array.from({ length: 8 }, (_, j) => (
              <group key={j} position={[0, 0.03, 0]} rotation={[0, (j / 8) * Math.PI * 2, 0]}>
                <mesh position={[0, 0.02, 0.045]} rotation={[-0.7 + (j % 2) * 0.35, 0, 0]} scale={[0.5, 0.25, 1]}>
                  <sphereGeometry args={[0.055, 10, 8]} />
                  <meshStandardMaterial color={j % 2 ? '#ffc2d6' : '#f78fb3'} roughness={0.6} />
                </mesh>
              </group>
            ))}
          {flower && (
            <mesh position={[0, 0.06, 0]}>
              <sphereGeometry args={[0.025, 10, 8]} />
              <meshStandardMaterial color="#ffd84a" roughness={0.5} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

// Ba kiểu bông cẩm tú cầu: tím, xanh lam, tím hồng (mỗi bông pha nhiều sắc)
const HYDRANGEA = [
  ['#9b7be0', '#b58cf0', '#8a6fd6', '#c6a8f5'],
  ['#7fa2f0', '#94b6f6', '#6d8fe6', '#a9c2f8'],
  ['#c08ae8', '#e29ad8', '#b07ce0', '#f0b6e6'],
];

// Luống tulip dày: ~60 bông xếp so le có lệch ngẫu nhiên, cao thấp và nghiêng khác nhau, màu thành từng mảng loang
// (mỗi màu một dải chéo) như vườn tulip thật; mặt bồn phủ cỏ (bedCover). w x d = phần đất trồng, gốc ở tâm.
const TULIP_COLORS = ['#ff6f3c', '#ffd23a', '#f0679a', '#e8304a', '#fff6ee', '#b77be0', '#ff9ec0'];
function tulipField(w, d) {
  const r = seeded(29);
  const g = new THREE.Group();
  const cols = 11;
  const rows = 7;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = -w / 2 + ((i + (j % 2) * 0.5 + 0.25) / cols) * w + (r() - 0.5) * 0.08;
      const z = -d / 2 + ((j + 0.5) / rows) * d + (r() - 0.5) * 0.08;
      if (Math.abs(x) > w / 2 - 0.04) continue;
      const band = Math.floor((i + j * 0.6) / 2.2 + r() * 0.8) % TULIP_COLORS.length; // dải màu chéo, mép loang
      const t = createTulip(TULIP_COLORS[band], { seed: 1 + Math.floor(r() * 6) });
      t.position.set(x, 0, z);
      t.rotation.set((r() - 0.5) * 0.18, r() * Math.PI * 2, (r() - 0.5) * 0.18);
      t.scale.setScalar(1.05 + r() * 0.4);
      g.add(t);
    }
  }
  return g;
}

// Thảm cỏ phủ kín mặt bồn hoa: túm cỏ dày rải đều (lưới có lệch) để không lộ mặt đất giữa các gốc hoa
// height: hệ số chiều cao cỏ (bồn cẩm tú cầu để cỏ thấp cho không che bông)
function bedCover(w, d, seed, height = 0.75) {
  const r = seeded(seed);
  const cols = 16;
  const rows = 11;
  const tufts = new THREE.InstancedMesh(grassTuftGeometry(), grassMaterial('#6aae4c'), cols * rows);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = -w / 2 + ((i + 0.5 + (r() - 0.5) * 0.9) / cols) * w;
      const z = -d / 2 + ((j + 0.5 + (r() - 0.5) * 0.9) / rows) * d;
      const sc = 0.75 + r() * 0.5;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, r() * 6.3), new THREE.Vector3(sc, sc * height, sc));
      tufts.setMatrixAt(n++, m);
    }
  }
  tufts.receiveShadow = true;
  return tufts;
}

// Bồn hoa viền đá: tulip nhiều màu hoặc cẩm tú cầu
function FlowerBed({ position, kind }) {
  const w = 2.8;
  const d = 1.9;
  return (
    <group position={position}>
      {[
        [0, -d / 2, w + 0.3, 0.3],
        [0, d / 2, w + 0.3, 0.3],
      ].map(([x, z, len, t]) => (
        <mesh key={z} castShadow position={[x, 0.15, z]}>
          <boxGeometry args={[len, 0.3, t]} />
          <Mat color="#ead3ae" />
        </mesh>
      ))}
      {[-w / 2, w / 2].map((x) => (
        <mesh key={x} castShadow position={[x, 0.15, 0]}>
          <boxGeometry args={[0.3, 0.3, d]} />
          <Mat color="#ead3ae" />
        </mesh>
      ))}
      {/* mặt bồn phủ cỏ xanh (không lộ đất nâu) và thảm túm cỏ dày */}
      <mesh receiveShadow position={[0, 0.1, 0]}>
        <boxGeometry args={[w - 0.2, 0.2, d - 0.2]} />
        <meshStandardMaterial map={grassGroundTexture(1.4, 1)} color="#cfe8b8" roughness={0.95} />
      </mesh>
      <Flora create={() => (kind === 'tulip' ? bedCover(w - 0.4, d - 0.4, 29) : bedCover(w - 0.4, d - 0.4, 31, 0.32))} position={[0, 0.2, 0]} />
      {kind === 'tulip' ? (
        <Flora create={() => tulipField(w - 0.65, d - 0.6)} position={[0, 0.2, 0]} />
      ) : (
        Array.from({ length: 12 }, (_, i) => {
          const x = -w / 2 + 0.45 + (i % 4) * ((w - 0.9) / 3);
          const z = -d / 2 + 0.45 + Math.floor(i / 4) * ((d - 0.9) / 2);
          return <Flora key={i} create={() => createHydrangea(HYDRANGEA[i % 3], { seed: (i % 3) + 1 })} position={[x, 0.2, z]} scale={1.05} rotation={[0, i, 0]} />;
        })
      )}
    </group>
  );
}

// Hàng rào bụi cây phủ lá thật (flora.js): mỗi bụi là lõi sẫm màu phủ dày mảnh lá
function Hedge({ from, to, look }) {
  return (
    <Flora
      deps={[from, to, look]}
      create={() => {
        const n = Math.round(Math.abs(to - from) / 0.8);
        const bushes = Array.from({ length: n + 1 }, (_, i) => ({ x: from + (i / n) * (to - from), y: 0.4, z: 0, rx: 0.52, ry: 0.44, rz: 0.5 }));
        return createShrubs(bushes, { palette: look.hedge, core: look.hedgeCore, leafSize: [0.1, 0.15], density: 520, seed: Math.round(from * 10) });
      }}
    />
  );
}

// Đường lát đá be từ cửa chuồng tới đài phun nước, rẽ một nhánh sang bồn hoa phải
const PATH_STONES = [
  ...Array.from({ length: 8 }, (_, i) => {
    const z = -2.8 + i * 0.5;
    return [Math.sin(z * 0.9) * 0.6, z, 0.85];
  }),
  [2.1, 2.2, 0.8],
  [2.8, 2.5, 0.75],
  [3.5, 2.9, 0.7],
];

const LAWN_TEX = grassGroundTexture(8, 6.5);
function Ground({ look }) {
  return (
    <group>
      <mesh position={[0, -1.1, 0]}>
        <boxGeometry args={[15, 1.8, 12]} />
        <Mat color={look.soil} />
      </mesh>
      {/* Mặt sân là thảm cỏ (texture flora.grassGroundTexture), cỏ 3D mọc trên đó; phong cảnh có `lawn` thì là nền trơn màu đó.
          Giữ sẵn cả hai lớp và chỉ bật/tắt hiển thị: gỡ vật liệu có texture cỏ dùng chung khi đổi phong cảnh làm texture bị
          dọn theo, đổi lại phong cảnh có cỏ thì mặt sân đen. */}
      <mesh receiveShadow position={[0, -0.2, 0]} visible={!look.lawn}>
        <boxGeometry args={[16, 0.4, 13]} />
        <meshStandardMaterial map={LAWN_TEX} roughness={0.95} dispose={null} />
      </mesh>
      <mesh receiveShadow position={[0, -0.2, 0]} visible={Boolean(look.lawn)}>
        <boxGeometry args={[16, 0.4, 13]} />
        <meshStandardMaterial color={look.lawn ?? '#ffffff'} roughness={0.95} />
      </mesh>
      {PATH_STONES.map(([x, z, r]) => (
        <mesh key={`${x}${z}`} receiveShadow position={[x, 0.02, z]}>
          <cylinderGeometry args={[r, r, 0.05, 20]} />
          <Mat color="#f3dcbc" />
        </mesh>
      ))}
      <mesh receiveShadow position={[0, 0.02, 0.6]}>
        <cylinderGeometry args={[2.1, 2.1, 0.05, 48]} />
        <Mat color="#f3dcbc" />
      </mesh>
    </group>
  );
}

// Chỗ đặt chậu hoa trang trí (thứ tự = cột spot của bảng pet_decors, số chỗ khớp pet.decor.spots trong config server):
// bốn chỗ dọc mép trước sân, hai chỗ giữa hàng rào cây và hai bồn hoa. Bé đi dạo tránh mọi chỗ (kể cả chỗ trống) để
// vùng tránh là hằng số.
export const DECOR_SPOTS = [
  [-5.9, 4.6],
  [-2.9, 5.3],
  [2.9, 5.3],
  [5.9, 4.6],
  [-3.7, -0.2],
  [3.7, -0.2],
];
const DECOR_R = 0.75; // bán kính vùng chậu chiếm (bé và cỏ tránh ra)
const nearDecor = (x, z, pad = 0) => DECOR_SPOTS.some(([dx, dz]) => Math.hypot(x - dx, z - dz) < DECOR_R + pad);

// Chậu đất nung: thân loe miệng có vành, lớp đất trên mặt; dựng một lần dùng chung cho mọi chậu
const POT_H = 0.5;
const POT_GEO = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.3, 0],
    [0.33, 0.04],
    [0.4, POT_H - 0.1],
    [0.46, POT_H - 0.09],
    [0.47, POT_H],
    [0.42, POT_H],
    [0.4, POT_H - 0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  28,
);
const POT_MAT = new THREE.MeshStandardMaterial({ color: '#d9825b', roughness: 0.85 });
const SOIL_GEO = new THREE.CircleGeometry(0.4, 24).rotateX(-Math.PI / 2);
const SOIL_MAT = new THREE.MeshStandardMaterial({ color: '#6b4428', roughness: 1 });
const RING_GEO = new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2);

// Một chậu hoa: chậu + cây ra hoa đúng loại hạt (cùng mô hình với khu vườn), lắc theo gió
function DecorPot({ seedKey, turn }) {
  const { model, scale } = useMemo(() => bloomModel(seedKey), [seedKey]);
  return (
    <group>
      <mesh geometry={POT_GEO} material={POT_MAT} castShadow receiveShadow />
      <mesh geometry={SOIL_GEO} material={SOIL_MAT} position={[0, POT_H - 0.04, 0]} />
      <group position={[0, POT_H - 0.04, 0]} rotation={[0, turn, 0]} scale={scale * 1.25}>
        <primitive object={model} />
      </group>
    </group>
  );
}

// Đồ trang trí mua bằng xu: mô hình công trình vườn quay mặt ra người xem, hơi nghiêng về giữa sân; cánh quạt (userData.spin) quay mỗi khung
function YardDecor({ modelKey, turn }) {
  const obj = useMemo(() => DECOR_MODELS[modelKey](), [modelKey]);
  const spinners = useMemo(() => {
    const list = [];
    obj.traverse((o) => o.userData.spin && list.push(o));
    return list;
  }, [obj]);
  useFrame((_, dt) => spinners.forEach((o) => (o.rotation.z += o.userData.spin * dt)));
  const [x, z] = DECOR_SPOTS[turn];
  return <primitive object={obj} scale={YARD_DECOR_SCALE[modelKey] ?? 1} rotation={[0, Math.atan2(-x, 2 - z) * 0.35, 0]} />;
}

// Các chậu đang đặt; khi đang trang trí (edit) hiện vòng ở mọi chỗ: chỗ đang chọn màu vàng, chỗ trống xanh, bấm để chọn chỗ
function DecorSpots({ placed = [], edit = false, selected = null, onSpot }) {
  const bySpot = Object.fromEntries(placed.map((d) => [d.spot, d]));
  return DECOR_SPOTS.map(([x, z], spot) => {
    const d = bySpot[spot];
    const pick = (e) => {
      if (!edit || !onSpot) return;
      e.stopPropagation();
      onSpot(spot);
    };
    return (
      <group key={spot} position={[x, 0, z]}>
        {d && (DECOR_MODELS[d.item.seedKey] ? <YardDecor modelKey={d.item.seedKey} turn={spot} /> : <DecorPot seedKey={d.item.seedKey} turn={spot * 1.7} />)}
        {edit && (
          <>
            <mesh geometry={RING_GEO} position={[0, 0.05, 0]}>
              <meshBasicMaterial color={selected === spot ? '#ffc83d' : d ? '#ffffff' : '#58cc02'} transparent opacity={selected === spot ? 0.95 : 0.7} />
            </mesh>
            {/* vùng bấm chọn chỗ (trong suốt, cao bằng chậu và cây) */}
            <mesh position={[0, 0.8, 0]} onClick={pick} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
              <cylinderGeometry args={[0.7, 0.7, 1.6, 12]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </>
        )}
      </group>
    );
  });
}

// Vùng sân trước bé được đi dạo: tránh đài phun nước ở giữa và hai bồn hoa hai bên (sân trước để trống, không có hàng rào cây che tầm nhìn)
const PET_AREA = {
  minX: -5.6,
  maxX: 5.6,
  minZ: -0.8,
  maxZ: 5.0,
  blocked: (x, z) =>
    Math.hypot(x, z - 0.6) < 2.0 || (Math.abs(x) > 2.6 && Math.abs(x) < 5.9 && z > 0.7 && z < 3.6) || nearDecor(x, z),
};

// Cây anh đào: [x, z, tỉ lệ]; dùng chung cho cả cây và chỗ cánh hoa rơi ra
const SAKURAS = [
  [-6.6, -4.2, 1.5],
  [6.6, -4.4, 1.6],
  [-6.9, 0.6, 1.3],
  [6.9, 0.2, 1.4],
  [-3.2, -4.8, 1.0],
  [3.4, -5.0, 1.1],
];
const PETAL_SOURCES = SAKURAS.map(([x, z, s]) => [x, 2.3 * s, z, 1.2 * s]);
const SNOW_SOURCES = [[-4, 7, 0, 5.5], [4, 7, 0, 5.5], [0, 7, -3, 5], [0, 7, 3.5, 5]]; // tuyết phủ cả sân

// Cỏ hoa rải trên sân, tránh đường lát đá, quảng trường đài phun nước, bồn hoa, chuồng, giếng và hàng rào cây
const MEADOW_AREA = { minX: -7.8, maxX: 7.8, minZ: -6.3, maxZ: 6.3 };
const meadowAccept = (x, z) =>
  Math.hypot(x, z - 0.6) > 2.35 &&
  !PATH_STONES.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + 0.15) &&
  !(Math.abs(x) > 2.5 && Math.abs(x) < 5.9 && z > 0.6 && z < 3.7) &&
  !(Math.abs(x) < 2.1 && z < -2.8) &&
  Math.hypot(x + 4.6, z + 2.6) > 1.1 &&
  !(Math.abs(z + 1.5) < 0.6 && Math.abs(x) > 1.3) &&
  !nearDecor(x, z, -0.25);

// Nhìn gần bé: camera bay tới cách bé `dist`, rồi tâm xoay bám theo bé khi bé đi dạo (camera dời cùng một quãng nên góc
// nhìn giữ nguyên, người dùng vẫn xoay/zoom được). Tắt thì bay về tâm sân và cự ly mặc định rồi để người dùng tự xoay.
// Độ cao tâm nhìn theo loài (chưa nhân giai đoạn), cự ly tỉ lệ theo độ cao để bé nhỏ (hamster) vẫn to rõ.
const DEFAULT_TARGET = new THREE.Vector3(0, 1, 0.5);
const DEFAULT_DIST = 16;
const FOCUS_HEIGHT = { bunny: 1.05, dog: 0.8, cat: 0.85, hamster: 0.38 };
const STAGE_HEIGHT = { egg: 0.45, baby: 0.72, teen: 0.88, adult: 1 };
const FLY_SECONDS = 1.4;
function FocusCamera({ controls, trackRef, focus, species, stage }) {
  const fly = useRef(0);
  const goal = useMemo(() => new THREE.Vector3(), []);
  const off = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true);
  useEffect(() => {
    // lần đầu giữ góc camera ban đầu (trang xem trước truyền `view`), chỉ bay khi bật/tắt
    if (!first.current || focus) fly.current = FLY_SECONDS;
    first.current = false;
  }, [focus]);
  useFrame(({ camera }, dt) => {
    const c = controls.current;
    if (!c || (!focus && fly.current <= 0)) return;
    const height = (FOCUS_HEIGHT[species] ?? 0.9) * (STAGE_HEIGHT[stage] ?? 1);
    if (focus && trackRef.current) {
      trackRef.current.getWorldPosition(goal);
      goal.y += height * 0.75;
    } else goal.copy(DEFAULT_TARGET);
    const k = 1 - Math.exp(-dt * 4);
    off.copy(goal).sub(c.target).multiplyScalar(k);
    c.target.add(off);
    camera.position.add(off);
    if (fly.current > 0) {
      fly.current -= dt;
      const want = focus ? 1.6 + height * 3.2 : DEFAULT_DIST;
      off.copy(camera.position).sub(c.target);
      off.setLength(off.length() + (want - off.length()) * k);
      camera.position.copy(c.target).add(off);
    }
    c.update();
  });
  return null;
}

// view = { position, target }: góc camera ban đầu (trang xem trước dùng để chụp ảnh); bỏ trống thì dùng góc mặc định
// still: bé đứng yên giữa sân (trang xem trước dùng để chụp ảnh phụ kiện)
// stay: bé thôi đi dạo, về giữa sân trước và đứng yên quay mặt ra người xem
// decor: { placed: [{ spot, item: { seedKey } }] } chậu hoa trang trí; decorEdit: đang mở khay Trang trí (hiện vòng các chỗ,
// bấm chọn chỗ -> onDecorSpot(spot)); decorSpot: chỗ đang chọn
// focus: chế độ Nhìn gần bé (camera bám theo bé, zoom sát được)
// yard: khóa phong cảnh sân (YARD_THEMES), bỏ trống = decor.theme hoặc anh đào
// landmarkPreview: { slot, variant } xem thử một mẫu nhà / giếng / đài nước chưa mua (không lưu)
export default function PetScene({ pet, view = null, still = false, stay = false, decor = null, decorEdit = false, decorSpot = null, onDecorSpot, focus = false, yard = null, landmarkPreview = null }) {
  const lm = { house: 'kennel', well: 'classic', fountain: 'classic', ...decor?.landmarks };
  if (landmarkPreview) lm[landmarkPreview.slot] = landmarkPreview.variant;
  const yardKey = YARD_THEMES[yard ?? decor?.theme] ? yard ?? decor?.theme : DEFAULT_YARD;
  const look = YARD_THEMES[yardKey];
  const controls = useRef();
  const trackRef = useRef();
  // Đặt tâm xoay ban đầu một lần (không truyền `target` làm prop vì mỗi lần vẽ lại trang sẽ kéo tâm về chỗ cũ)
  useEffect(() => {
    controls.current?.target.set(...(view?.target ?? DEFAULT_TARGET.toArray()));
    controls.current?.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const decorKey = (decor?.placed ?? []).map((d) => `${d.spot}:${d.item.seedKey}`).join(',');
  const [ready, setReady] = useState(false); // shader đã biên dịch trước xong, bắt đầu vẽ
  return (
    <Canvas
      frameloop={ready ? 'always' : 'never'} // chỉ vẽ khi shader đã biên dịch trước xong (Precompile)
      gl={makeRenderer()}
      shadows
      dpr={[1, 1.5]} // màn hình mật độ cao vẽ tối đa 1.5x thay vì 2x: đỡ gần một nửa số điểm ảnh, mắt khó thấy khác
      camera={{ position: view?.position ?? [0, 9, 14.5], fov: 38 }}
      style={{ background: look.sky }}
    >
      <PresetLights preset="ban-ngay" shadow={{ range: 10, scale: 2.2 }} />
      <Clouds count={5} area={[-18, 18]} height={[7.5, 10]} depth={[-13, -9]} scale={[0.9, 1.5]} color={look.cloud} />

      <FloraWind />
      {/* Bóng đổ của cảnh tĩnh chỉ vẽ một lần (thú cưng dùng vệt bóng dưới chân): lượt vẽ bóng mỗi khung rất nặng trên WebGPU */}
      <ShadowOnce deps={[pet.species, pet.stage, decorKey, yardKey, lm.house, lm.well, lm.fountain]} />
      <Ground look={look} />
      <Meadow key={yardKey} area={MEADOW_AREA} accept={meadowAccept} grass={look.grass} flowers={look.flowers} tufts={2200} blooms={240} />
      {/* Nhà, giếng, đài nước: mẫu gốc hoặc mẫu đã mua (yardLandmarks.jsx); gốc dispose={null} để đổi mẫu không dọn texture chung */}
      <group position={[0, 0, -4.0]} scale={1.15} dispose={null}>
        {lm.house === 'kennel' ? <Kennel position={[0, 0, 0]} /> : <HouseVariant key={lm.house} variant={lm.house} />}
      </group>
      <group position={[-4.6, 0, -2.6]} dispose={null}>
        {lm.well === 'classic' ? <Well position={[0, 0, 0]} /> : <WellVariant key={lm.well} variant={lm.well} />}
      </group>
      <group position={[0, 0, 0.6]} dispose={null}>
        {lm.fountain === 'classic' ? <Fountain position={[0, 0, 0]} /> : <FountainVariant key={lm.fountain} variant={lm.fountain} />}
      </group>
      <FlowerBed position={[4.2, 0, 2.0]} kind="tulip" />
      <FlowerBed position={[-4.2, 0, 2.2]} kind="hydrangea" />
      <DecorSpots placed={decor?.placed} edit={decorEdit} selected={decorSpot} onSpot={onDecorSpot} />

      <group position={[0, 0, -1.5]}>
        <Hedge from={-7.2} to={-1.8} look={look} />
        <Hedge from={1.8} to={7.2} look={look} />
      </group>

      {SAKURAS.map(([x, z, s]) => (
        <Sakura key={`${x}${z}`} position={[x, 0, z]} scale={s} kind={look.tree} />
      ))}
      {/* Cánh hoa / lá rơi từ tán cây; tuyết thì rơi khắp sân */}
      <FallingPetals key={yardKey} sources={look.fall.snow ? SNOW_SOURCES : PETAL_SOURCES} count={look.fall.count} colors={look.fall.colors} size={look.fall.size} />
      <YardExtras theme={yardKey} butterflies={look.butterflies} />
      {/* Tông ánh sáng riêng của phong cảnh (ấm mùa thu, lạnh mùa đông...) cộng thêm vào bộ đèn ban ngày */}
      <ambientLight color={look.tint.color} intensity={look.tint.intensity} />

      <Pet species={pet.species} stage={pet.stage} mood={pet.mood} hungry={pet.hungry} accessories={pet.accessories ?? []} eating={pet.eating ?? null} excited={pet.excited} play={pet.play} react={pet.react ?? null} onTouch={pet.onTouch} position={[0, 0.05, 3.1]} wander={still ? null : PET_AREA} stay={stay} blobShadow trackRef={trackRef} />

      <OrbitControls
        ref={controls}
        enablePan={false}
        minDistance={view || focus ? 1 : 6}
        maxDistance={26}
        minPolarAngle={0.4}
        maxPolarAngle={1.4}
      />
      <FocusCamera controls={controls} trackRef={trackRef} focus={focus} species={pet.species} stage={pet.stage} />
      <Precompile onReady={() => setReady(true)} />
      </Canvas>
  );
}
