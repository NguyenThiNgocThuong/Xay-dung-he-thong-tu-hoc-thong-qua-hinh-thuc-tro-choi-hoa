import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

// Thú cưng là một chú thỏ con low-poly dựng từ khối cơ bản.
// stage: egg | baby | teen | adult  -  mood: happy | normal | hungry | sad
const STAGE_SCALE = { egg: 0.85, baby: 0.75, teen: 0.9, adult: 1.05 };

// Màu lông và độ nảy theo cảm xúc: vui thì trắng hồng, buồn thì xám nhạt
const MOOD_STYLE = {
  happy: { body: '#fffaf6', bounce: 0.2, speed: 5 },
  normal: { body: '#f9f1e8', bounce: 0.06, speed: 2.4 },
  hungry: { body: '#f2dfcd', bounce: 0.03, speed: 1.4 },
  sad: { body: '#d8d2d8', bounce: 0, speed: 1 },
};

const INNER_EAR = '#ffb6c8';
const NOSE = '#ff8fab';

function Mat({ color }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.85} />;
}

function Egg() {
  return (
    <group>
      <mesh castShadow position={[0, 0.6, 0]} scale={[0.78, 1, 0.78]}>
        <icosahedronGeometry args={[0.6, 1]} />
        <Mat color="#fbf3e4" />
      </mesh>
      {[
        [0.25, 0.85, 0.36],
        [-0.3, 0.55, 0.32],
        [0.05, 0.35, 0.45],
      ].map((p) => (
        <mesh key={p.join()} position={p}>
          <icosahedronGeometry args={[0.08, 0]} />
          <Mat color="#ffb6c8" />
        </mesh>
      ))}
    </group>
  );
}

function Rabbit({ stage, mood }) {
  const style = MOOD_STYLE[mood] ?? MOOD_STYLE.normal;
  const body = style.body;
  const happy = mood === 'happy';
  const sad = mood === 'sad';
  const eyeY = sad ? 0.97 : 1.05;

  return (
    <group>
      {/* Thân tròn mềm */}
      <mesh castShadow position={[0, 0.45, 0]} scale={[1, 0.92, 1]}>
        <icosahedronGeometry args={[0.5, 1]} />
        <Mat color={body} />
      </mesh>
      <mesh position={[0, 0.4, 0.3]} scale={[0.75, 0.7, 0.45]}>
        <icosahedronGeometry args={[0.4, 1]} />
        <Mat color="#ffffff" />
      </mesh>

      {/* Đầu */}
      <mesh castShadow position={[0, 1.0, 0.04]} scale={[1.12, 0.96, 1]}>
        <icosahedronGeometry args={[0.42, 1]} />
        <Mat color={body} />
      </mesh>

      {/* Tai (màu lông lấy từ cảm xúc) */}
      {[1, -1].map((side) => {
        const droop = sad;
        const tilt = droop ? 1.25 : mood === 'hungry' ? 0.38 : 0.14;
        const x = droop ? 0.36 : 0.2;
        const y = droop ? 1.42 : 1.68;
        return (
          <group key={side} position={[x * side, y, -0.02]} rotation={[0, 0, -tilt * side]}>
            <mesh castShadow scale={[0.17, 0.58, 0.12]}>
              <icosahedronGeometry args={[1, 1]} />
              <Mat color={body} />
            </mesh>
            <mesh position={[0, 0, 0.05]} scale={[0.09, 0.42, 0.06]}>
              <icosahedronGeometry args={[1, 0]} />
              <Mat color={INNER_EAR} />
            </mesh>
          </group>
        );
      })}

      {/* Mắt: híp lại khi vui, tròn đen long lanh bình thường */}
      {[1, -1].map((side) => (
        <group key={side} position={[0.17 * side, eyeY, 0.4]}>
          <mesh scale={[1, happy ? 0.45 : 1, 0.7]}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <meshStandardMaterial color="#2b1f26" />
          </mesh>
          {!happy && (
            <mesh position={[0.02 * side, 0.025, 0.04]}>
              <sphereGeometry args={[0.02, 6, 5]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
          )}
        </group>
      ))}

      {/* Má hồng */}
      {[1, -1].map((side) => (
        <mesh key={side} position={[0.3 * side, 0.88, 0.34]} scale={[1, 0.6, 0.4]}>
          <sphereGeometry args={[0.08, 8, 6]} />
          <meshStandardMaterial color="#ffa0b8" transparent opacity={happy ? 0.95 : 0.55} />
        </mesh>
      ))}

      {/* Mũi và miệng */}
      <mesh position={[0, 0.96, 0.45]} scale={[1.1, 0.8, 0.7]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color={NOSE} />
      </mesh>
      {mood === 'hungry' && (
        <mesh position={[0, 0.86, 0.43]} scale={[1, 0.8, 0.5]}>
          <sphereGeometry args={[0.05, 8, 6]} />
          <meshStandardMaterial color="#6a3040" />
        </mesh>
      )}
      {sad && (
        <mesh position={[0.26, 0.9, 0.38]} scale={[0.6, 1, 0.5]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshStandardMaterial color="#9fd8f5" />
        </mesh>
      )}

      {/* Ria mép */}
      {[1, -1].map((side) =>
        [0.03, -0.03].map((dy) => (
          <mesh
            key={`${side}${dy}`}
            position={[0.3 * side, 0.93 + dy, 0.42]}
            rotation={[0, 0, (dy > 0 ? 0.12 : -0.12) * side]}
          >
            <boxGeometry args={[0.22, 0.008, 0.008]} />
            <meshStandardMaterial color="#b8a9b0" />
          </mesh>
        )),
      )}

      {/* Đuôi bông */}
      <mesh position={[0, 0.34, -0.5]}>
        <icosahedronGeometry args={[0.17, 1]} />
        <Mat color="#ffffff" />
      </mesh>

      {/* Chân trước và chân sau */}
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh castShadow position={[0.17 * side, 0.1, 0.33]} scale={[0.8, 0.7, 1]}>
            <icosahedronGeometry args={[0.1, 0]} />
            <Mat color={body} />
          </mesh>
          <mesh castShadow position={[0.3 * side, 0.09, 0.05]} scale={[0.9, 0.5, 1.6]}>
            <icosahedronGeometry args={[0.12, 0]} />
            <Mat color={body} />
          </mesh>
          <mesh position={[0.3 * side, 0.09, 0.14]} scale={[0.6, 0.3, 0.6]}>
            <icosahedronGeometry args={[0.08, 0]} />
            <Mat color={INNER_EAR} />
          </mesh>
        </group>
      ))}

      {/* Trưởng thành: cài một bông hoa hồng bên tai, gắn với hình ảnh khu vườn */}
      {stage === 'adult' && (
        <group position={[0.32, 1.3, 0.15]}>
          <mesh>
            <sphereGeometry args={[0.05, 8, 6]} />
            <Mat color="#ffd23a" />
          </mesh>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0]} scale={[1, 1, 0.5]}>
                <sphereGeometry args={[0.06, 8, 6]} />
                <Mat color="#ff7fa3" />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
}

export default function Pet({ stage = 'baby', mood = 'normal', position = [0, 0, 0] }) {
  const ref = useRef();
  const style = MOOD_STYLE[mood] ?? MOOD_STYLE.normal;

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    if (stage === 'egg') {
      // Trứng lắc lư nhẹ
      g.rotation.z = Math.sin(t * 2.2) * 0.08;
      g.position.y = position[1];
      return;
    }
    // Thỏ nhún nhảy theo cảm xúc, xoay đầu nhẹ nhìn quanh
    g.position.y = position[1] + Math.abs(Math.sin(t * style.speed)) * style.bounce;
    g.rotation.y = Math.sin(t * 0.6) * 0.35;
    g.rotation.z = mood === 'sad' ? Math.sin(t * 0.8) * 0.05 : 0;
  });

  return (
    <group ref={ref} position={position} scale={STAGE_SCALE[stage] ?? 1}>
      {stage === 'egg' ? <Egg /> : <Rabbit stage={stage} mood={mood} />}
    </group>
  );
}
