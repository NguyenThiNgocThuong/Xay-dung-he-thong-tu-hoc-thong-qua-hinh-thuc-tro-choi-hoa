import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { SoftEnvironment } from './sceneKit.jsx';

// Bộ ánh sáng dùng chung cho các cảnh 3D. Mỗi bộ: độ phơi sáng (tone mapping), cường độ ánh sáng môi trường,
// đèn bán cầu (trời/đất), đèn chính `key` và đèn viền `rim` (đèn ngược phía sau cho vật thể nổi khỏi nền).
//  - dem-mua: phòng học đêm mưa ở trang Pomodoro (đèn bàn cam ấm phía trước, ánh mưa xanh ngoài cửa sổ phía sau)
//  - ban-ngay: sân thú cưng, khu vườn (nắng ấm trước mặt, viền sáng nhẹ phía sau)
export const LIGHT_PRESETS = {
  'dem-mua': {
    exposure: 0.75,
    env: 0.15,
    hemi: { sky: '#6b5fa6', ground: '#241a33', intensity: 0.6 },
    key: { color: '#ffb48a', intensity: 1.2, pos: [-3, 2, 2] }, // đèn bàn
    rim: { color: '#7fb6ff', intensity: 1.6, pos: [3, 2.5, -3] }, // ánh mưa ngoài cửa sổ
  },
  'ban-ngay': {
    // đèn trời/môi trường vừa phải, nắng chính mạnh hơn: có sáng tối rõ nên màu cây hoa đậm, không bị bạc
    exposure: 1.0,
    env: 0.32,
    hemi: { sky: '#fff6ea', ground: '#c9b294', intensity: 0.6 },
    key: { color: '#fff0de', intensity: 2.05, pos: [2.5, 5, 4.5] },
    rim: { color: '#fff0dc', intensity: 0.8, pos: [-3, 2.5, -4] },
  },
};

// Áp một bộ ánh sáng vào Canvas đang chứa nó.
// rim = false: tắt đèn viền (vd tắt mưa thì không còn ánh mưa ngoài cửa sổ).
// shadow = { range, mapSize, scale }: cho đèn chính đổ bóng; đèn hướng chỉ phụ thuộc hướng chiếu nên vị trí được nhân `scale`
// để khung bóng bao trọn cảnh lớn mà không đổi hướng sáng.
export default function PresetLights({ preset, rim = true, shadow = null }) {
  const p = LIGHT_PRESETS[preset] ?? LIGHT_PRESETS['ban-ngay'];
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const prev = gl.toneMappingExposure;
    gl.toneMappingExposure = p.exposure;
    return () => {
      gl.toneMappingExposure = prev;
    };
  }, [gl, p.exposure]);

  const k = shadow?.scale ?? 1;
  const keyPos = p.key.pos.map((v) => v * k);
  const range = shadow?.range ?? 10;
  const mapSize = shadow?.mapSize ?? 2048;
  return (
    <>
      <SoftEnvironment intensity={p.env} />
      <hemisphereLight args={[p.hemi.sky, p.hemi.ground, p.hemi.intensity]} />
      <directionalLight
        position={keyPos}
        color={p.key.color}
        intensity={p.key.intensity}
        castShadow={!!shadow}
        shadow-mapSize-width={mapSize}
        shadow-mapSize-height={mapSize}
        shadow-camera-left={-range}
        shadow-camera-right={range}
        shadow-camera-top={range}
        shadow-camera-bottom={-range}
        shadow-camera-far={Math.hypot(...keyPos) * 3}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight position={p.rim.pos.map((v) => v * k)} color={p.rim.color} intensity={rim ? p.rim.intensity : 0} />
    </>
  );
}
