// Bản sao phía client của pet.hoursPerLevel và pet.milestones trong gamification.config.js (hai nơi phải khớp).
export const HOURS_PER_LEVEL = 1;

export const PET_MILESTONES = [
  { level: 3, icon: '🪙', label: '20 xu', reward: { type: 'coins', amount: 20 } },
  { level: 5, icon: '🌸', label: 'Hạt giống Anh đào', reward: { type: 'seed', item: 'seed_sakura', amount: 1 } },
  { level: 8, icon: '🎀', label: 'Phụ kiện nơ hồng', reward: { type: 'accessory', item: 'acc_ribbon_pink' } },
  { level: 10, icon: '🪙', label: '50 xu', reward: { type: 'coins', amount: 50 } },
  { level: 15, icon: '❄️', label: '2 hạt giống Sương giá', reward: { type: 'seed', item: 'seed_frost', amount: 2 } },
  { level: 20, icon: '👑', label: 'Phụ kiện vương miện vàng', reward: { type: 'accessory', item: 'acc_crown_gold' } },
  { level: 30, icon: '🪙', label: '100 xu', reward: { type: 'coins', amount: 100 } },
];

// Cấp thú cưng và tiến độ lên cấp kế tiếp theo tổng giờ học
export function getPetLevel(totalHours) {
  const level = 1 + Math.floor(totalHours / HOURS_PER_LEVEL);
  const percent = ((totalHours % HOURS_PER_LEVEL) / HOURS_PER_LEVEL) * 100;
  return { level, percent };
}
