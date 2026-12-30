// Phản ứng đáng yêu của thú cưng (không phụ thuộc React, dùng chung cho mọi loài):
//   - Chạm vào bé: touchPart() đổi điểm chạm thành bộ phận (đầu, tai, mặt, bụng, lưng/đuôi, chân), mỗi bộ phận một phản ứng.
//   - Đói/buồn: bé tự diễn hungry/sad lặp lại (kèm bong bóng thèm ăn / mây mưa trên đầu, MoodSign trong Pet.jsx).
//   - Ăn mừng thành tích (xong phiên, nhiệm vụ, mục tiêu, lên cấp, chuỗi ngày, thu hoạch): cùng hệ thống.
// Mỗi phản ứng: dur (giây), start(model) gọi động tác sẵn có của mô hình (hop/wave/give/play), pose(k, t, e) trả độ lệch
// của cả thân (y, rx, ry, rz, sx, sy) và độ nghiêng đầu headZ; k = tiến độ 0..1, t = giây đã chạy, e = độ mạnh vào/ra.
// burst: emoji bay lên quanh đầu bé (EmojiBurst trong Pet.jsx).

const TAU = Math.PI * 2;
// Độ mạnh vào/ra mượt ở đầu và cuối phản ứng
export const easeInOut = (k, edge = 0.15) => Math.min(1, k / edge, (1 - k) / edge);
// Nhảy parabol trong khoảng [a, b] của tiến độ k, cao h
const jump = (k, a, b, h) => (k > a && k < b ? h * 4 * ((k - a) / (b - a)) * (1 - (k - a) / (b - a)) : 0);
const spin = (k, a, b) => (k <= a ? 0 : k >= b ? TAU : TAU * (0.5 - Math.cos(((k - a) / (b - a)) * Math.PI) / 2));

export const REACTIONS = {
  /* ---------- Chạm vào bé ---------- */
  // Xoa đầu: rụt người, dụi đầu qua lại vào tay, tim bay
  head: {
    dur: 2.4,
    burst: { list: ['💗', '💕', '💖'], n: 6 },
    pose: (k, t, e) => ({ sy: 1 - 0.08 * e, sx: 1 + 0.05 * e, headZ: Math.sin(t * 3.2) * 0.26 * e, rz: Math.sin(t * 3.2) * 0.05 * e }),
  },
  // Chạm tai: lắc đầu phành phạch vì nhột
  ears: {
    dur: 1.3,
    burst: { list: ['💫', '✨'], n: 4 },
    pose: (k, t, e) => ({ ry: Math.sin(t * 24) * 0.22 * e, headZ: Math.sin(t * 24 + 1) * 0.3 * e, y: jump(k, 0.05, 0.35, 0.15) }),
  },
  // Chạm mũi (boop): ngửa ra hít hít rồi hắt xì chúi về trước
  face: {
    dur: 1.6,
    burst: { list: ['💦', '✨', '💨'], n: 5, at: 0.45 },
    pose: (k) => {
      const back = k < 0.42 ? Math.sin((k / 0.42) * Math.PI * 0.5) : 0;
      const sneeze = k >= 0.42 ? Math.exp(-((k - 0.47) ** 2) / 0.004) : 0;
      return { rx: -0.22 * back + 0.32 * sneeze, sy: 1 + 0.06 * back - 0.12 * sneeze, y: jump(k, 0.44, 0.62, 0.12) };
    },
  },
  // Cù bụng: cười ngặt nghẽo lắc lư, nảy tưng tưng
  belly: {
    dur: 2,
    start: (m) => m.hop?.(),
    burst: { list: ['😆', '🎶', '✨'], n: 6 },
    pose: (k, t, e) => ({ rz: Math.sin(t * 26) * 0.14 * e, sy: 1 + Math.sin(t * 13) * 0.05 * e, y: Math.abs(Math.sin(t * 9)) * 0.1 * e }),
  },
  // Chạm lưng/đuôi: xoay vòng đuổi theo đuôi mình
  back: {
    dur: 1.8,
    start: (m) => m.wave?.(),
    burst: { list: ['🌀', '💨'], n: 4 },
    pose: (k) => ({ ry: spin(k, 0.05, 0.85), y: Math.abs(Math.sin(k * Math.PI * 6)) * 0.08 * (k < 0.85 ? 1 : 0) }),
  },
  // Chạm chân: nhún nhảy giậm chân như đang múa
  feet: {
    dur: 1.9,
    start: (m) => m.hop?.(),
    burst: { list: ['🎵', '🎶'], n: 5 },
    pose: (k, t, e) => ({ y: Math.abs(Math.sin(t * 10)) * 0.16 * e, rz: Math.sin(t * 5) * 0.12 * e, ry: Math.sin(t * 5) * 0.25 * e }),
  },
  // Giai đoạn sơ sinh (bé ngủ trong giỏ): giỏ đung đưa nhè nhẹ
  cradle: {
    dur: 2.4,
    burst: { list: ['💤', '💗'], n: 4 },
    pose: (k, t, e) => ({ rz: Math.sin(t * 4) * 0.09 * e }),
  },

  /* ---------- Tâm trạng xấu (tự diễn lặp lại vài giây một lần, xem Pet.jsx) ---------- */
  // Đói: bụng sôi, cả người run run co lại
  hungry: {
    dur: 1.3,
    pose: (k, t, e) => ({ rz: Math.sin(t * 42) * 0.05 * e, sy: 1 - 0.06 * e, sx: 1 + 0.04 * e }),
  },
  // Buồn: thở dài, gục người xuống, đầu nghiêng, trái tim vỡ bay lên
  // Buồn: gục đầu khóc, vai nấc từng hồi (nhún nhanh lên xuống), lắc đầu nhẹ
  sad: {
    dur: 3.2,
    burst: { list: ['💔', '💧', '💧'], n: 4, at: 0.25 },
    pose: (k, t, e) => {
      const sob = Math.max(0, Math.sin(t * 14)) * (0.5 + 0.5 * Math.sin(t * 2.2)); // nấc từng cơn
      return { sy: 1 - 0.1 * e - sob * 0.05 * e, sx: 1 + 0.04 * e + sob * 0.03 * e, y: sob * 0.03 * e, rx: 0.2 * e, ry: Math.sin(t * 3) * 0.08 * e, headZ: 0.24 * e };
    },
  },

  /* ---------- Ăn mừng thành tích ---------- */
  // Xong phiên học: nhảy hai cái và vẫy tay
  session: {
    dur: 2.2,
    start: (m) => (m.hop?.(), m.wave?.()),
    burst: { list: ['⭐', '✨'], n: 6 },
    pose: (k) => ({ y: jump(k, 0.05, 0.4, 0.35) + jump(k, 0.45, 0.8, 0.35) }),
  },
  // Xong nhiệm vụ: bật nhảy xoay một vòng trên không
  task: {
    dur: 2.4,
    start: (m) => m.wave?.(),
    burst: { list: ['✅', '⭐', '✨'], n: 7 },
    pose: (k) => ({ y: jump(k, 0.1, 0.7, 0.8), ry: spin(k, 0.15, 0.65), sy: k < 0.1 ? 1 - Math.sin((k / 0.1) * Math.PI) * 0.15 : 1 }),
  },
  // Xong mục tiêu: màn ăn mừng lớn: ba cú nhảy, xoay vòng, lắc lư, pháo giấy, động tác đặc trưng (tặng hoa, nghiêng đầu...)
  goal: {
    dur: 4.2,
    start: (m) => (m.give?.(), m.wave?.()),
    burst: { list: ['🎉', '🎊', '🏆', '💖', '✨'], n: 14 },
    pose: (k, t, e) => ({
      y: jump(k, 0.02, 0.22, 0.5) + jump(k, 0.24, 0.44, 0.5) + jump(k, 0.46, 0.76, 1),
      ry: spin(k, 0.48, 0.74),
      rz: k > 0.78 ? Math.sin(t * 12) * 0.12 * e : 0,
    }),
  },
  // Lên cấp: lấy đà, bật thật cao xoay vòng, tiếp đất ép bẹp rồi nảy lại
  level: {
    dur: 3.4,
    burst: { list: ['🌟', '✨', '⬆️', '👑'], n: 12 },
    pose: (k) => {
      const crouch = k < 0.15 ? Math.sin((k / 0.15) * Math.PI) : 0;
      const land = k > 0.7 && k < 0.85 ? Math.sin(((k - 0.7) / 0.15) * Math.PI) : 0;
      return { y: jump(k, 0.15, 0.7, 1.6), ry: spin(k, 0.2, 0.65) * 2, sy: 1 - 0.2 * crouch - 0.18 * land, sx: 1 + 0.12 * (crouch + land) };
    },
  },
  // Đạt mốc chuỗi ngày: nhảy điệu lửa: lắc hông, nhún theo nhịp
  streak: {
    dur: 3,
    start: (m) => m.wave?.(),
    burst: { list: ['🔥', '🔥', '✨'], n: 9 },
    pose: (k, t, e) => ({ rz: Math.sin(t * 8) * 0.16 * e, ry: Math.sin(t * 4) * 0.4 * e, y: Math.abs(Math.sin(t * 8)) * 0.14 * e }),
  },
};

// Thứ tự ưu tiên khi nhiều thành tích cùng lúc: chỉ diễn phản ứng lớn nhất
export const CHEER_PRIORITY = ['level', 'goal', 'streak', 'task', 'session'];

// Điểm chạm -> bộ phận. p, head: tọa độ trong khung của mô hình (mặt hướng +z, chân ở y = 0, chưa thu phóng).
// shape = { headR: bán kính đầu, footY: độ cao chân, backZ: z phía sau thân (đuôi) }
export function touchPart(p, head, shape) {
  const { headR: R, footY, backZ } = shape;
  if (p.y < footY) return 'feet';
  const d = Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z);
  if (d < R * 1.2) {
    if (p.y > head.y + R * 0.38) return 'head';
    if (p.y < head.y - R * 0.45) return 'belly'; // cằm/ngực (hamster: cả phần bụng tròn)
    if (p.z < head.z - R * 0.3) return 'head'; // sau gáy cũng là xoa đầu
    return 'face';
  }
  if (p.y > head.y) return 'ears';
  if (p.z < backZ) return 'back';
  return 'belly';
}
