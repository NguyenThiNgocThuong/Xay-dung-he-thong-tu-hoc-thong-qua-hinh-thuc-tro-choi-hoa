import { stageLook } from './stageLook.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box3, CanvasTexture, Group, SRGBColorSpace, Shape, Vector3 } from 'three';
import { createPortal, useFrame } from '@react-three/fiber';
import { createBunny } from './Bunny.js';
import { createPuppy } from './Puppy.js';
import { createHamster } from './Hamster.js';
import { createCat } from './Cat.js';
import { HEAD_K, createCradle } from './Cradle.js';
import { wardrobeGroupOf } from '../data/petMilestones.js';
import { createBackpack, createBellCollar, createBow, createCrown, createFlowerCrown, createHalo, createStarGlasses, createPoncho, createScarf, createWings } from './accessories3d.js';

// Đồ mặc từ cổ (khăn, poncho, vòng cổ chuông, balo): cùng chỗ gắn và cùng cách chỉnh theo loài
const NECK_BUILD = { acc_scarf: createScarf, acc_poncho: createPoncho, acc_bell: createBellCollar, acc_backpack: createBackpack, acc_wings: createWings };
// Đồ đeo sau lưng: đặt theo số đo lưng của loài (FIT.bag)
const BACK_WEAR = new Set(['acc_backpack', 'acc_wings']);
const NECK_WEAR = new Set(Object.keys(NECK_BUILD));
import { clearPath, newWanderState, pickTarget, stepWander, wrapAngle } from './wander.js';
import { REACTIONS, easeInOut, touchPart } from './petReactions.js';

// Thú cưng: giai đoạn trứng là quả trứng low-poly, khi nở thành loài người dùng đã chọn (pets.species):
//   bunny = "Thỏ Cúc Họa Mi" (three/Bunny.js: thỏ trắng lông xù, áo len xanh, từ teen ôm bó cúc họa mi)
//   dog   = "Cún Bông" (three/Puppy.js: cún Phốc Sóc trắng lông bông, tai dựng, mắt xanh tròn, thè lưỡi cười, nhìn theo con trỏ)
//   hamster = "Bé Hamster" (three/Hamster.js: khối tròn lông cam trắng, "Chơi" thì ôm hạt gặm, má phồng)
//   cat   = "Mèo Bông Tuyết" (three/Cat.js: mèo con trắng lông xù, mắt xanh to, nơ hồng chấm bi, vòng cổ trái tim, "Chơi" thì giơ tay vẫy chào)
// stage: egg | baby | teen | adult  -  mood: happy | normal | hungry | sad
const EGG_SCALE = 0.85;

// Số đo phụ kiện của từng loài, tính trong khung đầu của chính loài đó (mỗi loài đầu/cổ/lưng to nhỏ khác nhau):
//   neck: vòng cổ, tâm [y, z], bán kính ngang r (tính cả lớp lông), depth = độ sâu/độ ngang (cổ dẹt hay tròn),
//         tilt = độ nghiêng (dương: phía trước thấp xuống, cho loài cổ chồm về trước như cún, mèo);
//         neckBy: chỉnh riêng một món (vd vòng chuông mảnh đeo cao hơn khăn)
//   head: chỗ đặt đồ đội/cài trên đầu (mũ, vương miện, kính, nơ) so với đầu thỏ { position, scale }, hoặc hàm theo món
//   bag: chỗ đặt cặp của balo (createBackpack fit), tính theo khung cổ; wings: chỗ mọc đôi cánh (mặc định như bag)
// Mọi phụ kiện nằm trong nhóm thu phóng theo giai đoạn nên bé con/lớn đều vừa.
const NECK_R = 0.43; // bán kính gốc khi dựng đồ mặc từ cổ
// Hamster không có cổ, "đầu" là cả khối tròn (tâm ở giữa thân) nên mỗi món đội đầu đặt riêng
const HAMSTER_HEAD = {
  acc_beanie: { position: [0, 0.4, 0], scale: 1.25 },
  acc_glasses: { position: [0, 0.115, 0.23], scale: 1.25 },
  acc_bow: { position: [0, 0.3, 0.05], scale: 1.25 },
  acc_crown_gold: { position: [0, 0.3, 0], scale: 1.45 },
  acc_halo: { position: [0, 0.05, 0], scale: 1.25 },
  acc_star_glasses: { position: [0, 0.115, 0.23], scale: 1.25 },
  acc_flower_crown: { position: [0, 0.32, 0], scale: 1.45 },
};
const FIT = {
  bunny: {
    neck: { y: -0.56, z: 0.04, r: 0.43 },
    head: { position: [0, 0, 0], scale: 1 },
    bag: { y: -0.5, z: -0.74, size: 1.35 },
    wings: { y: -0.12, z: -0.58, size: 1.9, tilt: 0.1 }, // cánh mọc ở bả vai, cao hơn balo
  },
  dog: {
    neck: { y: -0.3, z: 0.05, r: 0.54, depth: 1.15, tilt: 0.2 }, // lông cún rất dày: vòng cổ ôm ngoài lớp lông
    neckBy: {
      acc_poncho: { y: -0.26, z: 0.02, r: 0.46, depth: 1.15, tilt: 0.3 }, // poncho dựng theo cổ nên thu nhỏ kẻo trùm kín chân
      acc_ribbon_pink: { y: -0.5, z: 0.06, r: 0.54, depth: 1.15, tilt: 0.2 }, // nơ trước ngực: hạ xuống dưới bờm cho khỏi che miệng
    },
    // lông đầu cún dày: vương miện đặt cao hơn kẻo chìm trong lông
    head: (kind) => (kind === 'acc_crown_gold' ? { position: [0, 0.11, 0], scale: 0.96 } : { position: [0, 0.07, 0], scale: 0.96 }),
    bag: { y: -0.3, z: -1.05, size: 1.2, tilt: -0.4, chest: [-0.2, 0.36] },
    wings: { y: -0.5, z: -0.5, size: 1.35, tilt: 0 }, // bả vai ngay sau cổ, sát lưng (balo xa hơn về phía đuôi)
  },
  cat: {
    neck: { y: -0.59, z: 0.06, r: 0.45 },
    neckBy: { acc_poncho: { y: -0.56, z: 0.04, r: 0.4, tilt: 0.25 } },
    // đầu mèo rộng ngang nhưng thấp: mũ len bè ngang, thấp chóp để không trùm qua mắt; các món khác giữ cỡ
    head: (kind) =>
      kind === 'acc_beanie'
        ? { position: [0, 0.06, 0.02], scale: [1.12, 0.88, 1] }
        : kind === 'acc_crown_gold' || kind === 'acc_halo'
          ? { position: [0, kind === 'acc_halo' ? -0.32 : 0.02, 0.02], scale: 1.05 } // đỉnh đầu mèo thấp: hạ vương miện cho khỏi lơ lửng
          : { position: [0, 0, 0.02], scale: 1.05 },
    bag: { y: -0.15, z: -1.0, size: 1.15, tilt: -0.4, chest: [-0.2, 0.42] },
    wings: { y: 0.02, z: -0.62, size: 1.5, tilt: 0 }, // bả vai ngay sau cổ, nhô khỏi lớp lông xù
  },
  hamster: {
    // không có cổ: quấn quanh thân ngay dưới miệng (thân tròn nên vòng to gần bằng cả bé); balo giữ khung cũ
    neck: { y: -0.42, z: 0.11, r: 1.06 },
    neckBy: { acc_bell: { y: -0.27, z: 0.11, r: 0.99 }, acc_poncho: { y: -0.4, z: 0.1, r: 1.04 }, acc_backpack: { y: -0.57, z: 0.12, r: 1.05 }, acc_wings: { y: -0.57, z: 0.12, r: 1.05 },
      acc_ribbon_pink: { y: -0.32, z: 0.78, r: 0.36 },
      stage_bib: { y: -0.3, z: 0.55, r: 0.5, tilt: -0.15 } }, // yếm bé con: tấm nhỏ trước ngực (không quấn quanh cả thân); nơ nhỏ đặt sát trước ngực (vòng cổ hamster to bằng cả thân nên nơ không dùng chung cỡ)
    head: (kind) => HAMSTER_HEAD[kind] ?? { position: [0, 0, 0], scale: 1 },
    bag: { y: 0.3, z: -0.6, size: 0.85, tilt: 0.3, chest: [0.05, 0.5] },
    wings: { y: -0.05, z: -0.72, size: 1.05, tilt: 0.2 }, // lưng tròn: cánh mọc giữa lưng, không lên đỉnh đầu
  },
};
// Mỗi loài: hàm dựng, tỉ lệ theo giai đoạn (thỏ cao ~3.3 đơn vị, cún ~2.05 nhưng dài người, hamster ~1.8 tròn mập ngồi bệt),
// và số đo phụ kiện (FIT)
const SPECIES = {
  // mouth: chỗ đặt món ăn khi bé ăn (tọa độ chưa thu phóng, tính từ chân, phía trước mặt)
  // touch: hình khối để đoán bộ phận được chạm (petReactions.touchPart): bán kính đầu, độ cao chân, z phía sau thân
  // signY: độ cao bong bóng thèm ăn / mây mưa (MoodSign) trên tâm đầu, chưa thu phóng (thỏ phải cao hơn đôi tai)
  bunny: { create: createBunny, scale: { baby: 0.48, teen: 0.6, adult: 0.7 }, fit: FIT.bunny, mouth: { y: 1.3, z: 1.15 }, touch: { headR: 0.66, footY: 0.3, backZ: -0.32 }, signY: 1.75 },
  // carry: chỗ ngậm bóng khi chơi Ném bóng (tọa độ chưa thu phóng, tính từ chân, phía trước mặt)
  dog: { create: createPuppy, scale: { baby: 0.62, teen: 0.76, adult: 0.88 }, fit: FIT.dog, carry: { y: 1.2, z: 0.82 }, mouth: { y: 1.25, z: 1.35 }, touch: { headR: 0.65, footY: 0.45, backZ: -0.45 }, signY: 1.25 },
  cat: { create: createCat, scale: { baby: 0.55, teen: 0.66, adult: 0.76 }, fit: FIT.cat, mouth: { y: 1.25, z: 1.5 }, touch: { headR: 0.62, footY: 0.42, backZ: -0.45 }, signY: 1.2 },
  // hamster thu nhỏ còn một nửa (trước là 0.58/0.7/0.82) cho đúng dáng chuột con
  // hamster: "đầu" là cả khối tròn (nhóm face ở tâm thân) nên bán kính lớn
  hamster: { create: createHamster, scale: { baby: 0.29, teen: 0.35, adult: 0.41 }, fit: FIT.hamster, mouth: { y: 0.75, z: 1.55 }, touch: { headR: 0.8, footY: 0.14, backZ: -0.5 }, signY: 1.35 },
};
const speciesOf = (species) => SPECIES[species] ?? SPECIES.bunny;

// Phụ kiện vải chi tiết (accessories3d.js, cùng mô hình với icon): nơ đỏ cài đầu, nơ hồng (quà mốc) ở cổ, khăn len quấn cổ
function FabricAccessory({ kind, bag }) {
  const obj = useMemo(() => (NECK_WEAR.has(kind) ? NECK_BUILD[kind](NECK_R, bag) : createBow(kind === 'acc_ribbon_pink' ? '#ff8fb3' : '#e0353d')), [kind, bag]);
  // đôi cánh vẫy nhẹ quanh gốc cánh
  const flaps = useMemo(() => {
    const out = [];
    obj.traverse((o) => o.userData.flap && out.push(o));
    return out;
  }, [obj]);
  useFrame(({ clock }) => {
    const w = Math.sin(clock.getElapsedTime() * 2.4) * 0.12;
    for (const f of flaps) f.rotation.y = f.userData.flap * w;
  });
  if (NECK_WEAR.has(kind)) return <primitive object={obj} />;
  if (kind === 'acc_ribbon_pink') return <primitive object={obj} position={[0, 0.06, 0.36]} scale={0.42} />;
  return <primitive object={obj} position={[-0.48, 0.47, 0.22]} rotation={[0.1, 0.35, 0.35]} scale={0.5} />;
}

// Phụ kiện dựng sẵn bằng accessories3d.js (cùng mô hình với icon), đặt theo khung đầu thỏ
function SharedModel({ make, ...place }) {
  const obj = useMemo(() => make(), [make]);
  return <primitive object={obj} {...place} />;
}

// Vương miện vàng đội trên đỉnh đầu, hơi nghiêng ra trước (cùng mô hình với icon)
function CrownAccessory() {
  const obj = useMemo(() => createCrown(), []);
  return <primitive object={obj} position={[0, 0.56, 0]} rotation={[0.12, 0, 0]} scale={0.66} />;
}

// Vầng hào quang lơ lửng nghiêng trên đỉnh đầu, xoay chậm (quà mốc cấp 40)
function HaloAccessory() {
  const obj = useMemo(() => createHalo(), []);
  const ref = useRef();
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.6;
  });
  return (
    <group position={[0, 0.98, -0.05]} rotation={[0.22, 0, 0]}>
      <primitive ref={ref} object={obj} />
    </group>
  );
}

// Đồ mặc từ cổ (khăn, poncho, balo, cánh, nơ hồng trước ngực): theo vòng cổ, không theo cỡ đầu
const onNeck = (kind) => NECK_WEAR.has(kind) || kind === 'acc_ribbon_pink';

// Khung vòng cổ của loài (FIT.neck, đơn vị NECK_R). Đầu to/nhỏ theo giai đoạn (stageLook.head) nên đồ ở cổ, vốn gắn vào
// nhóm đầu, phải thu phóng ngược lại để vẫn ôm đúng cổ và thân.
function NeckFrame({ fit, kind, headK, children }) {
  const n = { ...fit.neck, ...(kind && fit.neckBy?.[kind]) };
  const k = n.r / NECK_R;
  return (
    <group scale={1 / headK}>
      <group position={[0, n.y, n.z]} rotation={[n.tilt ?? 0, 0, 0]} scale={[k, k, k * (n.depth ?? 1)]}>
        {children}
      </group>
    </group>
  );
}

// Đặt phụ kiện đang đeo theo số đo của loài (FIT): đồ mặc ở cổ co giãn theo vòng cổ, đồ đội đầu theo cỡ đầu
function Worn({ kind, fit, headK = 1 }) {
  if (onNeck(kind)) {
    return (
      <NeckFrame fit={fit} kind={kind} headK={headK}>
        <FabricAccessory kind={kind} bag={BACK_WEAR.has(kind) ? (kind === 'acc_wings' && fit.wings) || fit.bag : undefined} />
      </NeckFrame>
    );
  }
  const h = typeof fit.head === 'function' ? fit.head(kind) : fit.head;
  return (
    <group position={h.position} scale={h.scale}>
      <Accessory kind={kind} />
    </group>
  );
}

// Dấu hiệu riêng từng giai đoạn (ngoài tỉ lệ cơ thể ở stageLook.js):
//   Bé con: lọn tóc xoăn trên đỉnh đầu và yếm xanh in trái tim (yếm ẩn khi đang đeo đồ ở cổ)
//   Thiếu niên: kẹp tóc lá mầm hai lá trên đầu (đang lớn)
//   Trưởng thành: không thêm gì, chỉ khác ở tỉ lệ (tai/đuôi dài, lông dày) và bó hoa to của thỏ
// Đồ trên đầu ẩn khi bé đang đội/cài món trên đầu hay mặt để khỏi chồng lên nhau. Tọa độ theo khung đầu thỏ, loài khác
// chuyển qua FIT.head như phụ kiện.
const TUFT_COLOR = { hamster: '#f2a65a' };
// vạt khăn bandana: tam giác bo nhẹ, đỉnh chúc xuống
const BANDANA = (() => {
  const sh = new Shape();
  sh.moveTo(-0.24, 0.02);
  sh.lineTo(0.24, 0.02);
  sh.quadraticCurveTo(0.12, -0.14, 0.02, -0.3);
  sh.quadraticCurveTo(0, -0.32, -0.02, -0.3);
  sh.quadraticCurveTo(-0.12, -0.14, -0.24, 0.02);
  return sh;
})();
function StageMarks({ species, stage, fit, accessories, headK }) {
  const headBusy = accessories.some((a) => !onNeck(a));
  const neckBusy = accessories.some(onNeck);
  const h = typeof fit.head === 'function' ? fit.head('stage_mark') : fit.head;
  const tuft = TUFT_COLOR[species] ?? '#fffaf6';
  return (
    <>
      {!headBusy && stage === 'baby' && (
        <group position={h.position} scale={h.scale}>
          {/* lọn tóc xoăn: một vòng xoắn dựng đứng và chỏm nhỏ */}
          <group position={[0, 0.6, 0.12]} rotation={[0.2, 0, 0.3]}>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.075, 0.03, 10, 24, Math.PI * 1.65]} />
              <meshStandardMaterial color={tuft} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.06, 0]}>
              <sphereGeometry args={[0.05, 12, 10]} />
              <meshStandardMaterial color={tuft} roughness={0.9} />
            </mesh>
          </group>
        </group>
      )}
      {!headBusy && stage === 'teen' && (
        <group position={h.position} scale={h.scale}>
          {/* kẹp tóc lá mầm: cuống ngắn và hai lá non nghiêng hai bên */}
          <group position={[-0.16, 0.58, 0.16]} rotation={[0.25, 0, 0.35]}>
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.014, 0.018, 0.13, 8]} />
              <meshStandardMaterial color="#4f9f3a" roughness={0.7} />
            </mesh>
            {[-1, 1].map((sd) => (
              <mesh key={sd} position={[sd * 0.075, 0.14, 0]} rotation={[0, 0, -sd * 0.9]} scale={[0.05, 0.1, 0.02]}>
                <sphereGeometry args={[1, 14, 10]} />
                <meshStandardMaterial color={sd < 0 ? '#7cd35c' : '#5ec04a'} roughness={0.6} />
              </mesh>
            ))}
            <mesh>
              <sphereGeometry args={[0.03, 10, 8]} />
              <meshStandardMaterial color="#ffd23a" roughness={0.5} />
            </mesh>
          </group>
        </group>
      )}
      {!neckBusy && stage === 'teen' && species === 'dog' && (
        <NeckFrame fit={fit} headK={headK}>
          {/* khăn bandana đỏ chấm bi của cún thiếu niên: dây quanh cổ và vạt tam giác trước ngực */}
          <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]}>
            <torusGeometry args={[NECK_R + 0.01, 0.04, 10, 40]} />
            <meshStandardMaterial color="#e0353d" roughness={0.75} />
          </mesh>
          <group position={[0, -0.02, NECK_R + 0.03]} rotation={[-0.3, 0, 0]}>
            <mesh>
              <shapeGeometry args={[BANDANA]} />
              <meshStandardMaterial color="#e0353d" roughness={0.75} side={2} />
            </mesh>
            {[[-0.09, -0.06], [0.09, -0.06], [0, -0.14], [-0.04, -0.22], [0.05, -0.03]].map(([x, y]) => (
              <mesh key={`${x}${y}`} position={[x, y, 0.004]}>
                <circleGeometry args={[0.022, 12]} />
                <meshStandardMaterial color="#ffffff" roughness={0.7} />
              </mesh>
            ))}
          </group>
        </NeckFrame>
      )}
      {!neckBusy && stage === 'baby' && (
        <NeckFrame fit={fit} kind="stage_bib" headK={headK}>
          {/* yếm: dây quanh cổ (hamster không có cổ: bỏ dây) và tấm yếm nửa tròn rủ trước ngực, viền trắng, trái tim hồng */}
          {species !== 'hamster' && (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[NECK_R + 0.01, 0.022, 8, 40]} />
              <meshStandardMaterial color="#9fd6ff" roughness={0.8} />
            </mesh>
          )}
          <group position={[0, -0.01, NECK_R + 0.03]} rotation={[-0.35, 0, 0]}>
            <mesh>
              <circleGeometry args={[0.24, 28, Math.PI, Math.PI]} />
              <meshStandardMaterial color="#9fd6ff" roughness={0.85} side={2} />
            </mesh>
            <mesh position={[0, 0, -0.002]}>
              <circleGeometry args={[0.27, 28, Math.PI, Math.PI]} />
              <meshStandardMaterial color="#ffffff" roughness={0.85} side={2} />
            </mesh>
            {[-1, 1].map((sd) => (
              <mesh key={sd} position={[sd * 0.025, -0.1, 0.006]}>
                <circleGeometry args={[0.035, 16]} />
                <meshStandardMaterial color="#ff8fb3" roughness={0.6} />
              </mesh>
            ))}
            <mesh position={[0, -0.13, 0.006]} rotation={[0, 0, Math.PI / 4]}>
              <planeGeometry args={[0.05, 0.05]} />
              <meshStandardMaterial color="#ff8fb3" roughness={0.6} />
            </mesh>
          </group>
        </NeckFrame>
      )}
    </>
  );
}

// Đồ đội/cài trên đầu (items.model_key), tọa độ tính theo tâm đầu thỏ (bán kính đầu khoảng 0.62); loài khác chỉnh qua FIT.head
function Accessory({ kind }) {
  if (kind === 'acc_beanie') {
    // Mũ len có lỗ cho hai tai thò ra
    return (
      <group position={[0, 0.16, -0.02]}>
        <mesh castShadow scale={[1.15, 0.95, 1.04]}>
          <sphereGeometry args={[0.64, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#6aa8e8" roughness={0.9} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.15, 1.04, 1]}>
          <torusGeometry args={[0.64, 0.08, 8, 32]} />
          <meshStandardMaterial color="#ffffff" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.62, 0]}>
          <icosahedronGeometry args={[0.13, 2]} />
          <meshStandardMaterial color="#ffd23a" roughness={0.9} />
        </mesh>
      </group>
    );
  }
  if (kind === 'acc_bow' || kind === 'acc_ribbon_pink' || NECK_WEAR.has(kind)) return <FabricAccessory kind={kind} />;
  if (kind === 'acc_halo') return <HaloAccessory />;
  if (kind === 'acc_glasses') {
    return (
      <group position={[0, 0.01, 0.62]}>
        {[1, -1].map((side) => (
          <mesh key={side} position={[0.27 * side, 0, 0]}>
            <torusGeometry args={[0.15, 0.022, 8, 24]} />
            <meshStandardMaterial color="#3a2c4a" roughness={0.4} />
          </mesh>
        ))}
        <mesh>
          <boxGeometry args={[0.24, 0.025, 0.025]} />
          <meshStandardMaterial color="#3a2c4a" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  if (kind === 'acc_crown_gold') return <CrownAccessory />;
  if (kind === 'acc_flower_crown') return <SharedModel make={createFlowerCrown} position={[0, 0.62, -0.02]} rotation={[0.2, 0, 0]} scale={0.88} />;
  if (kind === 'acc_star_glasses') return <SharedModel make={createStarGlasses} position={[0, 0.01, 0.62]} />;

  return null;
}

// Thú cưng lông xù dựng một lần cho mỗi loài; giai đoạn, tâm trạng chỉ đổi trạng thái bên trong (không dựng lại lông)
// play = { id, n }: trò chơi vừa chọn ở khay "Chơi" (n tăng mỗi lần bấm để chọn lại cùng trò vẫn chạy);
// modelRef: cho Wanderer gọi động tác của mô hình (cún vẫy đuôi khi tha bóng về)
function FluffyPet({ species, stage, mood, hungry, accessories, excited, play, modelRef, eating, react, onTouch, holdRef }) {
  const nod = useRef();
  const eatStart = useRef(-1);
  useEffect(() => {
    eatStart.current = eating ? performance.now() / 1000 : -1;
  }, [eating?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const kind = speciesOf(species);
  const bunny = useMemo(() => kind.create(), [kind]);
  useEffect(() => () => bunny.dispose(), [bunny]);
  useEffect(() => {
    if (modelRef) modelRef.current = bunny;
  }, [bunny, modelRef]);
  // Trò chơi riêng của từng bé; Ném bóng do Wanderer điều khiển, Chạy vòng do `excited`
  useEffect(() => {
    if (play && play.id !== 'fetch' && play.id !== 'zoomies') bunny.play(play.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bunny, play?.n]);
  useEffect(() => bunny.setMood(mood), [bunny, mood]);
  useEffect(() => bunny.setStage(stage), [bunny, stage]);
  const reaction = useReaction(bunny, react, holdRef);
  const moodTimer = useRef(3);
  useFrame((state, dt) => {
    reaction.restore();
    bunny.update(Math.min(dt, 0.05), state.clock.elapsedTime, { excited, pointer: state.pointer, camera: state.camera });
    // đói/buồn: vài giây bé lại diễn một lần (bụng sôi run run / thở dài gục người) cho dễ thấy
    if ((mood === 'hungry' || mood === 'sad') && !reaction.busy()) {
      moodTimer.current -= dt;
      if (moodTimer.current <= 0) {
        reaction.start(mood, false);
        moodTimer.current = 5 + Math.random() * 4;
      }
    }
    reaction.frame(Math.min(dt, 0.05));
    // đang ăn: chồm người tới trước và gật xuống ở mỗi miếng gặm
    if (!nod.current) return;
    const t = eatStart.current < 0 ? -1 : performance.now() / 1000 - eatStart.current;
    const on = t >= 0 && t < EAT_SECONDS;
    const chew = on ? Math.max(0, ...BITES.map((b) => Math.exp(-((t - b) ** 2) / 0.02))) : 0;
    const lean = on ? 0.12 + chew * 0.14 : 0;
    nod.current.rotation.x += (lean - nod.current.rotation.x) * 0.3;
    nod.current.position.y = on ? Math.abs(Math.sin(t * 9)) * 0.02 : 0;
  });

  return (
    <group ref={reaction.base}>
    <EmojiBurst burst={reaction.burst} />
    <MoodSign mood={eating ? 'normal' : mood} hungry={!eating && hungry} model={bunny} base={reaction.base} lift={kind.signY * (kind.scale[stage] ?? kind.scale.adult)} food={stage === 'baby' ? 'food_milk' : MOOD_FOOD[species] ?? 'food_feast'} size={kind.scale[stage] ?? kind.scale.adult} />
    <group scale={kind.scale[stage] ?? kind.scale.adult}>
      {eating && <EatingFood eating={eating} at={kind.mouth} scale={kind.scale[stage] ?? kind.scale.adult} />}
      <group ref={reaction.pose}>
      <group ref={nod}>
      <primitive
        object={bunny.root}
        onClick={(e) => {
          // chạm vào bé: đoán bộ phận được chạm (đầu, tai, mặt, bụng, lưng/đuôi, chân) để phản ứng tương ứng
          e.stopPropagation();
          const p = bunny.root.worldToLocal(e.point.clone());
          const h = bunny.root.worldToLocal(bunny.head.getWorldPosition(new Vector3()));
          const part = touchPart(p, h, kind.touch);
          reaction.start(part);
          onTouch?.(part);
        }}
      />
      {/* Phụ kiện (mỗi chỗ đeo một món) gắn vào nhóm đầu nên lắc lư, cúi theo đầu */}
      {accessories.length > 0 &&
        createPortal(
          accessories.map((a) => <Worn key={a} kind={a} fit={kind.fit} headK={stageLook(stage).head} />),
          bunny.head,
        )}
      {/* Dấu hiệu giai đoạn (lọn tóc, yếm, lá mầm) cũng gắn vào đầu để chuyển động theo đầu */}
      {createPortal(<StageMarks species={species} stage={stage} fit={kind.fit} accessories={accessories} headK={stageLook(stage).head} />, bunny.head)}
      </group>
      </group>
    </group>
    </group>
  );
}

// Chạy một phản ứng (petReactions.REACTIONS) trên mô hình: lắc/nhảy/xoay cả thân qua nhóm `pose`, nghiêng đầu, gọi động tác
// sẵn có của mô hình và bắn emoji quanh đầu. react = { kind, n }: lệnh từ ngoài (ăn mừng thành tích), n tăng mỗi lần.
// holdRef: ghi thời điểm phản ứng kết thúc để Wanderer cho bé đứng lại quay mặt ra người xem trong lúc diễn.
// restore() gọi TRƯỚC model.update, frame(dt) gọi SAU: độ nghiêng đầu cộng thêm được gỡ ra trước khi mô hình tự đặt đầu
// (mô hình nào không tự đặt lại góc đầu mỗi khung hình cũng không bị cộng dồn).
function useReaction(model, react, holdRef) {
  const pose = useRef();
  const base = useRef();
  const act = useRef(null);
  const headOff = useRef(0);
  const [burst, setBurst] = useState(null);
  // hold: bé đứng lại quay mặt ra người xem trong lúc diễn (tâm trạng đói/buồn tự diễn thì không cần)
  const start = (kind, hold = true) => {
    const def = REACTIONS[kind];
    if (!def) return;
    act.current = { def, t: 0, burst: false };
    def.start?.(model);
    if (holdRef && hold) holdRef.current = performance.now() + def.dur * 1000;
  };
  useEffect(() => {
    if (react) start(react.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [react?.n]);
  const restore = () => {
    model.head.rotation.z -= headOff.current;
    headOff.current = 0;
  };
  const frame = (dt) => {
    const g = pose.current;
    const a = act.current;
    if (!g) return;
    if (!a) {
      if (g.position.y || g.rotation.y || g.rotation.z || g.rotation.x || g.scale.y !== 1) {
        g.position.set(0, 0, 0);
        g.rotation.set(0, 0, 0);
        g.scale.set(1, 1, 1);
      }
      return;
    }
    a.t += dt;
    const k = Math.min(1, a.t / a.def.dur);
    const p = a.def.pose(k, a.t, easeInOut(k));
    g.position.set(0, p.y ?? 0, 0);
    g.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    g.scale.set(p.sx ?? 1, p.sy ?? 1, p.sx ?? 1);
    headOff.current = p.headZ ?? 0;
    model.head.rotation.z += headOff.current;
    // emoji bay ra quanh đầu (một lần mỗi phản ứng, có thể trễ một chút như lúc hắt xì)
    if (!a.burst && a.def.burst && k >= (a.def.burst.at ?? 0) && base.current) {
      a.burst = true;
      const at = base.current.worldToLocal(model.head.getWorldPosition(new Vector3()));
      setBurst({ list: a.def.burst.list, n: a.def.burst.n, at: [at.x, at.y + 0.15, at.z], k: performance.now() });
    }
    if (k >= 1) act.current = null;
  };
  return { pose, base, burst, start, restore, frame, busy: () => Boolean(act.current) };
}

// Dấu hiệu tâm trạng lơ lửng trên đầu bé (không dùng chữ): đói = đám mây suy nghĩ có icon 3D món bé thèm (cùng ảnh với
// cửa hàng), phập phồng; buồn = đám mây mưa nhỏ, giọt mưa rơi xuống đầu. Vị trí bám theo đầu bé mỗi khung hình.
// Vẽ đè lên mọi thứ (depthTest tắt) để mũ, vương miện hay cỏ không che mất.
const MOOD_FOOD = { bunny: 'food_carrot', dog: 'food_bone', hamster: 'food_seeds', cat: 'food_fish' };
const MOOD_FOOD_EMOJI = { food_carrot: '🥕', food_bone: '🦴', food_seeds: '🌻', food_fish: '🐟', food_milk: '🍼' };
const BUBBLE_TEX = new Map();
// Đám mây suy nghĩ trắng viền hồng (mép gợn nhiều vòng tròn), giữa là icon món ăn; key rỗng = chấm tròn nhỏ dẫn lên mây
function bubbleTexture(key) {
  if (BUBBLE_TEX.has(key)) return BUBBLE_TEX.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const puffs = key
    ? Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return [128 + Math.cos(a) * 78, 128 + Math.sin(a) * 66, 44];
      }).concat([[128, 128, 92]])
    : [[128, 128, 108]];
  // viền: vẽ các vòng hồng to hơn trước, rồi phủ trắng lên để chỉ còn đường viền ngoài
  g.fillStyle = '#f2a7c0';
  for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r + 9, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#ffffff';
  for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  if (key) {
    const emoji = () => {
      g.font = '120px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(MOOD_FOOD_EMOJI[key] ?? '🍖', 128, 138);
      tex.needsUpdate = true;
    };
    const img = new Image();
    img.onload = () => {
      g.drawImage(img, 128 - 96, 128 - 96, 192, 192);
      tex.needsUpdate = true;
    };
    img.onerror = emoji; // chưa có ảnh icon thì dùng emoji
    img.src = `/icons/${key}@256.webp`;
  }
  BUBBLE_TEX.set(key, tex);
  return tex;
}
// Bé buồn thì khóc (không dùng mây mưa): mỗi mắt có dòng lệ lấp lánh dưới mí và từng giọt to lăn xuống má rồi rơi
// tách xuống đất. Vị trí mắt lấy từ model.eyes mỗi khung hình nên nước mắt bám theo đầu khi bé cúi, quay, nấc.
const TEARS_PER_EYE = 3;
const TEAR_TEX = {};
// Giọt nước mắt vẽ canvas: hình giọt xanh nhạt viền đậm, có đốm sáng (rõ hơn emoji 💧 ở cỡ nhỏ)
function tearTexture(kind) {
  if (TEAR_TEX[kind]) return TEAR_TEX[kind];
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = kind === 'stream' ? 192 : 96;
  const g = c.getContext('2d');
  if (kind === 'stream') {
    // dòng lệ dọc má: dải bo tròn, đậm ở trên, nhạt dần xuống dưới
    const grad = g.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, 'rgba(120,200,255,0.95)');
    grad.addColorStop(1, 'rgba(160,220,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(18, 4, 28, 184, 14);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(25, 14, 6, 70);
  } else {
    g.beginPath();
    g.moveTo(32, 4);
    g.bezierCurveTo(40, 30, 58, 46, 58, 64);
    g.arc(32, 64, 26, 0, Math.PI);
    g.bezierCurveTo(6, 46, 24, 30, 32, 4);
    g.fillStyle = '#7cc8ff';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#2f8fdc';
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.ellipse(23, 60, 6, 10, -0.3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  TEAR_TEX[kind] = tex;
  return tex;
}
function Tears({ model, base, size }) {
  const streams = useRef([]);
  const drops = useRef([]);
  const eye = useMemo(() => new Vector3(), []);
  const head = useMemo(() => new Vector3(), []);
  const cam = useMemo(() => new Vector3(), []);
  const eyes = model.eyes ?? [];
  const drop = Math.max(0.08, 0.13 * size); // cỡ giọt theo cỡ bé
  useFrame(({ clock, camera }) => {
    if (!base.current) return;
    const t = clock.elapsedTime;
    base.current.worldToLocal(model.head.getWorldPosition(head));
    base.current.worldToLocal(cam.copy(camera.position));
    eyes.forEach((e, side) => {
      base.current.worldToLocal(e.getWorldPosition(eye));
      // đẩy nhẹ về phía người xem để nước mắt nằm trên lớp lông, không bị lông che
      const toCam = cam.clone().sub(eye).normalize().multiplyScalar(0.05 * size + 0.03);
      const out = Math.sign(eye.x - head.x) || (side ? 1 : -1); // giọt chảy chếch ra phía má ngoài
      const st = streams.current[side];
      if (st) {
        const len = drop * 2.4;
        st.position.set(eye.x + toCam.x + out * drop * 0.15, eye.y + toCam.y - len * 0.45, eye.z + toCam.z);
        st.scale.set(drop * 0.75, len * (0.9 + Math.sin(t * 6 + side) * 0.1), 1);
      }
      for (let i = 0; i < TEARS_PER_EYE; i++) {
        const d = drops.current[side * TEARS_PER_EYE + i];
        if (!d) continue;
        const k = (t * 0.75 + i / TEARS_PER_EYE + side * 0.17) % 1;
        // 0–0.45: lăn chậm xuống má; sau đó rơi nhanh dần xuống đất và mờ đi
        const slide = Math.min(k / 0.45, 1);
        const fall = Math.max(0, (k - 0.45) / 0.55);
        const y = eye.y - slide * drop * 2.2 - fall * fall * Math.max(0, eye.y - drop * 2.2 - 0.03);
        d.position.set(eye.x + toCam.x + out * (slide * drop * 0.5 + fall * drop * 0.6), y + toCam.y, eye.z + toCam.z);
        const s = drop * (0.7 + slide * 0.5) * (fall > 0.9 ? 1.6 : 1); // chạm đất thì bẹt ra
        d.scale.set(fall > 0.9 ? s * 1.4 : s, fall > 0.9 ? s * 0.5 : s * 1.3, 1);
        d.material.opacity = fall > 0.9 ? (1 - fall) * 10 : 1;
      }
    });
  });
  return (
    <>
      {eyes.map((_, side) => (
        <sprite key={`s${side}`} ref={(o) => (streams.current[side] = o)} renderOrder={19}>
          <spriteMaterial map={tearTexture('stream')} transparent depthWrite={false} />
        </sprite>
      ))}
      {eyes.flatMap((_, side) =>
        Array.from({ length: TEARS_PER_EYE }, (__, i) => (
          <sprite key={`${side}-${i}`} ref={(o) => (drops.current[side * TEARS_PER_EYE + i] = o)} renderOrder={20}>
            <spriteMaterial map={tearTexture('drop')} transparent depthWrite={false} />
          </sprite>
        )),
      )}
    </>
  );
}

function MoodSign({ mood, hungry: starving = false, model, base, lift, food, size = 0.6 }) {
  const g = useRef();
  const at = useMemo(() => new Vector3(), []);
  // buồn được ưu tiên trong tâm trạng, nhưng bé buồn mà độ no thấp (starving) vẫn hiện đám mây món ăn bên cạnh nước mắt
  const sad = mood === 'sad';
  const hungry = mood === 'hungry' || (starving && mood !== 'happy');
  const food_ = useRef();
  useFrame(({ clock }) => {
    if (!g.current || !base.current) return;
    const t = clock.elapsedTime;
    base.current.worldToLocal(model.head.getWorldPosition(at));
    g.current.position.set(at.x, at.y + lift + Math.sin(t * 2) * 0.05, at.z);
    if (food_.current) food_.current.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
  });
  if (!hungry && !sad) return null;
  return (
    <>
      {sad && <Tears model={model} base={base} size={size} />}
      {hungry && (
        <group ref={g}>
          {/* bong bóng suy nghĩ lệch sang một bên đầu: hai chấm nhỏ dẫn lên bong bóng lớn có món ăn */}
          <sprite position={[0.16, -0.3, 0]} scale={0.09} renderOrder={20}>
            <spriteMaterial map={bubbleTexture('')} transparent depthWrite={false} depthTest={false} />
          </sprite>
          <sprite position={[0.3, -0.12, 0]} scale={0.15} renderOrder={20}>
            <spriteMaterial map={bubbleTexture('')} transparent depthWrite={false} depthTest={false} />
          </sprite>
          <sprite ref={food_} position={[0.72, 0.36, 0]} renderOrder={20}>
            <spriteMaterial map={bubbleTexture(food)} transparent depthWrite={false} depthTest={false} />
          </sprite>
        </group>
      )}
    </>
  );
}

// Emoji bay lên rồi mờ dần (tim khi xoa đầu, pháo giấy khi xong mục tiêu...): bộ sprite dùng lại, texture vẽ emoji lên canvas
const EMOJI_TEX = new Map();
function emojiTexture(ch) {
  if (EMOJI_TEX.has(ch)) return EMOJI_TEX.get(ch);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 64, 70);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  EMOJI_TEX.set(ch, tex);
  return tex;
}
const BURST_POOL = 14;
function EmojiBurst({ burst }) {
  const sprites = useRef([]);
  const parts = useRef([]);
  useEffect(() => {
    if (!burst) return;
    const [x, y, z] = burst.at;
    parts.current = Array.from({ length: Math.min(burst.n, BURST_POOL) }, (_, i) => ({
      p: new Vector3(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3),
      v: new Vector3((Math.random() - 0.5) * 1.6, 1.1 + Math.random() * 0.9, 0.3 + (Math.random() - 0.5) * 0.8),
      age: -i * 0.07, // bay ra lần lượt
      life: 1.3 + Math.random() * 0.6,
      size: 0.22 + Math.random() * 0.12,
    }));
    sprites.current.forEach((s, i) => {
      if (!s || !parts.current[i]) return;
      s.material.map = emojiTexture(burst.list[i % burst.list.length]);
      s.material.needsUpdate = true;
    });
  }, [burst]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    sprites.current.forEach((s, i) => {
      const q = parts.current[i];
      if (!s) return;
      if (!q || q.age > q.life) {
        s.visible = false;
        return;
      }
      q.age += dt;
      s.visible = q.age > 0 && q.age < q.life;
      if (!s.visible) return;
      q.v.y -= 0.9 * dt; // bay chậm dần
      q.p.addScaledVector(q.v, dt);
      s.position.copy(q.p);
      s.scale.setScalar(q.size * Math.min(1, q.age / 0.15) * (1 + 0.12 * Math.sin(q.age * 9)));
      s.material.opacity = Math.min(1, (q.life - q.age) / 0.4);
    });
  });
  return Array.from({ length: BURST_POOL }, (_, i) => (
    <sprite key={i} ref={(s) => (sprites.current[i] = s)} visible={false} renderOrder={5}>
      <spriteMaterial transparent depthWrite={false} />
    </sprite>
  ));
}

// Món ăn bé đang ăn (prop `eating` = { key: model_key, n }): dựng đúng mô hình 3D của icon món đó (Xưởng Icon, tải động
// để trang khác không phải tải), đặt trước miệng bé; bé gặm 3 miếng, mỗi miếng món nhỏ lại và bắn vụn, ăn xong thì biến mất.
export const EAT_SECONDS = 3.4;
const BITES = [1.0, 1.85, 2.7]; // thời điểm gặm (giây)
const FOOD_WORLD = 0.65; // cỡ món ăn trên cảnh (đơn vị cảnh), như nhau ở mọi bé/giai đoạn
// scale: tỉ lệ thu phóng của bé (món ăn nằm trong nhóm đã thu phóng nên chia lại để giữ cỡ thật)
function EatingFood({ eating, at, scale = 1 }) {
  const [obj, setObj] = useState(null);
  const holder = useRef();
  const crumbs = useRef([]);
  const t0 = useRef(0);
  useEffect(() => {
    let alive = true;
    setObj(null);
    import('../iconStudio/icons.js').then(({ ICONS }) => {
      if (!alive || !ICONS[eating.key]) return;
      const o = ICONS[eating.key]();
      // chuẩn hóa cỡ và đưa tâm về gốc
      const box = new Box3().setFromObject(o);
      const size = box.getSize(new Vector3());
      const k = FOOD_WORLD / scale / Math.max(size.x, size.y, size.z);
      const c = box.getCenter(new Vector3());
      o.position.sub(c);
      const wrap = new Group();
      wrap.add(o);
      wrap.scale.setScalar(k);
      wrap.traverse((m) => {
        m.castShadow = false;
      });
      t0.current = performance.now() / 1000;
      setObj(wrap);
    });
    return () => {
      alive = false;
    };
  }, [eating.key, eating.n]);
  useFrame(() => {
    if (!holder.current || !obj) return;
    const t = performance.now() / 1000 - t0.current;
    const bitten = BITES.filter((b) => t >= b).length;
    const pop = Math.min(1, t / 0.25); // hiện ra
    const target = bitten === 0 ? 1 : bitten === 1 ? 0.7 : bitten === 2 ? 0.42 : 0;
    const cur = holder.current.scale.x;
    const s = Math.max(0, cur + (target * pop - cur) * 0.25);
    const milk = obj.getObjectByName('milk');
    if (milk) {
      // bình sữa: giữ nguyên cỡ, nghiêng núm về phía miệng và mực sữa hạ dần sau mỗi ngụm
      holder.current.scale.setScalar(Math.min(pop, Math.max(0, (EAT_SECONDS - t) / 0.2)));
      holder.current.rotation.z = 1.0 * Math.min(1, t / 0.6);
      holder.current.position.set(-0.02 / scale, -0.2 / scale, 0.1 / scale); // hạ bình để núm vừa chạm miệng
      milk.scale.y += ([1, 0.66, 0.33, 0.02][bitten] - milk.scale.y) * 0.12;
    } else holder.current.scale.setScalar(s);
    holder.current.rotation.y = Math.sin(t * 2) * (milk ? 0.08 : 0.25);
    holder.current.visible = t < EAT_SECONDS;
    // vụn bắn ra ở mỗi miếng gặm, rơi xuống rồi mờ dần
    crumbs.current.forEach((m, i) => {
      if (!m) return;
      const bite = BITES[Math.floor(i / 5)];
      const dt = t - bite;
      m.visible = dt > 0 && dt < 0.8;
      if (!m.visible) return;
      const a = i * 2.4;
      m.position.set(Math.cos(a) * dt * 0.55, 0.1 + dt * 0.6 - dt * dt * 1.6, 0.1 + Math.sin(a) * dt * 0.25);
    });
  });
  return (
    // lệch sang một bên miệng (như cầm ở tay) để món không lẫn vào phần lông trắng giữa ngực
    <group position={[0.28 / scale, at.y, at.z]}>
      <group ref={holder} scale={0}>
        {obj && <primitive object={obj} />}
      </group>
      {Array.from({ length: 15 }, (_, i) => (
        <mesh key={i} ref={(m) => (crumbs.current[i] = m)} visible={false}>
          <icosahedronGeometry args={[0.035, 0]} />
          <meshStandardMaterial color={i % 3 && eating.key !== 'food_milk' ? '#e6b36a' : '#ffffff'} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

// Giai đoạn đầu (stage 'egg'): bé con ngủ trong giỏ mây (Cradle.js). Chỉ đội được đồ trên đầu/mặt (cổ, người nằm dưới chăn)
function EggPet({ species, mood, hungry, accessories, excited, eating, react, onTouch, holdRef }) {
  const cradle = useMemo(() => createCradle(species), [species]);
  const reaction = useReaction(cradle, react, holdRef);
  useFrame(({ clock }, dt) => {
    reaction.restore();
    cradle.update(clock.getElapsedTime(), excited);
    reaction.frame(Math.min(dt, 0.05));
  });
  const worn = accessories.filter((a) => wardrobeGroupOf(a) === 'head');
  return (
    <group ref={reaction.base}>
    <EmojiBurst burst={reaction.burst} />
    <MoodSign mood={eating ? 'normal' : mood} hungry={!eating && hungry} model={cradle} base={reaction.base} lift={0.75} food="food_milk" size={0.45} />
    <group scale={EGG_SCALE}>
      <group ref={reaction.pose}>
        <primitive
          object={cradle.root}
          onClick={(e) => {
            // bé đang ngủ trong giỏ: chạm chỗ nào giỏ cũng đung đưa nhè nhẹ
            e.stopPropagation();
            reaction.start('cradle');
            onTouch?.('cradle');
          }}
        />
      </group>
      {eating && <EatingFood eating={eating} at={{ y: 0.78, z: 0.55 }} scale={EGG_SCALE} />}
      {worn.length > 0 &&
        createPortal(
          <group scale={HEAD_K}>
            {worn.map((a) => (
              <Worn key={a} kind={a} fit={FIT.bunny} />
            ))}
          </group>,
          cradle.head,
        )}
    </group>
    </group>
  );
}

// Đi dạo quanh sân: chọn ngẫu nhiên một điểm trong vùng `area` (không đi xuyên vật cản), quay mặt theo hướng đi,
// bước nhún nhảy; đến nơi thì đứng nghỉ quay mặt về phía người xem rồi đi tiếp. excited: chạy nhanh liên tục.
// area = { minX, maxX, minZ, maxZ, blocked(x, z) } theo tọa độ của cảnh; `home` là chỗ đứng ban đầu.
// Ném bóng (play.id === 'fetch', chỉ loài có `carry`): bóng bay từ phía người xem ra sân, bé chạy tới nhặt,
// ngậm bóng chạy về trước mặt người xem, nhả bóng rồi vẫy đuôi mừng rỡ.
const BALL_R = 0.16;
const BALL_FROM = new Vector3(0.6, 2.4, 6.4);
const FETCH_HOME = { x: 0, z: 4.4 };

// Bóng mềm dưới chân (texture tròn mờ dần, dùng chung): thay bóng đổ thật khi cảnh chỉ vẽ bóng tĩnh một lần (ShadowOnce)
let BLOB_TEX = null;
function blobTexture() {
  if (BLOB_TEX) return BLOB_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  BLOB_TEX = new CanvasTexture(c);
  return BLOB_TEX;
}
function BlobShadow({ radius }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={1}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial map={blobTexture()} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

// Tắt đổ bóng cho cả nhánh (thú cưng, phụ kiện gắn sau): kiểm tra lại mỗi nửa giây vì mô hình/phụ kiện có thể dựng lại
function NoCastShadow({ children }) {
  const ref = useRef();
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current -= dt;
    if (t.current > 0 || !ref.current) return;
    t.current = 0.5;
    ref.current.traverse((o) => {
      if (o.castShadow) o.castShadow = false;
    });
  });
  return <group ref={ref}>{children}</group>;
}

// stay = true: thôi đi dạo, về chỗ đứng ban đầu (nếu đi thẳng tới được) rồi đứng yên quay mặt ra người xem
// freeze = true: dừng ngay tại chỗ và quay mặt ra người xem (đang ăn)
function Wanderer({ area, home, mood, excited, play, carry, modelRef, blob = 0, stay = false, freeze: frozen = false, holdRef, trackRef, children }) {
  const outer = useRef();
  useEffect(() => {
    if (trackRef) trackRef.current = outer.current; // cho camera "Nhìn gần bé" bám theo chỗ bé đang đứng
  });
  const gait = useRef();
  const ball = useRef();
  const st = useRef({ ...newWanderState(), fetch: null });

  // Bấm "Ném bóng": chọn chỗ bóng rơi trong sân, xa bé một quãng và đường chạy tới không vướng vật cản
  useEffect(() => {
    if (play?.id !== 'fetch' || !carry || !outer.current) return;
    const s = st.current;
    const to = new Vector3();
    if (!pickTarget(area, outer.current.position, to, 2.5)) return;
    to.y = BALL_R + 0.05;
    s.fetch = { phase: 'fly', t: 0, to };
    s.walking = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play?.n]);

  // Cập nhật trò ném bóng; trả về true khi trò đang diễn ra (khi đó bé không tự đi dạo)
  const updateFetch = (g, dt) => {
    const s = st.current;
    const f = s.fetch;
    const b = ball.current;
    if (!f || !b) {
      if (b) b.visible = false;
      return false;
    }
    b.visible = true;
    if (f.phase === 'fly') {
      f.t = Math.min(1, f.t + dt / 0.9);
      b.position.lerpVectors(BALL_FROM, f.to, f.t);
      b.position.y += 2.5 * 4 * f.t * (1 - f.t);
      s.heading += wrapAngle(Math.atan2(b.position.x - g.position.x, b.position.z - g.position.z) - s.heading) * Math.min(1, dt * 4);
      if (f.t >= 1) {
        f.phase = 'chase';
        s.target = { x: f.to.x, z: f.to.z };
        s.stopAt = 0.45; // dừng khi mõm chạm bóng
        s.walking = true;
      }
    } else if (f.phase === 'chase') {
      if (!s.walking) {
        f.phase = 'carry';
        if (clearPath(area, g.position, FETCH_HOME.x, FETCH_HOME.z)) s.target = { ...FETCH_HOME };
        else pickTarget(area, g.position, s.target, 1);
        s.stopAt = 0.05;
        s.walking = true;
      }
    } else if (f.phase === 'carry') {
      // Bóng ngậm trước mõm (carry đã nhân tỉ lệ theo giai đoạn), nhún theo bước chạy
      b.position.set(
        g.position.x + Math.sin(s.heading) * carry.z,
        g.position.y + carry.y + (gait.current?.position.y ?? 0),
        g.position.z + Math.cos(s.heading) * carry.z,
      );
      if (!s.walking) {
        f.phase = 'drop';
        f.t = 0;
        b.position.y = BALL_R + 0.05;
        modelRef?.current?.play('fetch');
        modelRef?.current?.hop();
      }
    } else if (f.phase === 'drop') {
      f.t += dt;
      s.heading += wrapAngle(0 - s.heading) * Math.min(1, dt * 3);
      if (f.t > 1.8) {
        s.fetch = null;
        s.rest = 2;
        b.visible = false;
      }
    }
    return true;
  };

  useFrame((_, delta) => {
    const g = outer.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    const fetching = updateFetch(g, dt);
    // đang ăn, hoặc đang diễn phản ứng (được chạm, ăn mừng): đứng lại quay mặt ra người xem
    const freeze = frozen || (holdRef?.current ?? 0) > performance.now();
    // Mô hình đang làm động tác tại chỗ (mèo đang ngồi): dừng bước, quay mặt về phía người xem
    const seated = modelRef?.current?.holding?.() ?? false;
    if (seated) {
      s.walking = false;
      s.heading += wrapAngle(0 - s.heading) * Math.min(1, dt * 3);
    }
    if (freeze) {
      s.walking = false;
      s.heading += wrapAngle(0 - s.heading) * Math.min(1, dt * 8);
    } else if (stay && !fetching) {
      const far = Math.hypot(home[0] - g.position.x, home[2] - g.position.z) > 0.1;
      if (!s.walking && far && clearPath(area, g.position, home[0], home[2])) {
        s.target = { x: home[0], z: home[2] };
        s.stopAt = 0.05;
        s.walking = true;
      }
      if (!s.walking) s.heading += wrapAngle(0 - s.heading) * Math.min(1, dt * 3);
    }
    stepWander(s, g.position, dt, {
      area,
      mood,
      excited,
      speed: fetching ? 3.2 : stay ? 1.4 : undefined, // chạy nhanh khi đi nhặt bóng; về chỗ đứng hơi nhanh
      hold: fetching || seated || stay || freeze, // đang chờ bóng / vừa nhả bóng / đang ngồi / được giữ yên thì không tự đi dạo
    });
    g.rotation.y = s.heading;

    // Dáng đi: nhún lên xuống và lắc nhẹ theo quãng đường đã bước
    const bob = s.walking ? Math.abs(Math.sin(s.step * 5)) * 0.12 : 0;
    if (gait.current) {
      gait.current.position.y += (bob - gait.current.position.y) * Math.min(1, dt * 20);
      gait.current.rotation.z = s.walking ? Math.sin(s.step * 5) * 0.06 : gait.current.rotation.z * 0.9;
    }
  });

  // Chỗ đứng ban đầu chỉ đặt một lần, để trang vẽ lại (đổi độ no, đổi bé...) không kéo bé về giữa sân
  useEffect(() => {
    outer.current?.position.set(...home);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <group ref={outer}>
        {blob > 0 && <BlobShadow radius={blob} />}
        <group ref={gait}>{blob > 0 ? <NoCastShadow>{children}</NoCastShadow> : children}</group>
      </group>
      {/* Quả bóng tennis cho trò Ném bóng */}
      <mesh ref={ball} visible={false} castShadow={!blob}>
        <sphereGeometry args={[BALL_R, 20, 14]} />
        <meshStandardMaterial color="#d7f04a" roughness={0.7} />
      </mesh>
    </>
  );
}

// excited: đang được chơi cùng (nút "Chơi" trên trang): thú cưng nhảy liên tục (thỏ vẫy tay, cún vẫy đuôi), trứng lắc mạnh
// wander: vùng đi dạo (xem Wanderer); không truyền thì đứng yên tại `position` (ví dụ bé đồng hành ở trang Pomodoro)
// play = { id, n }: trò chơi vừa chọn ở khay "Chơi" (xem PET_PLAYS trong data/petMilestones.js)
// blobShadow: bé đi dạo không đổ bóng thật mà có vệt bóng mềm dưới chân (cảnh vẽ bóng tĩnh một lần cho nhẹ, nhất là WebGPU)
// accessories: danh sách model_key các món đang đeo (mỗi chỗ đeo một món)
// eating = { key, n }: bé đang ăn món có model_key `key` (mỗi lần cho ăn n tăng)
// stay: đang đi dạo thì về chỗ đứng và đứng yên (mở tủ đồ, xem quà, hoặc người dùng tắt đi dạo)
// trackRef: ref nhận nhóm đang mang bé (đi dạo thì vị trí đổi liên tục), để camera bám theo
// react = { kind, n }: diễn một phản ứng ăn mừng (petReactions.REACTIONS: session, task, goal, level, streak, harvest, order)
// onTouch(part): người dùng vừa chạm vào bé ở bộ phận `part` (head, ears, face, belly, back, feet; bé sơ sinh: cradle)
export default function Pet({ species = 'bunny', stage = 'baby', mood = 'normal', hungry = false, accessories = [], excited = false, play = null, position = [0, 0, 0], wander = null, blobShadow = false, stay = false, eating = null, react = null, onTouch, trackRef }) {
  const modelRef = useRef(null);
  const holdRef = useRef(0);
  const kind = speciesOf(species);
  const body =
    stage === 'egg' ? (
      <EggPet species={species} mood={mood} hungry={hungry} accessories={accessories} excited={excited} eating={eating} react={react} onTouch={onTouch} holdRef={holdRef} />
    ) : (
      <FluffyPet key={species} species={species} stage={stage} mood={mood} hungry={hungry} accessories={accessories} eating={eating} excited={excited} play={play} modelRef={modelRef} react={react} onTouch={onTouch} holdRef={holdRef} />
    );
  // Trứng chưa nở thì không đi lại được
  if (wander && stage !== 'egg') {
    const scale = kind.scale[stage] ?? kind.scale.adult;
    const carry = kind.carry && { y: kind.carry.y * scale, z: kind.carry.z * scale };
    return (
      <Wanderer area={wander} home={position} stay={stay} freeze={Boolean(eating)} holdRef={holdRef} mood={mood} excited={excited} play={play} carry={carry} modelRef={modelRef} blob={blobShadow ? scale * 1.25 : 0} trackRef={trackRef}>
        {body}
      </Wanderer>
    );
  }
  return (
    <group ref={trackRef} position={position}>
      {body}
    </group>
  );
}
