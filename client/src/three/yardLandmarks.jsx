// Mẫu công trình sân thú cưng mua bằng xu (vật phẩm pet_landmark): nhà, giếng, đài nước. Mẫu gốc (chuồng gỗ, giếng mái
// hồng, đài phun nước ba tầng) dựng trong PetScene; file này dựng các mẫu còn lại và khai báo LANDMARKS (khớp
// pet.landmarks.slots trong gamification.config.js). Mỗi mẫu đặt đúng chỗ và cỡ của mẫu gốc nên bé đi dạo, cỏ và chỗ
// trang trí không phải đổi. Gốc mỗi mẫu có dispose={null}: đổi mẫu là gỡ/gắn lại, không để R3F dọn texture dùng chung.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Flora } from './sceneKit.jsx';
import { canvasTex, plankTex } from './textures.js';
import { createMushroomHouse } from './gardenDecor.js';
import { createTulipClump } from './flora.js';

// Thông tin hiện ở khay Trang trí: tên, mô tả ngắn, biểu tượng minh họa thẻ, nền thẻ
export const LANDMARKS = {
  house: {
    label: 'Nhà',
    variants: {
      kennel: { label: 'Chuồng gỗ', desc: 'Mái ngói hồng, nệm êm', art: ['🏠', '🦴'] },
      mushroom: { label: 'Nhà nấm', desc: 'Nấm đỏ chấm trắng, cửa tròn', art: ['🍄', '🌿'] },
      igloo: { label: 'Nhà tuyết', desc: 'Igloo gạch tuyết, chăn len', art: ['🧊', '❄️'] },
      teepee: { label: 'Lều cắm trại', desc: 'Vải sọc pastel, dây cờ', art: ['⛺', '🏮'] },
    },
  },
  well: {
    label: 'Giếng',
    variants: {
      classic: { label: 'Giếng mái hồng', desc: 'Giếng kem mái chóp hồng', art: ['⛲', '🌸'] },
      stone: { label: 'Giếng đá', desc: 'Đá xếp, mái gỗ, gàu nước', art: ['🪨', '🪣'] },
      flower: { label: 'Giếng hoa', desc: 'Bồn hoa, vòm hoa hồng leo', art: ['💐', '🌹'] },
    },
  },
  fountain: {
    label: 'Đài nước',
    variants: {
      classic: { label: 'Đài phun nước', desc: 'Ba tầng, tia nước, lá súng', art: ['⛲', '💧'] },
      koi: { label: 'Ao cá koi', desc: 'Viền đá, cá koi bơi lượn', art: ['🐟', '🪷'] },
      birdbath: { label: 'Bồn tắm chim', desc: 'Chim nhỏ nhảy, vòng hoa', art: ['🐦', '🌷'] },
    },
  },
};

function Mat({ color, ...rest }) {
  return <meshStandardMaterial color={color} roughness={0.85} {...rest} />;
}

// Đá xếp: nền xám ấm có viên đá bo tròn, mạch vữa sáng
const stoneTex = () =>
  canvasTex(
    'lm-stone',
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#d9d1c3';
      g.fillRect(0, 0, w, h);
      const rows = 4;
      for (let r = 0; r < rows; r += 1) {
        const y = (r * h) / rows;
        const off = r % 2 ? 24 : 0;
        for (let x = -off; x < w; x += 48) {
          const shade = 150 + ((x * 7 + r * 31) % 40);
          g.fillStyle = `rgb(${shade + 10}, ${shade + 4}, ${shade - 6})`;
          g.beginPath();
          g.roundRect(x + 3, y + 3, 42, h / rows - 6, 9);
          g.fill();
        }
      }
    },
    [3, 1],
  );

// Vải sọc dọc pastel cho lều
const stripeTex = () =>
  canvasTex(
    'lm-tent-stripes',
    256,
    32,
    (g, w, h) => {
      const colors = ['#ff9ec0', '#fffaf2', '#7fd8c0', '#fffaf2'];
      const n = 16;
      for (let i = 0; i < n; i += 1) {
        g.fillStyle = colors[i % colors.length];
        g.fillRect((i * w) / n, 0, w / n + 1, h);
      }
    },
  );

/* ---------------- Nhà ---------------- */

// Nhà nấm: dùng mô hình nhà nấm của khu vườn, thêm nệm và bát ăn trước cửa
function MushroomHome() {
  const obj = useMemo(() => createMushroomHouse(), []);
  return (
    <group>
      <primitive object={obj} scale={1.25} />
      <mesh position={[0.95, 0.05, 1.15]} castShadow>
        <cylinderGeometry args={[0.22, 0.17, 0.1, 20]} />
        <Mat color="#ff9ec0" />
      </mesh>
      <mesh position={[0.95, 0.1, 1.15]}>
        <cylinderGeometry args={[0.18, 0.18, 0.02, 20]} />
        <Mat color="#c98a4a" />
      </mesh>
    </group>
  );
}

// Nhà tuyết igloo: vòm bán cầu có hàng gạch tuyết (vạch ngang + mạch đứng so le), cửa hầm phía trước, chăn hồng trong cửa
const IGLOO_R = 1.25;
function Igloo() {
  const rows = [0.22, 0.45, 0.66, 0.84];
  const seams = useMemo(() => {
    const list = [];
    rows.forEach((t, r) => {
      const phi = Math.asin(Math.min(1, t)); // góc nâng của hàng
      const lower = r === 0 ? 0 : Math.asin(rows[r - 1]);
      const mid = (phi + lower) / 2;
      const n = Math.max(4, Math.round(12 * Math.cos(mid)));
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + (r % 2 ? Math.PI / n : 0);
        if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.45 && r < 2) continue; // chừa chỗ cửa hầm
        list.push({ a, mid, h: (phi - lower) * IGLOO_R * 0.9 });
      }
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ice = <meshPhysicalMaterial color="#f4fbff" roughness={0.35} clearcoat={0.6} />;
  const line = <Mat color="#c9dcea" />;
  return (
    <group>
      <mesh position={[0, 0.02, 0.2]} receiveShadow>
        <cylinderGeometry args={[1.7, 1.8, 0.06, 40]} />
        <Mat color="#ffffff" roughness={1} />
      </mesh>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[IGLOO_R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {ice}
      </mesh>
      {rows.map((t) => (
        <mesh key={t} position={[0, t * IGLOO_R, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[Math.sqrt(1 - t * t) * IGLOO_R + 0.005, 0.018, 6, 64]} />
          {line}
        </mesh>
      ))}
      {/* mạch đứng nằm sát mặt vòm: xoay quanh trục đứng tới đúng kinh tuyến rồi nghiêng theo độ cong */}
      {seams.map((sm, i) => (
        <group key={i} rotation={[0, -sm.a, 0]}>
          <mesh position={[Math.cos(sm.mid) * (IGLOO_R + 0.003), Math.sin(sm.mid) * IGLOO_R, 0]} rotation={[0, 0, sm.mid]}>
            <boxGeometry args={[0.012, sm.h, 0.03]} />
            {line}
          </mesh>
        </group>
      ))}
      {/* cửa hầm: nửa ống tròn nhô ra trước, lòng tối, chăn hồng chấm bi */}
      <group position={[0, 0, IGLOO_R - 0.15]}>
        <mesh castShadow rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.3]}>
          <cylinderGeometry args={[0.55, 0.55, 0.7, 24, 1, true, -Math.PI / 2, Math.PI]} />
          <meshPhysicalMaterial color="#f4fbff" roughness={0.35} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.27, 0.62]}>
          <circleGeometry args={[0.45, 24, 0, Math.PI]} />
          <Mat color="#3a4a5a" />
        </mesh>
        <mesh position={[0, 0.06, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.7, 0.45]} />
          <Mat color="#ff9ec0" />
        </mesh>
      </group>
      {/* đèn băng nhỏ hai bên cửa */}
      {[-0.85, 0.85].map((x) => (
        <mesh key={x} position={[x, 0.18, IGLOO_R + 0.25]}>
          <icosahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color="#cfefff" emissive="#9fd8ff" emissiveIntensity={0.8} flatShading />
        </mesh>
      ))}
    </group>
  );
}

// Lều cắm trại: nón vải sọc pastel tám cạnh, ba cọc nhô trên đỉnh, cửa vén hai bên, dây cờ đuôi nheo, đèn lồng, thảm trước cửa
const TENT_SLOPE = Math.atan(1.3 / 2.3); // độ nghiêng mặt nón so với phương đứng
const tri = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
const DOOR_GEO = tri([[-0.4, 0], [0.4, 0], [0, 1.0]]);
const FLAP_GEO = tri([[0, 0], [0.38, 0], [0, 0.95]]); // vạt trái; vạt phải lật bằng scale x âm
const FLAGS = ['#ff9ec0', '#ffe066', '#8fe3c8', '#9fc8ff', '#c9a6f2'];
function Tent() {
  const tex = stripeTex();
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 1.15, 0]}>
        <coneGeometry args={[1.3, 2.3, 16, 1, true]} />
        <meshStandardMaterial map={tex} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* cửa lều: tam giác tối áp sát mặt vải (nghiêng theo độ dốc nón), hai vạt vải vén sang hai bên */}
      <group position={[0, 0, 1.3 + 0.012]} rotation={[-TENT_SLOPE, 0, 0]}>
        <mesh geometry={DOOR_GEO}>
          <Mat color="#4a3a48" side={THREE.DoubleSide} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={FLAP_GEO} position={[s * 0.36, 0, 0.03]} rotation={[0, s * 0.9, 0]} scale={[s, 1, 1]} castShadow>
            <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.9} />
          </mesh>
        ))}
      </group>
      {[0, 2.1, 4.2].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.08, 2.45, Math.sin(a) * 0.08]} rotation={[Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]} castShadow>
          <cylinderGeometry args={[0.025, 0.03, 0.6, 6]} />
          <meshStandardMaterial map={plankTex()} color="#a8784e" />
        </mesh>
      ))}
      {/* dây cờ từ đỉnh xuống hai cọc phía trước */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 1.9, 0.7, 0.9]} castShadow>
            <cylinderGeometry args={[0.035, 0.04, 1.4, 8]} />
            <meshStandardMaterial map={plankTex()} color="#a8784e" />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => {
            const t = (i + 0.5) / 6;
            const x = s * 1.9 * t;
            const y = 2.2 - (2.2 - 1.4) * t - Math.sin(t * Math.PI) * 0.25;
            const z = 0.9 * t;
            return (
              <mesh key={i} position={[x, y - 0.1, z]} rotation={[0, s * -0.6, Math.PI]}>
                <circleGeometry args={[0.12, 3]} />
                <Mat color={FLAGS[(i + (s > 0 ? 2 : 0)) % FLAGS.length]} side={THREE.DoubleSide} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* thảm sọc trước cửa và đèn lồng */}
      <mesh position={[0, 0.02, 1.45]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.1, 0.6]} />
        <meshStandardMaterial map={tex} roughness={1} />
      </mesh>
      <group position={[1.0, 0, 1.4]}>
        <mesh position={[0, 0.16, 0]}>
          <boxGeometry args={[0.2, 0.26, 0.2]} />
          <meshStandardMaterial color="#ffd76a" emissive="#ffb02e" emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0.33, 0]}>
          <coneGeometry args={[0.17, 0.12, 4]} />
          <Mat color="#3a3a40" />
        </mesh>
      </group>
    </group>
  );
}

export function HouseVariant({ variant }) {
  if (variant === 'mushroom') return <MushroomHome />;
  if (variant === 'igloo') return <Igloo />;
  if (variant === 'teepee') return <Tent />;
  return null;
}

/* ---------------- Giếng ---------------- */

// Giếng đá: thành đá xếp, hai cột gỗ, mái gỗ hai dốc, trục tay quay, dây và gàu treo
function StoneWell() {
  const wood = plankTex();
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.8, 0.88, 0.84, 28]} />
        <meshStandardMaterial map={stoneTex()} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.76, 0.07, 10, 40]} />
        <Mat color="#bdb3a3" />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.66, 0.66, 0.04, 28]} />
        <meshPhysicalMaterial color="#5f9fb8" roughness={0.1} clearcoat={1} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <mesh key={x} castShadow position={[x, 1.4, 0]}>
          <boxGeometry args={[0.12, 1.3, 0.12]} />
          <meshStandardMaterial map={wood} color="#9a6a45" />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} castShadow position={[0, 2.18, s * 0.33]} rotation={[s * 0.75, 0, 0]}>
          <boxGeometry args={[1.9, 0.06, 0.95]} />
          <meshStandardMaterial map={wood} color="#8a5a3a" />
        </mesh>
      ))}
      <mesh position={[0, 1.65, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 1.5, 12]} />
        <meshStandardMaterial map={wood} color="#b07a4e" />
      </mesh>
      <mesh position={[0.82, 1.55, 0.1]} castShadow>
        <boxGeometry args={[0.04, 0.24, 0.04]} />
        <Mat color="#3a3a40" />
      </mesh>
      <mesh position={[0, 1.35, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.6, 6]} />
        <Mat color="#d8c49a" />
      </mesh>
      <mesh position={[0, 0.98, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.12, 0.22, 16]} />
        <meshStandardMaterial map={wood} color="#a8784e" />
      </mesh>
    </group>
  );
}

// Giếng hoa: thành gỗ thấp đầy đất trồng tulip, vòm sắt có hoa hồng leo
const ROSE_DOTS = Array.from({ length: 22 }, (_, i) => {
  const t = (i / 21) * Math.PI;
  return { x: Math.cos(t) * 0.82, y: 0.85 + Math.sin(t) * 1.2, z: (i % 3) * 0.05 - 0.05, c: ['#ff6f91', '#ff9ec0', '#ffffff'][i % 3] };
});
function FlowerWell() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.82, 0.88, 0.6, 28]} />
        <meshStandardMaterial map={plankTex()} color="#c98a5f" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.74, 0.74, 0.04, 28]} />
        <Mat color="#6b4428" roughness={1} />
      </mesh>
      {[0, 1.25, 2.5, 3.75, 5].map((a, i) => (
        <Flora key={a} create={() => createTulipClump()} position={[Math.cos(a) * 0.42, 0.62, Math.sin(a) * 0.42]} scale={0.9} rotation={[0, i * 1.3, 0]} />
      ))}
      <Flora create={() => createTulipClump()} position={[0, 0.62, 0]} scale={1} />
      {/* vòm sắt uốn với hoa hồng leo */}
      <mesh position={[0, 0.85, 0]} castShadow>
        <torusGeometry args={[0.82, 0.03, 8, 40, Math.PI]} />
        <Mat color="#3a3a40" metalness={0.5} roughness={0.4} />
      </mesh>
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.85, 8]} />
          <Mat color="#3a3a40" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {ROSE_DOTS.map((d, i) => (
        <group key={i} position={[d.x, d.y, d.z]}>
          <mesh position={[0, 0, 0.04]}>
            <sphereGeometry args={[0.075, 10, 8]} />
            <Mat color={d.c} roughness={0.6} />
          </mesh>
          <mesh position={[0.06, -0.05, -0.02]} rotation={[0.3, 0.4, 0.8]} scale={[1, 0.55, 1]}>
            <circleGeometry args={[0.07, 8]} />
            <Mat color="#4f9f4a" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function WellVariant({ variant }) {
  if (variant === 'stone') return <StoneWell />;
  if (variant === 'flower') return <FlowerWell />;
  return null;
}

/* ---------------- Đài nước ---------------- */

// Ao cá koi: viền đá cuội bo tròn, mặt nước trong, lá súng + sen, ba con koi bơi vòng (thân cong uốn theo nhịp bơi)
const POND_R = 1.45;
const POND_STONES = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2;
  return { a, s: 0.14 + ((i * 7) % 5) * 0.02, c: ['#c9c2b4', '#b8b0a0', '#ddd5c6', '#a89f90'][i % 4] };
});
const KOI = [
  { r: 0.85, speed: 0.45, phase: 0, colors: ['#ff7a2e', '#ffffff'] },
  { r: 0.55, speed: -0.6, phase: 2, colors: ['#ffffff', '#e8402a'] },
  { r: 1.05, speed: 0.35, phase: 4, colors: ['#ffd23a', '#ff9a2e'] },
];
function Koi({ fish }) {
  const ref = useRef();
  const tail = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * fish.speed + fish.phase;
    const g = ref.current;
    if (!g) return;
    g.position.set(Math.cos(t) * fish.r, 0.3, Math.sin(t) * fish.r);
    g.rotation.y = -t + (fish.speed > 0 ? Math.PI : 0); // hướng theo chiều bơi
    if (tail.current) tail.current.rotation.y = Math.sin(clock.elapsedTime * 6 + fish.phase) * 0.5;
  });
  return (
    <group ref={ref}>
      <mesh scale={[0.09, 0.07, 0.22]}>
        <sphereGeometry args={[1, 16, 10]} />
        <Mat color={fish.colors[0]} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.03, 0.04]} scale={[0.07, 0.05, 0.1]}>
        <sphereGeometry args={[1, 12, 8]} />
        <Mat color={fish.colors[1]} roughness={0.4} />
      </mesh>
      <group ref={tail} position={[0, 0, -0.2]}>
        <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.09, 3]} />
          <Mat color={fish.colors[0]} side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      </group>
    </group>
  );
}
function KoiPond() {
  return (
    <group>
      <mesh receiveShadow position={[0, 0.04, 0]}>
        <cylinderGeometry args={[POND_R + 0.2, POND_R + 0.25, 0.08, 64]} />
        <Mat color="#f6e3cf" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[POND_R, POND_R, 0.05, 64]} />
        <Mat color="#3f8f9a" roughness={0.8} />
      </mesh>
      {KOI.map((f, i) => (
        <Koi key={i} fish={f} />
      ))}
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[POND_R, POND_R, 0.02, 64]} />
        <meshPhysicalMaterial color="#8fe0ea" roughness={0.05} clearcoat={1} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      {POND_STONES.map(({ a, s, c }) => (
        <mesh key={a} castShadow receiveShadow position={[Math.cos(a) * (POND_R + 0.05), 0.22, Math.sin(a) * (POND_R + 0.05)]} scale={[s * 1.4, s, s * 1.1]} rotation={[0, -a, 0]}>
          <sphereGeometry args={[1, 12, 8]} />
          <Mat color={c} roughness={0.9} />
        </mesh>
      ))}
      {[
        [-0.6, 0.5, 0.26],
        [0.7, -0.4, 0.22],
        [0.2, 0.9, 0.2],
        [-0.8, -0.6, 0.24],
      ].map(([x, z, r], i) => (
        <group key={i} position={[x, 0.38, z]} rotation={[0, i * 1.7, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[r, 20, 0.3, Math.PI * 2 - 0.3]} />
            <Mat color="#5fae5a" side={THREE.DoubleSide} />
          </mesh>
          {i % 2 === 0 && (
            <mesh position={[0.05, 0.06, 0.02]}>
              <coneGeometry args={[0.09, 0.14, 8]} />
              <Mat color="#ffc2d6" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

// Bồn tắm chim: chân đá tiện, bát nước, hai chú chim nhỏ nhún nhảy trên miệng bát, vòng tulip quanh chân
const BATH_PROFILE = [
  [0, 0],
  [0.42, 0],
  [0.4, 0.08],
  [0.2, 0.16],
  [0.14, 0.4],
  [0.13, 0.8],
  [0.2, 0.92],
  [0.7, 1.0],
  [0.74, 1.08],
  [0.66, 1.08],
  [0.2, 1.0],
  [0, 1.0],
].map(([x, y]) => new THREE.Vector2(x, y));
const BATH_GEO = new THREE.LatheGeometry(BATH_PROFILE, 40);
function Bird({ angle, color, phase }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const g = ref.current;
    if (!g) return;
    const hop = Math.max(0, Math.sin(t * 3)) ** 4 * 0.12; // thỉnh thoảng nhảy lên
    g.position.y = 1.1 + hop;
    g.rotation.x = Math.sin(t * 5) > 0.7 ? 0.5 : 0; // cúi mổ nước
  });
  return (
    <group rotation={[0, angle, 0]}>
      <group ref={ref} position={[0.68, 1.1, 0]} scale={1.7}>
        <group rotation={[0, -Math.PI / 2, 0]}>
          <mesh scale={[0.08, 0.075, 0.11]} castShadow>
            <sphereGeometry args={[1, 14, 10]} />
            <Mat color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.07, 0.07]}>
            <sphereGeometry args={[0.055, 12, 10]} />
            <Mat color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.07, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.016, 0.05, 6]} />
            <Mat color="#ffb02e" />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.025, 0.09, 0.115]}>
              <sphereGeometry args={[0.009, 6, 4]} />
              <Mat color="#222228" />
            </mesh>
          ))}
          <mesh position={[0, 0.02, -0.12]} rotation={[0.5, 0, 0]} scale={[0.05, 0.015, 0.06]}>
            <sphereGeometry args={[1, 8, 6]} />
            <Mat color={color} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
function Birdbath() {
  return (
    <group>
      <mesh receiveShadow position={[0, 0.04, 0]}>
        <cylinderGeometry args={[1.62, 1.68, 0.08, 64]} />
        <Mat color="#f6e3cf" roughness={0.9} />
      </mesh>
      <mesh castShadow receiveShadow geometry={BATH_GEO} position={[0, 0.08, 0]}>
        <Mat color="#ece4d6" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.13, 0]}>
        <cylinderGeometry args={[0.64, 0.64, 0.02, 40]} />
        <meshPhysicalMaterial color="#9fe3ee" roughness={0.05} clearcoat={1} />
      </mesh>
      <Bird angle={0.4} color="#7fb8f0" phase={0} />
      <Bird angle={2.6} color="#ffd23a" phase={1.3} />
      <Bird angle={4.4} color="#ff9ec0" phase={2.4} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        return <Flora key={i} create={() => createTulipClump()} position={[Math.cos(a) * 1.25, 0.08, Math.sin(a) * 1.25]} scale={1.1} rotation={[0, i * 1.1, 0]} />;
      })}
    </group>
  );
}

export function FountainVariant({ variant }) {
  if (variant === 'koi') return <KoiPond />;
  if (variant === 'birdbath') return <Birdbath />;
  return null;
}
