import { useMemo } from 'react';
import { createCactus, createLavender, createLotus, createRoseBush, createSunflower, createTree, createTulipClump } from './flora.js';
import { hash } from './layout.js';
import { PLOT_TOP } from './plots.jsx';

// Cây trồng theo loại hạt (model_key trong bảng items), dựng chân thật bằng flora.js (thân cành, lá, hoa thật, lắc theo gió).
// 5 giai đoạn: seed | sprout | young | mature | bloom, mỗi giai đoạn một hình dạng riêng (flora.js nhận `stage`):
//   sprout = cây mầm (lá mầm, vỏ hạt/củ), young = cây non chỉ có lá, mature = cây đủ lá có nụ (chưa nở), bloom = ra hoa.
// Cây héo ngả màu nâu khô và nghiêng; cây chết chỉ còn cành khô (DeadPlant).
// Cây đứng trên mặt luống đất (PLOT_TOP); luống và màu đất theo độ ẩm vẽ ở plots.jsx.
// Mô hình từng giai đoạn đã dựng đúng cỡ (mầm nhỏ, cây non thấp hơn); thu phóng thêm chút để cây lớn dần rõ hơn
const STAGE_SCALE = { seed: 0, sprout: 1.7, young: 0.85, mature: 0.95, bloom: 1 };
// Sen mọc trong vũng nước đúng cỡ luống: không thu phóng theo giai đoạn (vũng nước phải giữ nguyên), mô hình từng
// giai đoạn của sen đã tự lớn dần (lá cuộn nhỏ -> lá nổi -> nụ -> hoa)
const FIXED_SIZE = new Set(['seed_lotus', 'seed_orange']);

const MOON_TULIPS = ['#c9b6f2', '#b8e2f7', '#f4efe2', '#a99be6', '#dfe9ff'];

// Mỗi kind ứng với một hàm dựng; thêm loại hạt mới chỉ cần thêm một dòng ở đây
const MODELS = {
  seed_sunflower: (withered, stage) => createSunflower({ withered, stage }),
  seed_tulip: (withered, stage) => createTulipClump({ withered, stage }),
  seed_cactus: (withered, stage) => createCactus({ withered, stage }),
  seed_rose: (withered, stage) => createRoseBush({ color: '#f06a9e', seed: 3, withered, stage }), // bụi hoa hồng màu hồng
  seed_pine: (withered, stage) => createRoseBush({ color: '#f06a9e', seed: 3, withered, stage }), // khóa cũ (CSDL chưa chạy migration dot3_seed_rose.sql)
  seed_maple: (withered, stage) => createTree('maple', { withered, stage }),
  seed_lotus: (withered, stage) => createLotus({ withered, stage }), // hoa sen trong vũng nước nhỏ trên luống
  seed_orange: (withered, stage) => createLotus({ withered, stage }), // khóa cũ (CSDL chưa chạy migration dot3_seed_lotus.sql)
  seed_sakura: (withered, stage) => createTree('sakura', { withered, stage }),
  seed_frost: (withered, stage) => createTree('frost', { withered, stage }),
  seed_lilac: (withered, stage) => createTree('lilac', { withered, stage }),
  // Hạt độc quyền từ quà mốc thú cưng (không bán ở cửa hàng)
  seed_rose_gold: (withered, stage) => createRoseBush({ color: '#f5b833', seed: 7, withered, stage }), // hồng vàng ánh kim
  seed_rainbow: (withered, stage) => createTree('rainbow', { withered, stage }), // cây hoa cầu vồng
  seed_moon_tulip: (withered, stage) => createTulipClump({ withered, stage, colors: MOON_TULIPS }), // tulip ánh trăng
  seed_lavender: (withered, stage) => createLavender({ withered, stage }), // bụi oải hương
};
// Mỗi luống một cây, cây to dần theo giai đoạn (STAGE_SCALE) và khi ra hoa phủ gần kín luống. SIZE = hệ số cỡ riêng
// từng loại để cây nhỏ (hoa, xương rồng) và cây thân gỗ cùng lấp đầy luống khi trưởng thành.
const SIZE = {
  seed_sunflower: 1.9,
  seed_tulip: 1.75,
  seed_cactus: 1.85,
  seed_rose: 1.35,
  seed_lotus: 1.15, // vũng nước (bán kính 0.35) vừa trong luống rộng 0.9
  seed_orange: 1.15,
  seed_pine: 1.35,
  seed_rose_gold: 1.35,
  seed_moon_tulip: 1.75,
  seed_lavender: 1.6,
};
const DEFAULT_SIZE = 1.4; // cây thân gỗ: anh đào, phong, cam, sương, tử đinh hương

// Cây ra hoa dựng sẵn cỡ chuẩn (dùng cho chậu hoa trang trí ở sân thú cưng): { model, scale }
export function bloomModel(kind) {
  const make = MODELS[kind] ?? MODELS.seed_sunflower;
  return { model: make(false, 'bloom'), scale: SIZE[kind] ?? DEFAULT_SIZE };
}

// Hoa hướng dương luôn quay mặt về phía trước; các cây khác xoay ngẫu nhiên (cố định theo ô) cho đỡ giống nhau
const FACE_FRONT = new Set(['seed_sunflower']);

// Cây chết: thân khô gãy với vài cành trụi, dùng chung cho mọi loại hạt
const TWIGS = [
  { p: [0, 0.2, 0], r: [0.08, 0, 0.14], h: 0.42, w: 0.032 },
  { p: [0.07, 0.36, 0], r: [0, 0, -0.85], h: 0.24, w: 0.018 },
  { p: [-0.1, 0.32, 0.03], r: [0.3, 0, 0.95], h: 0.2, w: 0.016 },
  { p: [0.2, 0.03, 0.14], r: [0, 0.6, 1.5], h: 0.24, w: 0.018 },
];
function DeadPlant({ position, turn }) {
  return (
    <group position={position} rotation={[0, turn, 0]} scale={1.35}>
      {TWIGS.map((t, i) => (
        <mesh key={i} position={t.p} rotation={t.r} castShadow>
          <cylinderGeometry args={[t.w * 0.45, t.w, t.h, 7]} />
          <meshStandardMaterial color="#6f6257" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

export default function Plant({ kind, stage = 'seed', withered = false, dead = false, position = [0, 0, 0] }) {
  const stageK = FIXED_SIZE.has(kind) && stage !== 'seed' ? 1 : (STAGE_SCALE[stage] ?? 0);
  const scale = stageK * (SIZE[kind] ?? DEFAULT_SIZE);
  const top = position[1] - 0.05 + PLOT_TOP; // slotToPosition trả y = 0.05
  const make = MODELS[kind] ?? MODELS.seed_sunflower;
  const model = useMemo(() => (scale === 0 || dead ? null : make(withered, stage)), [make, withered, stage, scale === 0, dead]); // eslint-disable-line react-hooks/exhaustive-deps

  if (dead) return <DeadPlant position={[position[0], top, position[2]]} turn={hash(position[0] * 7.3 + position[2] * 3.1) * Math.PI * 2} />;
  if (!model) {
    // Hạt giống: ụ đất nhỏ vừa lấp hạt giữa luống
    return (
      <mesh position={[position[0], top + 0.01, position[2]]} scale={[1, 0.45, 1]}>
        <icosahedronGeometry args={[0.08, 1]} />
        <meshStandardMaterial color="#5e3d22" roughness={1} />
      </mesh>
    );
  }

  const turn = FACE_FRONT.has(kind) ? 0 : hash(position[0] * 7.3 + position[2] * 3.1) * Math.PI * 2;
  return (
    <group position={[position[0], top, position[2]]} rotation={[withered ? 0.15 : 0, turn, withered ? 0.22 : 0]} scale={scale}>
      <primitive object={model} />
    </group>
  );
}
