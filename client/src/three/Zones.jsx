import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import Plant from './Plant.jsx';
import Obstacle from './Obstacles.jsx';
import { RIM, SPACING, lockedTint, makeRimBlocks, rimBushes } from './layout.js';
import { Flora } from './sceneKit.jsx';
import { createShrubs, grassGroundTexture } from './flora.js';
import { IslandBase, StaticBake, WoodBridge, WoodFence } from './islandKit.jsx';
import { TILE_GEO } from './tiles.js';
import { PlotField } from './plots.jsx';
import { ZONES, isZoneUnlocked } from '../data/gardenZones.js';

const GAP = 1.5; // khoảng cách giữa khu chính và khu mở rộng, nối bằng cầu gỗ
const BRIDGE_WIDTH = 1.7;
// Cạnh của khu mở rộng quay về phía khu chính (chừa lối vào đầu cầu ở giữa cạnh này)
const FACING = { left: 'right', right: 'left', front: 'back', back: 'front' };
export const BRIDGE_GAP_HALF = 1.15; // nửa bề rộng lối chừa trong hàng bụi viền ở đầu cầu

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
  return <WoodFence edges={edges} />;
}

// Cầu gỗ nối khu chính với khu mở rộng; khi khóa thì chắn bằng một cổng gỗ có xà ngang
function Bridge({ zone, mainW, mainD, locked }) {
  const horizontal = zone.side === 'left' || zone.side === 'right'; // cầu chạy dọc trục x
  const sign = zone.side === 'left' || zone.side === 'back' ? -1 : 1;
  const a = (horizontal ? mainW : mainD) / 2 - 0.35; // gối lên mép hai đảo
  const b = a + GAP + 0.7;
  const from = horizontal ? [sign * a, 0] : [0, sign * a];
  const to = horizontal ? [sign * b, 0] : [0, sign * b];
  const mid = (a + b) / 2;
  const gatePos = horizontal ? [sign * mid, 0, 0] : [0, 0, sign * mid];

  return (
    <group>
      <WoodBridge from={from} to={to} width={BRIDGE_WIDTH} />
      {locked && (
        <group position={gatePos} rotation={[0, horizontal ? Math.PI / 2 : 0, 0]}>
          {[-1, 1].map((k) => (
            <mesh key={k} castShadow position={[k * BRIDGE_WIDTH * 0.5, 0.45, 0]}>
              <cylinderGeometry args={[0.08, 0.09, 0.9, 8]} />
              <meshStandardMaterial color="#7b4a22" roughness={0.9} />
            </mesh>
          ))}
          {/* hai thanh chéo chắn lối như cổng trang trại */}
          {[-1, 1].map((k) => (
            <mesh key={k} castShadow position={[0, 0.42, 0]} rotation={[0, 0, k * 0.42]}>
              <boxGeometry args={[BRIDGE_WIDTH * 1.05, 0.09, 0.07]} />
              <meshStandardMaterial color="#c58a4a" roughness={0.9} />
            </mesh>
          ))}
          <mesh castShadow position={[0, 0.78, 0]}>
            <boxGeometry args={[BRIDGE_WIDTH + 0.2, 0.1, 0.1]} />
            <meshStandardMaterial color="#a8703a" roughness={0.9} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Zone({ zone, level, mainW, mainD, rimColor, rockColor, soilColor, lipColor, lawnTint, plotLook, wildColor, shrub, plants }) {
  const locked = !isZoneUnlocked(zone, level);
  const { w, d, position } = zoneLayout(zone, mainW, mainD);
  const slots = useMemo(() => getZoneSlots(zone), [zone]);
  const rim = useMemo(
    () => makeRimBlocks(w, d, zone.level * 10, [{ side: FACING[zone.side], at: 0, half: BRIDGE_GAP_HALF }]),
    [w, d, zone.level, zone.side],
  );
  const top = locked ? lockedTint(zone.top) : zone.top;
  const zonePlants = plants.filter((p) => p.zone === zone.id);

  return (
    <>
      <StaticBake deps={[locked]}>
        <Bridge zone={zone} mainW={mainW} mainD={mainD} locked={locked} />
      </StaticBake>
      <group position={position}>
        {/* Phần tĩnh của khu (đất, ô khóa, viền, vật cản, hàng rào) gộp thành vài mesh */}
        <StaticBake deps={[locked, shrub, rimColor, lipColor, lawnTint, rockColor, wildColor]}>
        <IslandBase
          w={w}
          d={d}
          top={top}
          lip={locked ? lockedTint(lipColor) : lipColor}
          soil={soilColor}
          rock={rockColor}
          seed={zone.level}
          lawn={!locked && shrub ? grassGroundTexture(Math.round(w / 2), Math.round(d / 2)) : null}
          lawnTint={lawnTint}
        />

        {/* Khu đã mở là thảm cỏ liền; khu còn khóa lát ô tối màu */}
        {locked && slots.map(([x, y]) => {
          const [px, , pz] = zoneSlotToPosition(zone, x, y);
          const color = (x + y) % 2 ? zone.tile : zone.top;
          return (
            <mesh key={`${x}-${y}`} receiveShadow geometry={TILE_GEO} position={[px, 0, pz]}>
              <meshStandardMaterial color={locked ? lockedTint(color) : color} roughness={0.9} />
            </mesh>
          );
        })}

        {shrub ? (
          // Xuân, thu: bụi cây phủ lá thật; khu còn khóa thì lá ngả xám
          <Flora
            deps={[shrub, locked, rim]}
            create={() =>
              createShrubs(rimBushes(rim), {
                palette: locked ? shrub.palette.map(lockedTint) : shrub.palette,
                core: locked ? lockedTint(shrub.core) : shrub.core,
                density: locked ? 120 : 200, // khu mở rộng ở xa, còn khóa thì thưa lá hơn cho nhẹ
                seed: zone.level,
                flowers: locked ? [] : shrub.flowers ?? [],
              })
            }
          />
        ) : (
          rim.map(({ id, x, z, s, h }) => (
            <mesh key={id} castShadow position={[x, 0.2, z]} scale={[s, h * s, s]}>
              <icosahedronGeometry args={[0.7, 0]} />
              <meshStandardMaterial color={locked ? lockedTint(rimColor) : rimColor} flatShading />
            </mesh>
          ))
        )}

        {locked && (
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
          </>
        )}
        </StaticBake>

        {locked ? (
          <>
            <Html position={[0, 2.6, 0]} center distanceFactor={14} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
              <div className="whitespace-nowrap rounded-2xl border-2 border-white bg-ink-900/85 px-4 py-2 text-center text-sm font-extrabold text-white shadow-lg">
                🔒 {zone.label}
                <div className="text-xs text-gold-500">Mở ở cấp {zone.level}</div>
              </div>
            </Html>
          </>
        ) : (
          <>
            {/* Ô trồng kiểu nông trại: ô cỏ nổi, ô có cây thành luống đất */}
            <PlotField
              look={plotLook}
              cells={slots.map(([x, y]) => {
                const [px, , pz] = zoneSlotToPosition(zone, x, y);
                return { key: `${x}-${y}`, x: px, z: pz, plant: zonePlants.find((p) => p.x === x && p.y === y) ?? null };
              })}
            />
            {zonePlants.map((p) => (
              <Plant key={p.id} kind={p.kind} stage={p.stage} withered={p.withered} dead={p.dead} position={zoneSlotToPosition(zone, p.x, p.y)} />
            ))}
          </>
        )}
      </group>
    </>
  );
}

// Toàn bộ khu mở rộng quanh khu vườn chính. plants có thể chứa cây của các khu (p.zone = id khu).
export default function Zones({ level, mainW, mainD, rimColor, rockColor, soilColor, lipColor, lawnTint, plotLook, wildColor, shrub = null, plants = [] }) {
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
          soilColor={soilColor}
          lipColor={lipColor}
          lawnTint={lawnTint}
          plotLook={plotLook}
          wildColor={wildColor}
          shrub={shrub}
          plants={plants}
        />
      ))}
    </group>
  );
}
