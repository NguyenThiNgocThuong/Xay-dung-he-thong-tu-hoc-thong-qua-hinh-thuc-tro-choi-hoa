// Logic đi dạo của thú cưng quanh sân, tách khỏi React/three để kiểm thử được bằng Node.
// Wanderer trong Pet.jsx gọi stepWander mỗi khung hình. pos = { x, z } (vị trí bé, bị sửa trực tiếp),
// area = { minX, maxX, minZ, maxZ, blocked(x, z) } theo tọa độ cảnh.

// Tốc độ đi dạo (đơn vị/giây) và thời gian đứng nghỉ giữa hai lần đi theo tâm trạng: vui thì chạy tung tăng,
// buồn thì lững thững và hay đứng yên lâu
// (nghỉ lâu giữa các lần đi để người xem kịp ngắm bé và phụ kiện)
export const WANDER_STYLE = {
  happy: { speed: 1.2, rest: [3, 6] },
  normal: { speed: 0.9, rest: [4, 8] },
  hungry: { speed: 0.6, rest: [5, 9] },
  sad: { speed: 0.4, rest: [6, 12] },
};
export const TURN_SPEED = 6; // rad/giây khi quay mặt theo hướng đi
const RETRY_AFTER = 0.5; // không tìm được điểm đến thì thử lại sau chừng này giây

export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const newWanderState = () => ({ walking: false, rest: 1.5, target: { x: 0, z: 0 }, heading: 0, step: 0, stopAt: 0.05 });

// Đoạn thẳng từ `from` tới (x, z) không được cắt qua vật cản; kiểm tra dày theo độ dài (mỗi 0.05 đơn vị)
// để đường dài không lách qua góc vật cản giữa hai điểm kiểm tra
export function clearPath(area, from, x, z) {
  const n = Math.max(4, Math.ceil(Math.hypot(x - from.x, z - from.z) / 0.05));
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (area.blocked(from.x + (x - from.x) * k, from.z + (z - from.z) * k)) return false;
  }
  return true;
}

// Chọn ngẫu nhiên một điểm trong vùng, cách `from` ít nhất minDist và đi thẳng tới được; ghi vào `out`
export function pickTarget(area, from, out, minDist = 1.2, random = Math.random) {
  for (let tries = 0; tries < 30; tries++) {
    const x = area.minX + random() * (area.maxX - area.minX);
    const z = area.minZ + random() * (area.maxZ - area.minZ);
    if (Math.hypot(x - from.x, z - from.z) > minDist && clearPath(area, from, x, z)) {
      out.x = x;
      out.z = z;
      return true;
    }
  }
  return false;
}

// Một bước mô phỏng. hold = true khi trò Ném bóng đang giữ bé đứng yên (chờ bóng bay, vừa nhả bóng).
// Trả về true nếu bé vừa tới nơi trong bước này.
export function stepWander(s, pos, dt, { area, mood = 'normal', excited = false, speed: speedOverride, hold = false, random = Math.random }) {
  const style = WANDER_STYLE[mood] ?? WANDER_STYLE.normal;
  const speed = speedOverride ?? (excited ? 2.6 : style.speed);

  if (!s.walking) {
    if (hold) return false;
    // Đứng nghỉ thì quay mặt dần về phía người xem (+z); hết giờ nghỉ thì chọn chỗ mới để đi
    s.heading += wrapAngle(0 - s.heading) * Math.min(1, dt * 2);
    s.rest -= excited ? dt * 4 : dt;
    if (s.rest <= 0) {
      s.walking = pickTarget(area, pos, s.target, 1.2, random);
      if (!s.walking) s.rest = RETRY_AFTER; // không tìm được thì thử lại sau ít lâu
    }
    return false;
  }

  const dx = s.target.x - pos.x;
  const dz = s.target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < s.stopAt) {
    s.walking = false;
    const [a, b] = style.rest;
    s.rest = a + random() * (b - a);
    return true;
  }
  const want = Math.atan2(dx, dz); // mô hình nhìn theo +z
  const diff = wrapAngle(want - s.heading);
  s.heading += Math.sign(diff) * Math.min(Math.abs(diff), TURN_SPEED * dt);
  // Quay gần đúng hướng rồi mới bước, đỡ trượt ngang
  if (Math.abs(diff) < 0.6) {
    const stepLen = Math.min(dist, speed * dt);
    pos.x += (dx / dist) * stepLen;
    pos.z += (dz / dist) * stepLen;
    s.step += stepLen;
  }
  return false;
}
