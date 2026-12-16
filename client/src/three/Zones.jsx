import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import Plant from './Plant.jsx';
import Obstacle from './Obstacles.jsx';
import { RIM, SPACING, lockedTint, makeRimBlocks } from './layout.js';
import { ZONES, isZoneUnlocked } from '../data/gardenZones.js';

const GAP = 1.5; // khoảng cách giữa khu chính và khu mở rộng, nối bằng cầu gỗ
const BRIDGE_WIDTH = 2.2;

// Kích thước và vị trí tâm của một khu mở rộng, đặt sát khu vườn chính theo hướng zone.side
export function zoneLayout(zone, mainW, mainD) {
  const w = zone.cols * SPACING + RIM * 2;
  const d = zone.rows * SPACING + RIM * 2;
  const position = {
    left: [-(mainW / 2 + GAP + w / 2), 0, 0],
    right: [mainW / 2 + GAP + w / 2, 0, 0],
    front: [0, 0, mainD / 2 + GAP + d / 2],
    back: [0, 0, -(mainD / 2 + GAP + d / 2)],
  }[zone.side];
  return { w, d, position };
}

// Tọa độ ô (x, y) trong khu mở rộng -> vị trí 3D tính từ tâm khu đó
export function zoneSlotToPosition(zone, x, y) {
  return [(x - (zone.cols - 1) / 2) * SPACING, 0.05, (y - (zone.rows - 1) / 2) * SPACING];
}

export function getZoneSlots(zone) {
  return Array.from({ length: zone.cols * zone.rows }, (_, i) => [i % zone.cols, Math.floor(i / zone.cols)]);
}

// Hàng rào gỗ bao quanh khu bị khóa
function PerimeterFence({ w, d }) {
  const edges = [
    { cx: 0, cz: -d / 2 + 0.1, len: w - 0.2, alongX: true },
    { cx: 0, cz: d / 2 - 0.1, len: w - 0.2, alongX: true },
    { cx: -w / 2 + 0.1, cz: 0, len: d - 0.2, alongX: false },
    { cx: w / 2 - 0.1, cz: 0, len: d - 0.2, alongX: false },
  ];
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

// Cầu gỗ nối khu chính với khu mở rộng; khi khóa thì chắn bằng một cổng gỗ
function Bridge({ zone, mainW, mainD, locked }) {
  const horizontal = zone.side === 'left' || zone.side === 'right'; // cầu chạy dọc trục x
  const sign = zone.side === 'left' || zone.side === 'back' ? -1 : 1;
  const mid = (horizontal ? mainW : mainD) / 2 + GAP / 2;
  const position = horizontal ? [sign * mid, -0.06, 0] : [0, -0.06, sign * mid];
  const length = GAP + 0.6;

  return (
    <group position={position}>
      <mesh receiveShadow>
        <boxGeometry args={horizontal ? [length, 0.12, BRIDGE_WIDTH] : [BRIDGE_WIDTH, 0.12, length]} />
        <meshStandardMaterial color="#b98a55" flatShading />
      </mesh>
      {locked && (
        <group position={[0, 0.06, 0]}>
          {[-1, 1].map((k) => (
            <mesh key={k} castShadow position={horizontal ? [0, 0.35, k * BRIDGE_WIDTH * 0.5] : [k * BRIDGE_WIDTH * 0.5, 0.35, 0]}>
              <boxGeometry args={[0.14, 0.7, 0.14]} />
              <meshStandardMaterial color="#7b4a22" flatShading />
            </mesh>
          ))}
          {[0.25, 0.5].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <boxGeometry args={horizontal ? [0.08, 0.08, BRIDGE_WIDTH] : [BRIDGE_WIDTH, 0.08, 0.08]} />
              <meshStandardMaterial color="#c58a4a" flatShading />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

function Zone({ zone, level, mainW, mainD, rimColor, rockColor, wildColor, plants }) {
  const locked = !isZoneUnlocked(zone, level);
  const { w, d, position } = zoneLayout(zone, mainW, mainD);
  const slots = useMemo(() => getZoneSlots(zone), [zone]);
  const rim = useMemo(() => makeRimBlocks(w, d, zone.level * 10), [w, d, zone.level]);
  const top = locked ? lockedTint(zone.top) : zone.top;

  return (
    <>
      <Bridge zone={zone} mainW={mainW} mainD={mainD} locked={locked} />
      <group position={position}>
        {[
          [1, 0.8, -0.65],
          [0.82, 0.8, -1.4],
          [0.62, 0.7, -2.1],
        ].map(([k, h, y]) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[w * k, h, d * k]} />
            <meshStandardMaterial color={rockColor} flatShading />
          </mesh>
        ))}
        <mesh receiveShadow position={[0, -0.2, 0]}>
          <boxGeometry args={[w, 0.4, d]} />
          <meshStandardMaterial color={top} flatShading />
        </mesh>

        {slots.map(([x, y]) => {
          const [px, , pz] = zoneSlotToPosition(zone, x, y);
          const color = (x + y) % 2 ? zone.tile : zone.top;
          return (
            <mesh key={`${x}-${y}`} receiveShadow position={[px, 0.02, pz]}>
              <boxGeometry args={[SPACING - 0.08, 0.04, SPACING - 0.08]} />
              <meshStandardMaterial color={locked ? lockedTint(color) : color} flatShading />
            </mesh>
          );
        })}

        {rim.map(({ id, x, z, s, h }) => (
          <mesh key={id} castShadow position={[x, 0.2, z]} scale={[s, h * s, s]}>
            <icosahedronGeometry args={[0.7, 0]} />
            <meshStandardMaterial color={locked ? lockedTint(rimColor) : rimColor} flatShading />
          </mesh>
        ))}

        {locked ? (
          <>
            {slots
              .filter(([x, y]) => (x + y) % 2 === 0)
              .map(([x, y]) => (
                <Obstacle
                  key={`o-${x}-${y}`}
                  seed={zone.level * 100 + x * 13 + y * 7}
                  position={zoneSlotToPosition(zone, x, y)}
                  color={wildColor}
                  snowy={false}
                />
              ))}
            <PerimeterFence w={w} d={d} />
            <Html position={[0, 2.6, 0]} center distanceFactor={14} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
              <div className="whitespace-nowrap rounded-2xl border-2 border-white bg-ink-900/85 px-4 py-2 text-center text-sm font-extrabold text-white shadow-lg">
                🔒 {zone.label}
                <div className="text-xs text-gold-500">Mở ở cấp {zone.level}</div>
              </div>
            </Html>
          </>
        ) : (
          plants
            .filter((p) => p.zone === zone.id)
            .map((p) => (
              <Plant
                key={p.id}
                kind={p.kind}
                stage={p.stage}
                withered={p.withered}
                position={zoneSlotToPosition(zone, p.x, p.y)}
              />
            ))
        )}
      </group>
    </>
  );
}

// Toàn bộ khu mở rộng quanh khu vườn chính. plants có thể chứa cây của các khu (p.zone = id khu).
export default function Zones({ level, mainW, mainD, rimColor, rockColor, wildColor, plants = [] }) {
  return (
    <group>
      {ZONES.map((zone) => (
        <Zone
          key={zone.id}
          zone={zone}
          level={level}
          mainW={mainW}
          mainD={mainD}
          rimColor={rimColor}
          rockColor={rockColor}
          wildColor={wildColor}
          plants={plants}
        />
      ))}
    </group>
  );
}
