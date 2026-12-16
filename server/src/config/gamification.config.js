// Mọi hằng số của luật trò chơi hóa nằm ở đây để chỉnh sau buổi kiểm thử với GVHD
// mà không phải sửa code xử lý.
const gamificationConfig = {
  session: {
    defaultMinutes: 25,
    minValidMinutes: 5, // dừng sớm dưới mức này thì không tính
  },
  xp: {
    perMinute: 1,
    taskCompleted: 10,
    goalCompleted: 50,
    dailyCapFromSessions: 300,
  },
  coins: {
    minutesPerCoin: 5,
    streakMilestones: { 3: 10, 7: 30, 30: 100 }, // số ngày: số xu thưởng
  },
  level: {
    // Tổng XP cần để đạt cấp n = base * n * (n - 1)  =>  lên cấp n+1 cần thêm 100 * n XP
    base: 50,
    // Dữ liệu cấp độ nằm ở bảng levels (database/seed.sql sinh theo công thức trên); từ Đợt 2 server đọc bảng levels,
    // sửa công thức thì phải sửa lại seed. Xu thưởng khi lên cấp n = bonusCoinsPerLevel * n (cột levels.bonus_coins).
    bonusCoinsPerLevel: 5,
  },
  pet: {
    maxSatiety: 100,
    satietyLossPerDay: 20,
    satietyPerSession: 10,
    hungryBelow: 30,
    sadAfterIdleDays: 2,
    // Cấp thú cưng = 1 + số giờ học / hoursPerLevel. Đạt cấp mốc thì nhận thưởng một lần (khớp client/src/data/petMilestones.js)
    hoursPerLevel: 1,
    // Giai đoạn (pets.stage) suy ra từ cấp thú cưng, chỉ là cột lưu sẵn: đạt cấp tối thiểu nào thì vào giai đoạn đó.
    // pets.growth_points = tổng phút học đã tính cho thú cưng (cấp = 1 + growth_points / 60 / hoursPerLevel)
    stageMinLevel: { egg: 1, baby: 2, teen: 8, adult: 15 },
    milestones: [
      { level: 3, reward: { type: 'coins', amount: 20 } },
      { level: 5, reward: { type: 'seed', item: 'seed_sakura', amount: 1 } },
      { level: 8, reward: { type: 'accessory', item: 'acc_ribbon_pink' } },
      { level: 10, reward: { type: 'coins', amount: 50 } },
      { level: 15, reward: { type: 'seed', item: 'seed_frost', amount: 2 } },
      { level: 20, reward: { type: 'accessory', item: 'acc_crown_gold' } },
      { level: 30, reward: { type: 'coins', amount: 100 } },
    ],
  },
  plant: {
    // Giai đoạn theo số phiên học đã "tưới"
    stageSessions: { seed: 0, sprout: 2, young: 6, mature: 12, bloom: 20 },
    witherAfterIdleDays: 3,
    regressAfterIdleDays: 5,
    // Khu vườn hình chữ nhật (tối đa 15 x 9 ô). Cấp độ quyết định vùng cols x rows ở giữa được mở khóa,
    // tọa độ ô tính từ tâm khu vườn. Khớp client/src/data/gardenExpansion.js
    expansion: [
      { level: 1, cols: 7, rows: 5 },
      { level: 3, cols: 9, rows: 7 },
      { level: 5, cols: 13, rows: 7 },
      { level: 8, cols: 15, rows: 9 },
    ],
    // Khu vực mở rộng ngoài khu vườn chính, mỗi khu mở khóa ở một cấp. Khớp client/src/data/gardenZones.js
    zones: [
      { id: 'lake', level: 10 },
      { id: 'forest', level: 12 },
      { id: 'meadow', level: 15 },
      { id: 'mountain', level: 20 },
    ],
  },
};

export default gamificationConfig;
