import { Color } from 'three';

// Cây low-poly theo loại hạt (model_key trong bảng items), 5 giai đoạn:
// seed | sprout | young | mature | bloom. Cây héo bị ngả màu nâu và nghiêng.
const STAGE_SCALE = { seed: 0, sprout: 0.35, young: 0.6, mature: 0.85, bloom: 1 };

const WITHER_COLOR = new Color('#a08a5a');

// Pha màu về nâu khô khi cây héo
function tint(hex, withered) {
  if (!withered) return hex;
  return `#${new Color(hex).lerp(WITHER_COLOR, 0.7).getHexString()}`;
}

function Mat({ color, withered }) {
  return <meshStandardMaterial color={tint(color, withered)} flatShading roughness={0.85} />;
}

function Trunk({ height = 0.3, color = '#7b5435', withered }) {
  return (
    <mesh castShadow position={[0, height / 2, 0]}>
      <cylinderGeometry args={[0.05, 0.07, height, 6]} />
      <Mat color={color} withered={withered} />
    </mesh>
  );
}

// Cây thông / phong: nhiều tầng nón xếp chồng
function ConeTree({ colors, segments = 7, withered }) {
  return (
    <group>
      <Trunk height={0.2} withered={withered} />
      {colors.map((c, i) => {
        const r = 0.4 - i * 0.09;
        return (
          <mesh key={i} castShadow position={[0, 0.3 + i * 0.28, 0]}>
            <coneGeometry args={[r, 0.46, segments]} />
            <Mat color={c} withered={withered} />
          </mesh>
        );
      })}
    </group>
  );
}

// Cây tán tròn: vài khối cầu ghép lại, có thể kèm quả
function RoundTree({ color, fruit, withered }) {
  const blobs = [
    [0, 0.72, 0, 0.3],
    [0.17, 0.58, 0.1, 0.22],
    [-0.16, 0.6, -0.08, 0.22],
    [0.02, 0.58, -0.18, 0.2],
  ];
  const fruits = [
    [0.22, 0.7, 0.2],
    [-0.2, 0.78, 0.18],
    [0.05, 0.5, 0.28],
    [-0.28, 0.58, -0.05],
  ];
  return (
    <group>
      <Trunk height={0.45} withered={withered} />
      {blobs.map(([x, y, z, r]) => (
        <mesh key={`${x}${z}`} castShadow position={[x, y, z]}>
          <icosahedronGeometry args={[r, 1]} />
          <Mat color={color} withered={withered} />
        </mesh>
      ))}
      {fruit &&
        fruits.map(([x, y, z]) => (
          <mesh key={`${x}${z}`} position={[x, y, z]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <Mat color={fruit} withered={withered} />
          </mesh>
        ))}
    </group>
  );
}

// Bụi hoa: lá xanh phía dưới, vài bông hoa 5 cánh
function FlowerBush({ petal, center = '#f2a516', withered }) {
  const flowers = [
    [0, 0.34, 0],
    [0.2, 0.26, 0.12],
    [-0.19, 0.28, 0.1],
    [0.08, 0.24, -0.2],
    [-0.1, 0.3, -0.16],
  ];
  return (
    <group>
      <mesh castShadow position={[0, 0.12, 0]} scale={[1, 0.6, 1]}>
        <icosahedronGeometry args={[0.3, 1]} />
        <Mat color="#3f9a43" withered={withered} />
      </mesh>
      {flowers.map(([x, y, z]) => (
        <group key={`${x}${z}`} position={[x, y, z]}>
          <mesh>
            <sphereGeometry args={[0.045, 8, 6]} />
            <Mat color={center} withered={withered} />
          </mesh>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075]} scale={[1, 0.6, 1]}>
                <sphereGeometry args={[0.05, 8, 6]} />
                <Mat color={petal} withered={withered} />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

// Bắp cải xanh ngọc
function Cabbage({ withered }) {
  return (
    <group>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2]} scale={[1, 0.45, 1]}>
            <sphereGeometry args={[0.17, 8, 6]} />
            <Mat color="#3aa79c" withered={withered} />
          </mesh>
        );
      })}
      <mesh castShadow position={[0, 0.27, 0]} scale={[1, 0.88, 1]}>
        <sphereGeometry args={[0.28, 12, 10]} />
        <Mat color="#6fd3c5" withered={withered} />
      </mesh>
      <mesh position={[0, 0.4, 0]} scale={[1, 0.6, 1]}>
        <sphereGeometry args={[0.13, 8, 6]} />
        <Mat color="#e6f5a0" withered={withered} />
      </mesh>
    </group>
  );
}

// Mỗi kind ứng với một model; thêm loại hạt mới chỉ cần thêm một dòng ở đây
const MODELS = {
  seed_sunflower: (w) => <FlowerBush petal="#ffd23a" withered={w} />,
  seed_tulip: (w) => <FlowerBush petal="#f7d9e6" center="#e98aa8" withered={w} />,
  seed_cactus: (w) => <Cabbage withered={w} />,
  seed_pine: (w) => <ConeTree colors={['#2a7c86', '#1f6672', '#17525e']} segments={8} withered={w} />,
  seed_maple: (w) => <ConeTree colors={['#e8783a', '#d95f26', '#c24a1a']} segments={6} withered={w} />,
  seed_orange: (w) => <RoundTree color="#3f8a4a" fruit="#ff9a2e" withered={w} />,
  seed_sakura: (w) => <RoundTree color="#f08f86" withered={w} />,
  seed_frost: (w) => <RoundTree color="#a9d6ee" withered={w} />,
  seed_lilac: (w) => <RoundTree color="#a074d8" withered={w} />,
};

export default function Plant({ kind, stage = 'seed', withered = false, position = [0, 0, 0] }) {
  const scale = STAGE_SCALE[stage] ?? 0;
  const model = MODELS[kind] ?? MODELS.seed_sunflower;

  if (scale === 0) {
    // Hạt giống: một nắm đất nhỏ trên ô
    return (
      <mesh position={[position[0], position[1] + 0.03, position[2]]} scale={[1, 0.5, 1]}>
        <icosahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color="#7a5a3c" flatShading />
      </mesh>
    );
  }

  return (
    <group position={position} rotation={[withered ? 0.15 : 0, 0, withered ? 0.22 : 0]} scale={scale}>
      {model(withered)}
    </group>
  );
}
