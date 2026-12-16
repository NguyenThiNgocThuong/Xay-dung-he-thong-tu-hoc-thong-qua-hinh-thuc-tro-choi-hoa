// Chi tiết riêng của từng phong cảnh sân thú cưng (ngoài đổi cây, cỏ, trời trong YARD_THEMES của PetScene):
// Mùa thu có bí ngô và đống lá, Sân tuyết có người tuyết và ụ tuyết, Hoa tím có luống oải hương, Cầu vồng có cầu vồng
// trên trời; sân nào cũng có bướm bay. Mọi thứ đặt ngoài vùng bé đi dạo (sau hàng rào cây, mép sân) và tránh chỗ trang trí.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Flora } from './sceneKit.jsx';
import { createLavender } from './flora.js';

function Mat({ color, ...rest }) {
  return <meshStandardMaterial color={color} roughness={0.8} {...rest} />;
}

// Bí ngô: khối cầu ép dẹt có múi (khía theo góc), cuống gỗ cong, một lá
const PUMPKIN_GEO = (() => {
  const g = new THREE.SphereGeometry(0.4, 32, 18);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    const k = 1 - 0.08 * Math.abs(Math.cos(Math.atan2(v.z, v.x) * 4)); // 8 múi
    p.setXYZ(i, v.x * k, v.y * 0.72, v.z * k);
  }
  g.computeVertexNormals();
  return g;
})();
export function Pumpkin({ position, scale = 1, color = '#f08a24', turn = 0 }) {
  return (
    <group position={position} scale={scale} rotation={[0, turn, 0]}>
      <mesh geometry={PUMPKIN_GEO} position={[0, 0.27, 0]} castShadow receiveShadow>
        <Mat color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0.02, 0.6, 0]} rotation={[0, 0, -0.3]} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 0.18, 8]} />
        <Mat color="#6b4a2a" />
      </mesh>
      <mesh position={[0.14, 0.56, 0.05]} rotation={[-1.2, 0.3, 0.4]} scale={[1, 0.6, 1]}>
        <circleGeometry args={[0.1, 10]} />
        <Mat color="#5f9a3a" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// Đống lá khô: nhiều mảnh lá dẹt màu cam đỏ vàng chất thành gò thấp
export function LeafPile({ position, seed = 1, radius = 0.6 }) {
  const leaves = useMemo(() => {
    let s = seed * 9301;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const colors = ['#e8572a', '#f07a2e', '#f2a03a', '#c9341c', '#f5b742'];
    return Array.from({ length: 70 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * radius;
      // lá nằm ngay trên mặt gò (gò cao 0.2 ở giữa), nghiêng lộn xộn
      const y = 0.02 + 0.2 * Math.sqrt(Math.max(0, 1 - (d / radius) ** 2)) + 0.015;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, y, rx: -Math.PI / 2 + (r() - 0.5) * 0.9, rz: r() * 6, c: colors[i % colors.length] };
    });
  }, [seed, radius]);
  return (
    <group position={position}>
      <mesh position={[0, 0.02, 0]} scale={[radius, 0.2, radius]} receiveShadow castShadow>
        <sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Mat color="#9a4a1a" />
      </mesh>
      {leaves.map((l, i) => (
        <mesh key={i} position={[l.x, l.y, l.z]} rotation={[l.rx, 0, l.rz]}>
          <circleGeometry args={[0.11, 5]} />
          <Mat color={l.c} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// Người tuyết: ba khối tuyết, mắt và cúc than, mũi cà rốt, khăn len đỏ, mũ len, tay cành cây
export function Snowman({ position, scale = 1, turn = 0 }) {
  const snow = <Mat color="#ffffff" roughness={0.95} />;
  const coal = <Mat color="#2a2a30" />;
  return (
    <group position={position} scale={scale} rotation={[0, turn, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <sphereGeometry args={[0.48, 24, 16]} />
        {snow}
      </mesh>
      <mesh position={[0, 1.08, 0]} castShadow>
        <sphereGeometry args={[0.35, 24, 16]} />
        {snow}
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <sphereGeometry args={[0.26, 24, 16]} />
        {snow}
      </mesh>
      {[-0.09, 0.09].map((x) => (
        <mesh key={x} position={[x, 1.66, 0.23]}>
          <sphereGeometry args={[0.03, 8, 6]} />
          {coal}
        </mesh>
      ))}
      <mesh position={[0, 1.6, 0.3]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.045, 0.24, 10]} />
        <Mat color="#ff8a2a" />
      </mesh>
      {[1.17, 1.05, 0.93].map((y) => (
        <mesh key={y} position={[0, y, 0.33]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          {coal}
        </mesh>
      ))}
      {/* khăn len đỏ và đuôi khăn */}
      <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.24, 0.06, 10, 24]} />
        <Mat color="#e0405a" />
      </mesh>
      <mesh position={[0.14, 1.22, 0.2]} rotation={[0.2, 0, 0.25]}>
        <boxGeometry args={[0.1, 0.3, 0.05]} />
        <Mat color="#e0405a" />
      </mesh>
      {/* mũ len có quả bông */}
      <mesh position={[0, 1.8, 0]} castShadow>
        <sphereGeometry args={[0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Mat color="#4a7fd0" />
      </mesh>
      <mesh position={[0, 2.03, 0]}>
        <sphereGeometry args={[0.07, 12, 8]} />
        <Mat color="#ffffff" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.48, 1.15, 0]} rotation={[0, 0, s * -0.9]} castShadow>
          <cylinderGeometry args={[0.018, 0.025, 0.55, 6]} />
          <Mat color="#6b4a2a" />
        </mesh>
      ))}
    </group>
  );
}

// Ụ tuyết tròn thấp ở mép sân
export function SnowMound({ position, r = 0.6 }) {
  return (
    <mesh position={position} scale={[r, r * 0.35, r * 0.85]} receiveShadow castShadow>
      <sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <Mat color="#ffffff" roughness={0.95} />
    </mesh>
  );
}

// Luống oải hương: hàng bụi oải hương (mô hình hạt oải hương của khu vườn) trên viền đất
function LavenderRow({ from, to, z, count = 5 }) {
  return (
    <group>
      <mesh position={[(from + to) / 2, 0.03, z]} receiveShadow>
        <boxGeometry args={[Math.abs(to - from) + 0.6, 0.06, 0.7]} />
        <Mat color="#8a6a4e" />
      </mesh>
      {Array.from({ length: count }, (_, i) => (
        <Flora key={i} create={() => createLavender()} position={[from + (i / (count - 1)) * (to - from), 0.06, z]} scale={1.35} rotation={[0, i * 1.9, 0]} />
      ))}
    </group>
  );
}

// Cầu vồng bảy dải sau chuồng, chân chìm dưới mép sân, hơi trong suốt cho dịu
const RAINBOW = ['#ff7b8a', '#ffb066', '#ffe066', '#8fe388', '#7fc8f8', '#8f9bff', '#c79be8'];
function RainbowArc() {
  return (
    <group position={[0, -2.6, -11]}>
      {RAINBOW.map((c, i) => (
        <mesh key={c}>
          <torusGeometry args={[9.6 - i * 0.44, 0.23, 8, 72, Math.PI]} />
          <meshBasicMaterial color={c} transparent opacity={0.72} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

// Bướm bay lượn quanh sân: hai cánh đập nhanh, bay theo đường cong khép kín ở độ cao 1-2.4 (không đổ bóng)
const WING_GEO = new THREE.CircleGeometry(0.13, 12).scale(1, 1.3, 1).translate(0.12, 0.04, 0);
function Butterflies({ colors, count = 5 }) {
  const refs = useRef([]);
  const flies = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        cx: [-5, 4.8, -1.5, 6.2, 1.8, -6.4][i % 6],
        cz: [2.5, 1.2, 5.2, 4.3, -2.6, -0.4][i % 6],
        rx: 1.2 + (i % 3) * 0.5,
        rz: 0.9 + (i % 2) * 0.6,
        speed: 0.35 + (i % 4) * 0.08,
        phase: i * 1.7,
        color: colors[i % colors.length],
      })),
    [colors, count],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flies.forEach((f, i) => {
      const g = refs.current[i];
      if (!g) return;
      const a = t * f.speed + f.phase;
      g.position.set(f.cx + Math.cos(a) * f.rx, 1.4 + Math.sin(a * 2.3) * 0.5, f.cz + Math.sin(a * 1.3) * f.rz);
      g.rotation.y = -a + Math.PI / 2; // hướng theo đường bay
      const flap = Math.sin(t * 16 + f.phase) * 0.9;
      g.children[0].rotation.y = flap;
      g.children[1].rotation.y = -flap;
    });
  });
  return flies.map((f, i) => (
    <group key={i} ref={(el) => (refs.current[i] = el)} scale={0.9}>
      <mesh geometry={WING_GEO}>
        <meshStandardMaterial color={f.color} side={THREE.DoubleSide} roughness={0.5} />
      </mesh>
      <mesh geometry={WING_GEO} scale={[-1, 1, 1]}>
        <meshStandardMaterial color={f.color} side={THREE.DoubleSide} roughness={0.5} />
      </mesh>
    </group>
  ));
}

// theme: khóa phong cảnh (YARD_THEMES); butterflies: màu bướm của phong cảnh
export default function YardExtras({ theme, butterflies }) {
  return (
    <group>
      {theme === 'autumn' && (
        <>
          <Pumpkin position={[2.2, 0, -3.1]} scale={1.1} turn={0.4} />
          <Pumpkin position={[2.75, 0, -2.7]} scale={0.7} color="#f2a03a" turn={1.2} />
          <Pumpkin position={[-7.0, 0, 3.4]} scale={0.9} color="#e8762a" />
          <Pumpkin position={[-6.6, 0, 3.9]} scale={0.6} color="#f5b742" turn={2} />
          <LeafPile position={[4.9, 0, -2.6]} seed={3} radius={0.75} />
          <LeafPile position={[7.0, 0, 2.6]} seed={7} radius={0.55} />
          <LeafPile position={[0, 0, 6.0]} seed={11} radius={0.6} />
        </>
      )}
      {theme === 'winter' && (
        <>
          <Snowman position={[4.9, 0, -2.6]} turn={-0.4} />
          <Snowman position={[-7.0, 0, 3.6]} scale={0.6} turn={0.5} />
          <SnowMound position={[2.3, 0, -3.1]} r={0.55} />
          <SnowMound position={[7.1, 0, 2.6]} r={0.6} />
          <SnowMound position={[0, 0, 6.0]} r={0.7} />
          <SnowMound position={[-1.3, 0, 6.1]} r={0.4} />
        </>
      )}
      {theme === 'lilac' && (
        <>
          <LavenderRow from={-1.6} to={1.6} z={6.0} count={5} />
          <LavenderRow from={4.2} to={5.6} z={-2.7} count={3} />
          <LavenderRow from={-7.2} to={-6.8} z={3.5} count={2} />
        </>
      )}
      {theme === 'rainbow' && <RainbowArc />}
      {butterflies?.length > 0 && <Butterflies colors={butterflies} />}
    </group>
  );
}
