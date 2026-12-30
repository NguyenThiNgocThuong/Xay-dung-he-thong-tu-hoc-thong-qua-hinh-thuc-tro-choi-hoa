// Bản sao luật khu vườn phía client (chỉ để hiển thị). PHẢI khớp plant.harvest / plant.water trong
// server/src/config/gamification.config.js và harvestCoins trong server/src/utils/rules.js.
export const HARVEST = { coinRate: 1.5, minCoins: 10 };
export const WATER = { minutesPerDrop: 10, taskDone: 1, goalDone: 3, perPlant: 1 };

// Giá bán nông sản mặc định ở Chợ (giá thật là items.price, admin có thể chỉnh)
export const harvestCoins = (seedPrice) => Math.max(HARVEST.minCoins, Math.round(seedPrice * HARVEST.coinRate));

// Tưới xong đất giữ ẩm bấy nhiêu giờ (khớp plant.moistHours); trong lúc còn ẩm không tưới được
export const MOIST_HOURS = 24;

// Số giờ (làm tròn lên) còn lại tới khi tưới được tiếp; 0 nếu đã tưới được. lastWateredAt dạng 'YYYY-MM-DD HH:mm:ss' giờ máy
export function hoursUntilDry(lastWateredAt, now = Date.now()) {
  if (!lastWateredAt) return 0;
  const t = new Date(String(lastWateredAt).replace(' ', 'T')).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.ceil((t + MOIST_HOURS * 3600000 - now) / 3600000));
}
