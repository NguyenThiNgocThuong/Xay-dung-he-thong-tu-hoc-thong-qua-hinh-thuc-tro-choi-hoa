// Vật cản trên các ô chưa mở khóa, theo kiểu nông trại (Hay Day, FarmVille...): đá tảng, gốc cây, khúc gỗ,
// bụi gai, cây chết, vũng lầy, thùng gỗ và cỏ dại. Lên cấp để "dọn" chúng và mở ô.
function rnd(i) {
  const v = Math.sin(i * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

function Mat({ color }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.9} />;
}

const SNOW = '#f6fbff';
const WOOD = '#7b5435';
const CUT = '#d9b27c';

function Boulder({ snowy }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.3, 0]} scale={[1, 0.8, 0.9]}>
        <dodecahedronGeometry args={[0.42, 0]} />
        <Mat color="#8d939b" />
      </mesh>
      <mesh castShadow position={[0.38, 0.15, 0.2]}>
        <dodecahedronGeometry args={[0.24, 0]} />
        <Mat color="#a0a6ad" />
      </mesh>
      <mesh castShadow position={[-0.3, 0.12, -0.25]}>
        <dodecahedronGeometry args={[0.2, 0]} />
        <Mat color="#7c828a" />
      </mesh>
      {snowy && (
        <mesh position={[0, 0.56, 0]} scale={[1, 0.35, 0.9]}>
          <sphereGeometry args={[0.3, 8, 6]} />
          <Mat color={SNOW} />
        </mesh>
      )}
    </group>
  );
}

function Stump({ snowy }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.27, 0.32, 0.36, 9]} />
        <Mat color={WOOD} />
      </mesh>
      <mesh position={[0, 0.37, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 0.02, 9]} />
        <Mat color={snowy ? SNOW : CUT} />
      </mesh>
      {[0, 2.1, 4.2].map((a) => (
        <mesh key={a} castShadow position={[Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3]} rotation={[0, -a, 0.5]}>
          <boxGeometry args={[0.3, 0.08, 0.1]} />
          <Mat color={WOOD} />
        </mesh>
      ))}
    </group>
  );
}

function Log({ snowy }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 1.05, 8]} />
        <Mat color={WOOD} />
      </mesh>
      {[-0.53, 0.53].map((x) => (
        <mesh key={x} position={[x, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.17, 0.17, 0.02, 8]} />
          <Mat color={CUT} />
        </mesh>
      ))}
      <mesh castShadow position={[0.1, 0.5, 0.05]} rotation={[0, 0.3, Math.PI / 2]}>
        <cylinderGeometry args={[0.15, 0.15, 0.8, 8]} />
        <Mat color="#8a6340" />
      </mesh>
      {snowy && (
        <mesh position={[0, 0.66, 0.05]} scale={[1, 0.3, 0.6]}>
          <sphereGeometry args={[0.45, 8, 6]} />
          <Mat color={SNOW} />
        </mesh>
      )}
    </group>
  );
}

function Brambles({ color }) {
  return (
    <group>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + rnd(i) * 0.6;
        const r = 0.12 + rnd(i + 9) * 0.28;
        const h = 0.45 + rnd(i + 19) * 0.45;
        return (
          <mesh
            key={i}
            castShadow
            position={[Math.cos(a) * r, h / 2, Math.sin(a) * r]}
            rotation={[Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35]}
          >
            <coneGeometry args={[0.07, h, 5]} />
            <Mat color={i % 3 === 0 ? color : '#4b3a2a'} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.12, 0]} scale={[1, 0.5, 1]}>
        <icosahedronGeometry args={[0.3, 0]} />
        <Mat color={color} />
      </mesh>
    </group>
  );
}

function DeadTree({ snowy }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.07, 0.14, 1.2, 6]} />
        <Mat color="#5b4636" />
      </mesh>
      {[
        [0.22, 0.85, 0, -0.9],
        [-0.2, 1.0, 0.05, 0.8],
        [0.05, 1.15, -0.2, -0.4],
      ].map(([x, y, z, rz]) => (
        <mesh key={`${x}${y}`} castShadow position={[x, y, z]} rotation={[0, 0, rz]}>
          <cylinderGeometry args={[0.03, 0.05, 0.55, 5]} />
          <Mat color="#5b4636" />
        </mesh>
      ))}
      {snowy && (
        <mesh position={[0, 1.2, 0]} scale={[1, 0.4, 1]}>
          <sphereGeometry args={[0.14, 8, 6]} />
          <Mat color={SNOW} />
        </mesh>
      )}
    </group>
  );
}

function Puddle() {
  return (
    <group>
      <mesh position={[0, 0.02, 0]} scale={[1, 1, 0.8]}>
        <cylinderGeometry args={[0.55, 0.58, 0.03, 12]} />
        <Mat color="#6b5440" />
      </mesh>
      <mesh position={[0, 0.045, 0]} scale={[1, 1, 0.8]}>
        <cylinderGeometry args={[0.43, 0.43, 0.02, 12]} />
        <meshStandardMaterial color="#6c9bb0" flatShading roughness={0.3} />
      </mesh>
      {[
        [0.45, 0.2],
        [-0.4, -0.2],
        [0.3, -0.35],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.22, z]}>
          <cylinderGeometry args={[0.012, 0.025, 0.44, 4]} />
          <Mat color="#6f9a4a" />
        </mesh>
      ))}
    </group>
  );
}

function Crates() {
  return (
    <group>
      <mesh castShadow position={[-0.12, 0.23, 0]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[0.5, 0.46, 0.5]} />
        <Mat color="#a8703a" />
      </mesh>
      <mesh castShadow position={[-0.08, 0.61, 0.02]} rotation={[0, -0.3, 0]}>
        <boxGeometry args={[0.36, 0.3, 0.36]} />
        <Mat color="#c08a4c" />
      </mesh>
      <mesh castShadow position={[0.36, 0.22, 0.12]}>
        <cylinderGeometry args={[0.2, 0.2, 0.44, 9]} />
        <Mat color="#7b4a22" />
      </mesh>
      <mesh position={[0.36, 0.22, 0.12]}>
        <cylinderGeometry args={[0.21, 0.21, 0.04, 9]} />
        <Mat color="#4a4f57" />
      </mesh>
    </group>
  );
}

function Weeds({ color }) {
  return (
    <group>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + rnd(i + 3);
        const r = 0.1 + rnd(i + 11) * 0.38;
        const h = 0.25 + rnd(i + 21) * 0.25;
        return (
          <mesh key={i} position={[Math.cos(a) * r, h / 2, Math.sin(a) * r]}>
            <coneGeometry args={[0.06, h, 4]} />
            <Mat color={color} />
          </mesh>
        );
      })}
    </group>
  );
}

// Loại vật cản và tỉ lệ xuất hiện (cộng dồn đến 1)
const KINDS = [
  ['boulder', 0.2],
  ['stump', 0.35],
  ['log', 0.47],
  ['brambles', 0.65],
  ['deadTree', 0.75],
  ['puddle', 0.83],
  ['crates', 0.9],
  ['weeds', 1],
];

function pickKind(seed) {
  const r = rnd(seed);
  return KINDS.find(([, upTo]) => r <= upTo)[0];
}

// position: tâm ô; seed: số cố định theo ô để vật cản không đổi giữa các lần vẽ
export default function Obstacle({ seed, position, color, snowy }) {
  const kind = pickKind(seed);
  const jitterX = (rnd(seed + 1) - 0.5) * 0.25;
  const jitterZ = (rnd(seed + 2) - 0.5) * 0.25;
  const scale = 0.9 + rnd(seed + 3) * 0.25;

  return (
    <group
      position={[position[0] + jitterX, position[1], position[2] + jitterZ]}
      rotation={[0, rnd(seed + 4) * Math.PI * 2, 0]}
      scale={scale}
    >
      {kind === 'boulder' && <Boulder snowy={snowy} />}
      {kind === 'stump' && <Stump snowy={snowy} />}
      {kind === 'log' && <Log snowy={snowy} />}
      {kind === 'brambles' && <Brambles color={color} />}
      {kind === 'deadTree' && <DeadTree snowy={snowy} />}
      {kind === 'puddle' && <Puddle />}
      {kind === 'crates' && <Crates />}
      {kind === 'weeds' && <Weeds color={color} />}
    </group>
  );
}
