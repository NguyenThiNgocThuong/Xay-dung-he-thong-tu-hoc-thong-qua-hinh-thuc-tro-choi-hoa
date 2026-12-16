// Công trình trang trí ở rìa sau khu vườn: lâu đài, nhà nấm, chòi gỗ, đài phun.
// Chỉ là phối cảnh (không có trong CSDL), dựng từ các khối đơn giản.
function Mat({ color, ...rest }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.85} {...rest} />;
}

function Castle({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.6, 0]}>
        <boxGeometry args={[2, 1.2, 1.7]} />
        <Mat color="#6c5f7d" />
      </mesh>
      <mesh castShadow position={[0, 2.1, 0]}>
        <boxGeometry args={[1.1, 1.8, 1.1]} />
        <Mat color="#7a6d8c" />
      </mesh>
      <mesh castShadow position={[0, 3.65, 0]}>
        <coneGeometry args={[0.85, 1.4, 6]} />
        <Mat color="#7b4fa8" />
      </mesh>
      {[
        [-1.05, '#8fbf4a'],
        [1.05, '#c4473a'],
      ].map(([x, roof]) => (
        <group key={x} position={[x, 0, 0.1]}>
          <mesh castShadow position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.38, 0.42, 2.4, 8]} />
            <Mat color="#8a7c9c" />
          </mesh>
          <mesh castShadow position={[0, 2.8, 0]}>
            <coneGeometry args={[0.5, 0.9, 8]} />
            <Mat color={roof} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.35, 0.86]}>
        <boxGeometry args={[0.5, 0.7, 0.05]} />
        <Mat color="#3a2c4a" />
      </mesh>
    </group>
  );
}

function MushroomHouse({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.55, 0.65, 1.1, 8]} />
        <Mat color="#ead7b5" />
      </mesh>
      <mesh castShadow position={[0, 1.4, 0]} scale={[1.7, 0.85, 1.7]}>
        <sphereGeometry args={[0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Mat color="#9b6fd0" />
      </mesh>
      {[
        [0.7, 1.9, 0.5],
        [-0.6, 1.85, 0.7],
        [0.1, 2.15, -0.3],
      ].map(([x, y, z]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]}>
          <sphereGeometry args={[0.14, 8, 6]} />
          <Mat color="#fff4dc" />
        </mesh>
      ))}
      <mesh position={[0, 0.35, 0.62]}>
        <boxGeometry args={[0.32, 0.55, 0.05]} />
        <Mat color="#5a3a22" />
      </mesh>
    </group>
  );
}

function Hut({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.5, 0]}>
        <boxGeometry args={[1.3, 1, 1.1]} />
        <Mat color="#8b5a2b" />
      </mesh>
      <mesh castShadow position={[0, 1.4, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.15, 0.9, 4]} />
        <Mat color="#a8452f" />
      </mesh>
      <mesh position={[0, 0.35, 0.56]}>
        <boxGeometry args={[0.3, 0.55, 0.05]} />
        <Mat color="#3b2614" />
      </mesh>
    </group>
  );
}

function Fountain({ position }) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.55, 0.7, 0.5, 8]} />
        <Mat color="#8a8f9c" />
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <cylinderGeometry args={[0.85, 0.6, 0.2, 10]} />
        <Mat color="#9aa1ae" />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.7, 0.7, 0.05, 10]} />
        <Mat color="#5bc4e8" />
      </mesh>
      <mesh castShadow position={[0, 1.05, 0]}>
        <sphereGeometry args={[0.28, 10, 8]} />
        <Mat color="#7bd16a" />
      </mesh>
      <mesh position={[0.35, 0.95, 0.15]}>
        <sphereGeometry args={[0.18, 8, 6]} />
        <Mat color="#f08fb4" />
      </mesh>
    </group>
  );
}

// Công trình nằm dọc phía sau khu vườn, lộ ra khi vùng đã mở đủ rộng; ô sát công trình bị chặn không cho trồng cây.
// unlockCols/unlockRows: cỡ vùng mở tối thiểu để công trình hiện ra (theo thứ tự các mốc cấp độ).
export const LANDMARKS = [
  { id: 'castle', Component: Castle, position: [0, 0, -3.4], cols: 9, rows: 7 },
  { id: 'hut', Component: Hut, position: [3.4, 0, -3.2], cols: 9, rows: 7 },
  { id: 'fountain', Component: Fountain, position: [-6.6, 0, -3.2], cols: 13, rows: 7 },
  { id: 'mushroom', Component: MushroomHouse, position: [6.6, 0, -3.2], cols: 13, rows: 7 },
];

export default function Landmarks({ size }) {
  return (
    <group>
      {LANDMARKS.filter((l) => size.cols >= l.cols && size.rows >= l.rows).map(({ id, Component, position }) => (
        <Component key={id} position={position} />
      ))}
    </group>
  );
}
