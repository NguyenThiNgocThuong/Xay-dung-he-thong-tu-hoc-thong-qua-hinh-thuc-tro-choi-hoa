import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import Pet from '../three/Pet.jsx';
import PresetLights from '../three/lightPresets.jsx';
import { perkText, speciesLook } from '../data/petMilestones.js';
import { makeRenderer } from '../three/renderer.js';
import { Precompile } from '../three/sceneKit.jsx';

// Bé thú cưng đang mang theo ngồi cạnh bộ đếm Pomodoro: cảnh 3D nhỏ nền trong suốt đặt trên phòng học đêm mưa.
// pet: dữ liệu GET /api/pet; studying: đang chạy phiên tập trung; cheer: vừa xong phiên (bé nhảy mừng);
// message: lời bé nói trong bong bóng (kết quả kỹ năng sau phiên), không có thì hiện lời mặc định;
// rain: phòng đang mưa (tắt mưa thì tắt ánh mưa xanh viền sau lưng bé).
export default function PetCompanion({ pet, studying, cheer, message, rain = true }) {
  const [ready, setReady] = useState(false); // shader đã biên dịch trước xong, bắt đầu vẽ
  const look = speciesLook(pet.species);
  const hatched = pet.stage !== 'egg';
  const text =
    message ||
    (studying
      ? `${pet.name} đang học cùng bạn · ${look.perkName}: ${perkText(pet.perk)}`
      : hatched
        ? `${pet.name} sẵn sàng rồi! Bấm Bắt đầu nhé`
        : `${pet.name} đang ngủ trong giỏ, học cùng bé để bé thức dậy nhé`);

  return (
    // Điện thoại: góc trên bên phải (bảng đếm giờ chiếm phần dưới); màn hình rộng: góc dưới bên phải
    <div className="pointer-events-none absolute right-2 top-2 z-[1] flex w-32 flex-col items-center sm:bottom-14 sm:right-4 sm:top-auto sm:w-48">
      <p
        role="status"
        className="mb-1 max-w-full rounded-2xl border border-white/20 bg-black/55 px-2.5 py-1.5 text-center text-[10px] font-bold leading-tight text-[color:var(--studio-lantern)] backdrop-blur sm:text-xs"
      >
        {text}
      </p>
      <div className="pointer-events-auto h-32 w-full sm:h-52">
        <Canvas
          frameloop={ready ? 'always' : 'never'} // chỉ vẽ khi shader đã biên dịch trước xong (Precompile)
          dpr={[1, 1.5]} gl={makeRenderer({ alpha: true })} camera={{ position: [0, 1.35, 5.4], fov: 32 }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
          {/* Ánh sáng phòng học đêm mưa: đèn bàn cam ấm phía trước, ánh mưa xanh từ cửa sổ viền sau lưng bé */}
          <PresetLights preset="dem-mua" rim={rain} />
          {/* Đèn bổ sung ấm nhẹ từ phía trước: giữ không khí đêm nhưng lông trắng của bé không bị xám, mắt rõ hơn */}
          <directionalLight position={[0.5, 1.6, 4]} intensity={0.7} color="#ffe2c4" />
          <Pet
            species={pet.species}
            stage={pet.stage}
            mood={cheer ? 'happy' : pet.mood}
            accessories={(pet.accessories ?? []).map((a) => a.modelKey)}
            excited={cheer}
          />
          <Precompile onReady={() => setReady(true)} />
      </Canvas>
      </div>
    </div>
  );
}
