import { stageLook } from './stageLook.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box3, CanvasTexture, Group, Shape, Vector3 } from 'three';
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
  bunny: { create: createBunny, scale: { baby: 0.48, teen: 0.6, adult: 0.7 }, fit: FIT.bunny, mouth: { y: 1.3, z: 1.15 } },
  // carry: chỗ ngậm bóng khi chơi Ném bóng (tọa độ chưa thu phóng, tính từ chân, phía trước mặt)
  dog: { create: createPuppy, scale: { baby: 0.62, teen: 0.76, adult: 0.88 }, fit: FIT.dog, carry: { y: 1.2, z: 0.82 }, mouth: { y: 1.25, z: 1.35 } },
  cat: { create: createCat, scale: { baby: 0.55, teen: 0.66, adult: 0.76 }, fit: FIT.cat, mouth: { y: 1.25, z: 1.5 } },
  // hamster thu nhỏ còn một nửa (trước là 0.58/0.7/0.82) cho đúng dáng chuột con
  hamster: { create: createHamster, scale: { baby: 0.29, teen: 0.35, adult: 0.41 }, fit: FIT.hamster, mouth: { y: 0.75, z: 1.55 } },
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
function FluffyPet({ species, stage, mood, accessories, excited, play, modelRef, eating }) {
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
  useFrame((state, dt) => {
    bunny.update(Math.min(dt, 0.05), state.clock.elapsedTime, { excited, pointer: state.pointer, camera: state.camera });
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
    <group scale={kind.scale[stage] ?? kind.scale.adult}>
      {eating && <EatingFood eating={eating} at={kind.mouth} scale={kind.scale[stage] ?? kind.scale.adult} />}
      <group ref={nod}>
      <primitive
        object={bunny.root}
        onClick={(e) => {
          e.stopPropagation();
          bunny.hop(); // chạm vào thú cưng thì nó nhảy
          bunny.wave();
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
  );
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
    holder.current.scale.setScalar(s);
    holder.current.rotation.y = Math.sin(t * 2) * 0.25;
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
          <meshStandardMaterial color={i % 3 ? '#e6b36a' : '#ffffff'} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

// Giai đoạn đầu (stage 'egg'): bé con ngủ trong giỏ mây (Cradle.js). Chỉ đội được đồ trên đầu/mặt (cổ, người nằm dưới chăn)
function EggPet({ species, accessories, excited, eating }) {
  const cradle = useMemo(() => createCradle(species), [species]);
  useFrame(({ clock }) => cradle.update(clock.getElapsedTime(), excited));
  const worn = accessories.filter((a) => wardrobeGroupOf(a) === 'head');
  return (
    <group scale={EGG_SCALE}>
      <primitive object={cradle.root} />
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
function Wanderer({ area, home, mood, excited, play, carry, modelRef, blob = 0, stay = false, freeze = false, trackRef, children }) {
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
export default function Pet({ species = 'bunny', stage = 'baby', mood = 'normal', accessories = [], excited = false, play = null, position = [0, 0, 0], wander = null, blobShadow = false, stay = false, eating = null, trackRef }) {
  const modelRef = useRef(null);
  const kind = speciesOf(species);
  const body =
    stage === 'egg' ? (
      <EggPet species={species} accessories={accessories} excited={excited} eating={eating} />
    ) : (
      <FluffyPet key={species} species={species} stage={stage} mood={mood} accessories={accessories} eating={eating} excited={excited} play={play} modelRef={modelRef} />
    );
  // Trứng chưa nở thì không đi lại được
  if (wander && stage !== 'egg') {
    const scale = kind.scale[stage] ?? kind.scale.adult;
    const carry = kind.carry && { y: kind.carry.y * scale, z: kind.carry.z * scale };
    return (
      <Wanderer area={wander} home={position} stay={stay} freeze={Boolean(eating)} mood={mood} excited={excited} play={play} carry={carry} modelRef={modelRef} blob={blobShadow ? scale * 1.25 : 0} trackRef={trackRef}>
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
