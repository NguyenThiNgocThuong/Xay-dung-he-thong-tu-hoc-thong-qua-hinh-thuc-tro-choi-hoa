/**
 * TẬP TIN: data/petCheer.js – kênh "bé ăn mừng thành tích" dùng chung cho mọi trang.
 * HOẠT ĐỘNG: nơi có thành tích học tập (xong phiên/nhiệm vụ/mục tiêu, lên cấp, chuỗi ngày) gọi celebrate().
 *   Chỉ ăn mừng việc học, không ăn mừng hoạt động trò chơi (thu hoạch, bán nông sản...).
 *   Trang đang có bé (Pomodoro ở trang Mục tiêu, trang Thú cưng) nghe sự kiện `pet-cheer` và diễn ngay; không trang nào
 *   nghe thì thành tích được cất vào localStorage, lần tới mở trang Thú cưng bé sẽ ăn mừng bù.
 *   Loại thành tích trùng tên phản ứng trong three/petReactions.js (REACTIONS).
 */
const KEY = 'pet-cheers';
const EVENT = 'pet-cheer';
const KEEP_DAYS = 3; // thành tích cũ hơn thì thôi không ăn mừng bù
const MAX_QUEUE = 6;

// Thứ tự ưu tiên khi nhiều thành tích cùng lúc (giống CHEER_PRIORITY của petReactions.js, chép lại để trang không phải nạp module 3D)
const PRIORITY = ['level', 'goal', 'streak', 'task', 'session'];
export const byCheerRank = (a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind);
export const topCheer = (list) => [...list].sort(byCheerRank)[0] ?? null;

function readQueue() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    const since = Date.now() - KEEP_DAYS * 86400000;
    return Array.isArray(list) ? list.filter((c) => c.at > since && PRIORITY.includes(c.kind)) : [];
  } catch {
    return [];
  }
}
function writeQueue(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_QUEUE)));
  } catch {
    // không lưu được thì thôi
  }
}

// Báo thành tích: list = [{ kind, text }] (text có thể chứa {name} = tên bé). Có trang đang nghe thì trang đó nhận
// (đặt detail.handled = true), không thì cất lại chờ mở trang Thú cưng.
export function celebrate(list) {
  const items = (Array.isArray(list) ? list : [list]).filter(Boolean).map((c) => ({ ...c, at: Date.now() }));
  if (!items.length) return;
  const detail = { items, handled: false };
  window.dispatchEvent(new CustomEvent(EVENT, { detail }));
  if (!detail.handled) writeQueue([...readQueue(), ...items]);
}

// Lấy (và xóa) các thành tích đang chờ ăn mừng bù
export function takeCheers() {
  const list = readQueue();
  writeQueue([]);
  return list;
}

// Nghe thành tích mới khi đang ở trang có bé; handler(items) trả false nếu không nhận. Trả hàm hủy nghe.
export function listenCheers(handler) {
  const on = (e) => {
    if (handler(e.detail.items) !== false) e.detail.handled = true;
  };
  window.addEventListener(EVENT, on);
  return () => window.removeEventListener(EVENT, on);
}

// Thành tích rút ra từ kết quả một phiên học (POST /sessions/:id/finish)
export function cheersFromSession(res) {
  if (!res?.counted) return [];
  const out = [];
  for (const l of res.reward?.levelUps ?? []) out.push({ kind: 'level', text: `🌟 Chúc mừng bạn lên ${l.name}! {name} nhảy cao mừng bạn` });
  if (res.pet?.levelUp) out.push({ kind: 'level', text: `🎈 {name} lớn lên cấp ${res.pet.level} nhờ bạn chăm học!` });
  if (res.autoCompleted?.goal) out.push({ kind: 'goal', text: `🏆 Hoàn thành mục tiêu "${res.autoCompleted.goal.title}"! {name} ăn mừng rộn ràng` });
  if (res.streakMilestone) out.push({ kind: 'streak', text: `🔥 Chuỗi ${res.streakMilestone} ngày học liên tục! {name} nhảy điệu lửa` });
  if (res.autoCompleted?.task) out.push({ kind: 'task', text: `✅ Xong nhiệm vụ "${res.autoCompleted.task.title}"! {name} xoay vòng khen bạn` });
  return out;
}

// Thành tích rút ra từ phần thưởng chung (xong nhiệm vụ/mục tiêu bằng tay): lên cấp luôn được ăn mừng
export const levelCheers = (reward) =>
  (reward?.levelUps ?? []).map((l) => ({ kind: 'level', text: `🌟 Chúc mừng bạn lên ${l.name}! {name} nhảy cao mừng bạn` }));
