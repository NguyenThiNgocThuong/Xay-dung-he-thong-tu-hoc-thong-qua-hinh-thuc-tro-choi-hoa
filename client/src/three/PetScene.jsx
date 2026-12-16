import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import Pet from './Pet.jsx';

// Sân nhà của thú cưng, theo phong cách pastel: nhà nhỏ mái hồng, cây anh đào, đường lát đá,
// đài phun nước, bồn hoa, giếng nước và hàng rào cây xanh ngọc.
function Mat({ color, ...rest }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.9} {...rest} />;
}

const PINK = ['#f7b6c8', '#f4a3bb', '#fbc9d6'];

function Sakura({ position, scale = 1 }) {
  const blobs = [
    [0, 2.3, 0, 1.15],
    [0.95, 1.85, 0.3, 0.85],
    [-0.95, 1.95, -0.2, 0.9],
    [0.2, 1.75, -0.95, 0.85],
    [-0.2, 1.7, 0.95, 0.8],
    [0.4, 3.0, 0.2, 0.75],
  ];
  return (
    <group position={position} scale={scale}>
      <mesh castShadow position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.18, 0.3, 1.6, 7]} />
        <Mat color="#8a5a44" />
      </mesh>
      {blobs.map(([x, y, z, r], i) => (
        <mesh key={i} castShadow position={[x, y, z]}>
          <icosahedronGeometry args={[r, 1]} />
          <Mat color={PINK[i % PINK.length]} />
        </mesh>
      ))}
    </group>
  );
}

function Cottage({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 1.1, 0]}>
        <boxGeometry args={[3.4, 2.2, 2.6]} />
        <Mat color="#f6e6c8" />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[3.5, 0.5, 2.7]} />
        <Mat color="#e7c79b" />
      </mesh>
      {/* Mái hồng hình chóp bốn mặt kéo dài theo chiều ngang */}
      <mesh castShadow position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.45, 1, 1.05]}>
        <coneGeometry args={[2.05, 1.7, 4]} />
        <Mat color="#e5668a" />
      </mesh>
      <mesh castShadow position={[1.0, 3.4, -0.3]}>
        <boxGeometry args={[0.4, 0.9, 0.4]} />
        <Mat color="#d9b88f" />
      </mesh>
      {/* Cửa tím có vòm */}
      <mesh position={[0, 0.7, 1.31]}>
        <boxGeometry args={[0.75, 1.2, 0.08]} />
        <Mat color="#9b6fd0" />
      </mesh>
      <mesh position={[0, 1.3, 1.31]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.375, 0.375, 0.08, 10]} />
        <Mat color="#9b6fd0" />
      </mesh>
      {[-1.1, 1.1].map((x) => (
        <group key={x} position={[x, 1.2, 1.31]}>
          <mesh position={[0, 0, -0.02]}>
            <boxGeometry args={[0.75, 0.85, 0.06]} />
            <Mat color="#f08fb0" />
          </mesh>
          <mesh>
            <boxGeometry args={[0.55, 0.65, 0.08]} />
            <Mat color="#9fdcef" />
          </mesh>
          <mesh position={[0, -0.55, 0.1]}>
            <boxGeometry args={[0.8, 0.18, 0.2]} />
            <Mat color="#8a5a44" />
          </mesh>
          {[-0.25, 0, 0.25].map((fx, i) => (
            <mesh key={fx} position={[fx, -0.4, 0.12]}>
              <sphereGeometry args={[0.09, 6, 5]} />
              <Mat color={['#ff8fb4', '#fff3a8', '#c6a2f0'][i]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Dây leo bên hông nhà */}
      {[
        [1.75, 1.6, 0.2, 0.45],
        [1.7, 0.9, 0.5, 0.35],
        [-1.75, 1.8, -0.2, 0.4],
      ].map(([x, y, z, r]) => (
        <mesh key={`${x}${y}`} position={[x, y, z]}>
          <icosahedronGeometry args={[r, 0]} />
          <Mat color="#5cbf7a" />
        </mesh>
      ))}
    </group>
  );
}

function Well({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.8, 0.9, 0.8, 10]} />
        <Mat color="#efdcc0" />
      </mesh>
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.05, 10]} />
        <Mat color="#8fd8ea" />
      </mesh>
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} castShadow position={[x, 1.3, 0]}>
          <boxGeometry args={[0.1, 1.3, 0.1]} />
          <Mat color="#8a5a44" />
        </mesh>
      ))}
      <mesh castShadow position={[0, 2.2, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.2, 1, 0.9]}>
        <coneGeometry args={[1.0, 0.8, 4]} />
        <Mat color="#e5668a" />
      </mesh>
    </group>
  );
}

function Fountain({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.25, 0]}>
        <cylinderGeometry args={[1.25, 1.35, 0.5, 18]} />
        <Mat color="#7fd6d9" />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[1.3, 1.3, 0.08, 18]} />
        <Mat color="#f7efe0" />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[1.08, 1.08, 0.06, 18]} />
        <meshStandardMaterial color="#aef0f2" roughness={0.25} />
      </mesh>
      <mesh castShadow position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.16, 0.22, 0.9, 8]} />
        <Mat color="#f7efe0" />
      </mesh>
      <mesh castShadow position={[0, 1.45, 0]}>
        <cylinderGeometry args={[0.55, 0.3, 0.22, 12]} />
        <Mat color="#7fd6d9" />
      </mesh>
      <mesh castShadow position={[0, 1.8, 0]}>
        <sphereGeometry args={[0.22, 10, 8]} />
        <Mat color="#f9d9c8" />
      </mesh>
      {[-0.22, 0.22].map((x) => (
        <mesh key={x} position={[x, 1.78, -0.1]} scale={[0.5, 1, 0.3]}>
          <sphereGeometry args={[0.2, 8, 6]} />
          <Mat color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

// Bồn hoa viền đá: tulip nhiều màu hoặc cẩm tú cầu
function FlowerBed({ position, kind }) {
  const w = 2.8;
  const d = 1.9;
  const tulipColors = ['#ff8c42', '#ffd23a', '#f58fb0'];
  const hydrangea = ['#9b7be0', '#7fa2f0', '#b58cf0'];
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
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[w - 0.2, 0.2, d - 0.2]} />
        <Mat color="#9a6b4a" />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const x = -w / 2 + 0.45 + (i % 4) * ((w - 0.9) / 3);
        const z = -d / 2 + 0.45 + Math.floor(i / 4) * ((d - 0.9) / 2);
        if (kind === 'tulip') {
          return (
            <group key={i} position={[x, 0.2, z]}>
              <mesh position={[0, 0.25, 0]}>
                <cylinderGeometry args={[0.025, 0.025, 0.5, 4]} />
                <Mat color="#4fae5a" />
              </mesh>
              <mesh position={[0, 0.55, 0]}>
                <sphereGeometry args={[0.13, 8, 6]} />
                <Mat color={tulipColors[i % 3]} />
              </mesh>
            </group>
          );
        }
        return (
          <mesh key={i} position={[x, 0.38, z]}>
            <icosahedronGeometry args={[0.24, 1]} />
            <Mat color={hydrangea[i % 3]} />
          </mesh>
        );
      })}
    </group>
  );
}

// Hàng rào cây xanh ngọc điểm hoa nhỏ
function Hedge({ from, to }) {
  const n = Math.round(Math.abs(to - from) / 0.8);
  return (
    <group>
      {Array.from({ length: n + 1 }, (_, i) => {
        const x = from + (i / n) * (to - from);
        return (
          <group key={i} position={[x, 0, 0]}>
            <mesh castShadow position={[0, 0.4, 0]} scale={[1, 0.85, 1]}>
              <icosahedronGeometry args={[0.5, 1]} />
              <Mat color={i % 2 ? '#52bdb4' : '#44aaa4'} />
            </mesh>
            <mesh position={[0.1, 0.85, 0.2]}>
              <sphereGeometry args={[0.07, 6, 5]} />
              <Mat color={i % 3 === 0 ? '#ffffff' : '#ffb3cf'} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// Đường lát đá be từ cửa nhà tới đài phun nước, rẽ một nhánh sang bồn hoa phải
const PATH_STONES = [
  ...Array.from({ length: 8 }, (_, i) => {
    const z = -2.8 + i * 0.5;
    return [Math.sin(z * 0.9) * 0.6, z, 0.85];
  }),
  [2.1, 2.2, 0.8],
  [2.8, 2.5, 0.75],
  [3.5, 2.9, 0.7],
];

function Ground() {
  return (
    <group>
      <mesh position={[0, -1.1, 0]}>
        <boxGeometry args={[15, 1.8, 12]} />
        <Mat color="#9a7a62" />
      </mesh>
      <mesh receiveShadow position={[0, -0.2, 0]}>
        <boxGeometry args={[16, 0.4, 13]} />
        <Mat color="#bde8c5" />
      </mesh>
      {PATH_STONES.map(([x, z, r]) => (
        <mesh key={`${x}${z}`} receiveShadow position={[x, 0.02, z]}>
          <cylinderGeometry args={[r, r, 0.05, 9]} />
          <Mat color="#f3dcbc" />
        </mesh>
      ))}
      <mesh receiveShadow position={[0, 0.02, 0.6]}>
        <cylinderGeometry args={[2.1, 2.1, 0.05, 20]} />
        <Mat color="#f3dcbc" />
      </mesh>
    </group>
  );
}

export default function PetScene({ pet }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 9, 14.5], fov: 38 }}
      style={{ background: 'linear-gradient(#ffe1ec 0%, #eaf7ef 55%, #cdeedb 100%)' }}
    >
      <hemisphereLight args={['#fff5f0', '#a8d8b8', 1.0]} />
      <directionalLight
        castShadow
        position={[6, 12, 8]}
        intensity={1.5}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />

      <Ground />
      <Cottage position={[0, 0, -4.4]} />
      <Well position={[-4.6, 0, -2.6]} />
      <Fountain position={[0, 0, 0.6]} />
      <FlowerBed position={[4.2, 0, 2.0]} kind="tulip" />
      <FlowerBed position={[-4.2, 0, 2.2]} kind="hydrangea" />

      <group position={[0, 0, -1.5]}>
        <Hedge from={-7.2} to={-1.8} />
        <Hedge from={1.8} to={7.2} />
      </group>
      <group position={[0, 0, 5.8]}>
        <Hedge from={-7.2} to={-2.4} />
        <Hedge from={2.4} to={7.2} />
      </group>

      <Sakura position={[-6.6, 0, -4.2]} scale={1.5} />
      <Sakura position={[6.6, 0, -4.4]} scale={1.6} />
      <Sakura position={[-6.9, 0, 0.6]} scale={1.3} />
      <Sakura position={[6.9, 0, 0.2]} scale={1.4} />
      <Sakura position={[-3.2, 0, -4.8]} scale={1.0} />
      <Sakura position={[3.4, 0, -5.0]} scale={1.1} />

      <Pet stage={pet.stage} mood={pet.mood} position={[0, 0.05, 3.1]} />

      <OrbitControls
        enablePan={false}
        target={[0, 1, 0.5]}
        minDistance={6}
        maxDistance={26}
        minPolarAngle={0.4}
        maxPolarAngle={1.4}
      />
    </Canvas>
  );
}
