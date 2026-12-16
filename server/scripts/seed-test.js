// Tạo tài khoản kiểm thử có đủ mọi trạng thái của cây trồng và thú cưng để soi giao diện/3D.
// Chạy: npm run seed:test [-- happy|normal|hungry|sad]   (mặc định happy; chạy lại nhiều lần được, tài khoản cũ bị xóa và tạo lại)
//   test@studygarden.vn / 123456
//   - Cấp 20: mở toàn bộ khu vườn (15 x 9 ô) và 4 khu mở rộng, mở khóa cả 4 bé thú cưng; 5000 xu, bình nước đầy 30 giọt.
//   - Thú cưng: mỗi loài một bé ở một giai đoạn: Thỏ trưởng thành cấp 42 (đang mang theo, đeo nhiều phụ kiện; quà mốc đủ trạng thái:
//     đã nhận, nhận được, còn khóa),
//     Cún thiếu niên, Hamster bé con, Mèo còn là trứng. Tâm trạng theo tham số (tính theo ngày học gần nhất và độ no).
//   - Khu vườn chính: mỗi hàng một loại hạt (9 loại), mỗi cột một trạng thái:
//       x0 hạt vừa gieo · x1 nảy mầm (vừa tưới, đất ẩm) · x2 cây non · x3 trưởng thành · x4 ra hoa (đất ẩm, thu hoạch được)
//       x5 ra hoa đã thu hoạch 2 lần · x6 khát nước (2 ngày chưa tưới) · x7 héo (4 ngày) · x8 héo lâu bị thụt giai đoạn (7 ngày)
//     cột x9..x14 để trống để thử gieo/kéo thả; mỗi khu mở rộng có vài cây ra hoa.
//   - Kho đồ: mọi thức ăn, hạt giống, phụ kiện (kể cả quà mốc nơ hồng, vương miện); mục tiêu/nhiệm vụ ở nhiều trạng thái.
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../src/config/db.js';
import config from '../src/config/gamification.config.js';
import { petLevel, petStageForLevel, plantStageFor } from '../src/utils/rules.js';

// Hai tài khoản cùng dữ liệu: tài khoản kiểm thử thường và tài khoản demo thời gian ảo (config.demo: x60, có nút Tua 1 ngày)
const ACCOUNTS = [
  ['test@studygarden.vn', 'Tài Khoản Test'],
  ['demo-nhanh@studygarden.vn', 'Demo Thời Gian Ảo'],
];
const PASSWORD = '123456';
const MOODS = ['happy', 'normal', 'hungry', 'sad'];
const mood = process.argv[2] ?? 'happy';
if (!MOODS.includes(mood)) {
  console.error(`Tâm trạng phải là một trong: ${MOODS.join(', ')}`);
  process.exit(1);
}

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);
const dateOnly = (d) => d.toLocaleDateString('sv-SE');

// Tâm trạng: buồn khi >= 2 ngày không học (ưu tiên), đói khi độ no < 30, vui khi vừa học hôm nay/hôm qua
const MOOD_SETUP = {
  happy: { lastStudy: ago(0), satiety: 85 },
  normal: { lastStudy: null, satiety: 70, createdDaysAgo: 1 }, // chưa học, bé mới nhận hôm qua
  hungry: { lastStudy: ago(0), satiety: 15 },
  sad: { lastStudy: ago(24 * 3), satiety: 60 },
}[mood];

const PETS = [
  // cấp 42: thấy gần hết mốc quà (3 mốc đầu đã nhận, cấp 50 còn khóa)
  { species: 'bunny', name: 'Bông Test', growth: 41 * 60 + 30, carried: true, wear: ['acc_beanie', 'acc_glasses', 'acc_scarf', 'acc_backpack'], claimed: [3, 5, 8] },
  { species: 'dog', name: 'Cún Test', growth: 500, wear: ['acc_bow', 'acc_bell'] },
  { species: 'hamster', name: 'Hami Test', growth: 120, wear: ['acc_crown_gold'] },
  { species: 'cat', name: 'Tuyết Test', growth: 20, wear: [] },
];

const KINDS = ['seed_sunflower', 'seed_tulip', 'seed_cactus', 'seed_rose', 'seed_maple', 'seed_lotus', 'seed_sakura', 'seed_frost', 'seed_lilac'];
const W = config.plant.stageWaterings;
// [cột, số lần tưới, giờ từ lần tưới cuối (null = chưa tưới), số lần thu hoạch]
const COLUMNS = [
  [0, 0, null, 0], // hạt vừa gieo
  [1, W.sprout, 1, 0], // nảy mầm, đất ẩm
  [2, W.young, 30, 0], // cây non
  [3, W.mature, 30, 0], // trưởng thành
  [4, W.bloom, 2, 0], // ra hoa, đất ẩm, thu hoạch được
  [5, W.bloom + 4, 30, 2], // ra hoa, đã thu hoạch 2 lần
  [6, W.mature, 24 * 2 + 6, 0], // khát nước
  [7, W.bloom, 24 * 4, 0], // héo
  [8, W.bloom, 24 * 7, 0], // héo lâu: thụt một giai đoạn
];
// Cây ra hoa ở các khu mở rộng (khu, x, y, loại)
const ZONE_PLANTS = [
  ['lake', 1, 1, 'seed_lotus'],
  ['lake', 3, 3, 'seed_lotus'],
  ['forest', 1, 2, 'seed_maple'],
  ['forest', 3, 4, 'seed_frost'],
  ['meadow', 2, 1, 'seed_sakura'],
  ['meadow', 5, 2, 'seed_lilac'],
  ['meadow', 8, 3, 'seed_rose'],
  ['mountain', 2, 2, 'seed_cactus'],
  ['mountain', 6, 2, 'seed_sunflower'],
];

async function seed() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const [items] = await pool.query('SELECT i.id, i.model_key, c.code FROM items i JOIN item_categories c ON c.id = i.category_id');
  if (!items.length) throw new Error('Bảng items trống - hãy import database/seed.sql trước');
  const itemOf = Object.fromEntries(items.map((i) => [i.model_key, i]));
  const missing = [...KINDS, ...PETS.flatMap((p) => p.wear)].filter((k) => !itemOf[k]);
  if (missing.length) throw new Error(`CSDL thiếu vật phẩm ${missing.join(', ')} - hãy chạy các migration trong database/migrations`);
  const [[role]] = await pool.query("SELECT id FROM roles WHERE name = 'learner'");
  const totalXp = 50 * 20 * 19 + 500; // đủ cấp 20 (tổng XP cấp n = 50 n (n-1))
  const [[level]] = await pool.query('SELECT id FROM levels WHERE min_xp <= ? ORDER BY min_xp DESC LIMIT 1', [totalXp]);

  for (const [EMAIL, NAME] of ACCOUNTS) await withTransaction(async (conn) => {
    await conn.query('DELETE FROM users WHERE email = ?', [EMAIL]);
    const created = MOOD_SETUP.createdDaysAgo ? ago(24 * MOOD_SETUP.createdDaysAgo) : ago(24 * 30);
    const [u] = await conn.query(
      `INSERT INTO users (role_id, level_id, email, password_hash, display_name, total_xp, coins, water,
         current_streak, longest_streak, last_study_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 5000, ?, ?, 12, ?, 'active', ?)`,
      [role.id, level.id, EMAIL, passwordHash, NAME, totalXp, config.plant.water.capacity, MOOD_SETUP.lastStudy ? 6 : 0,
        MOOD_SETUP.lastStudy ? dateOnly(MOOD_SETUP.lastStudy) : null, created],
    );
    const userId = u.insertId;
    await conn.query('INSERT INTO pomodoro_settings (user_id) VALUES (?)', [userId]);

    // Kho đồ: mọi vật phẩm (kể cả quà mốc không bán)
    for (const it of items) {
      if (it.code === 'pet_theme' || it.code === 'pet_landmark') continue; // phong cảnh, công trình sân phải tự mua bằng xu mới đổi được
      const qty = ['accessory', 'garden_theme', 'pet_theme'].includes(it.code) ? 1 : it.code === 'seed' ? 5 : it.code === 'decor' || it.code === 'garden_decor' ? 2 : 10;
      await conn.query('INSERT INTO inventories (user_id, item_id, quantity) VALUES (?, ?, ?)', [userId, it.id, qty]);
    }
    // Sân thú cưng: đặt sẵn vài chậu hoa trang trí (các chỗ còn lại để trống để thử đặt), chậu đã đặt không nằm trong kho
    const decorAt = { 0: 'decor_seed_rose', 1: 'decor_garden_lamp', 3: 'decor_seed_lavender', 4: 'decor_garden_mushroom_house', 5: 'decor_garden_bench' };
    for (const [spot, key] of Object.entries(decorAt)) {
      const it = items.find((i) => i.model_key === key);
      if (!it) continue; // CSDL chưa chạy migration dot3_pet_decor.sql
      await conn.query('INSERT INTO pet_decors (user_id, spot, item_id) VALUES (?, ?, ?)', [userId, Number(spot), it.id]);
    }

    for (const p of PETS) {
      const stage = petStageForLevel(petLevel(p.growth).level);
      const [r] = await conn.query(
        `INSERT INTO pets (user_id, name, species, is_carried, stage, satiety, growth_points, last_fed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, p.name, p.species, p.carried ? 1 : 0, stage, p.carried ? MOOD_SETUP.satiety : 80, p.growth, new Date(), created],
      );
      for (const lv of p.claimed ?? []) {
        await conn.query("INSERT INTO rewards (user_id, source_type, source_id, xp, coins, content) VALUES (?, 'pet_milestone', ?, 0, 0, ?)", [
          userId, r.insertId * 1000 + lv, `Quà cấp ${lv} của ${p.name}`,
        ]);
      }
      for (const key of p.wear) {
        await conn.query('INSERT INTO pet_items (pet_id, item_id, in_use) VALUES (?, ?, 1)', [r.insertId, itemOf[key].id]);
      }
    }

    const plant = (zone, x, y, kind, watered, hoursAgo, harvests) => {
      const idleDays = hoursAgo == null ? 0 : Math.floor(hoursAgo / 24);
      const withered = idleDays >= config.plant.witherAfterDays;
      return conn.query(
        `INSERT INTO plants (user_id, seed_item_id, zone, slot_x, slot_y, stage, watered_sessions, harvests, status, last_watered_at, planted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, itemOf[kind].id, zone, x, y, plantStageFor(watered), watered, harvests, withered ? 'withered' : 'growing',
          hoursAgo == null ? null : ago(hoursAgo), hoursAgo == null ? new Date() : ago(hoursAgo + 24 * 12)],
      );
    };
    for (const [y, kind] of KINDS.entries()) {
      for (const [x, watered, hoursAgo, harvests] of COLUMNS) await plant(config.plant.mainZone, x, y, kind, watered, hoursAgo, harvests);
    }
    for (const [zone, x, y, kind] of ZONE_PLANTS) await plant(zone, x, y, kind, W.bloom, 5, 0);

    // Công trình vườn đặt sẵn ở cột trống x9..x14 (vẫn chừa chỗ thử gieo/đặt); chiếm ô theo gardenDecor.footprint
    for (const [key, x, y] of [['garden_cottage', 9, 0], ['garden_windmill', 12, 0], ['garden_mushroom_house', 9, 7], ['garden_lamp', 11, 3], ['garden_bench', 13, 4], ['garden_scarecrow', 14, 8]]) {
      const it = items.find((i) => i.model_key === key);
      if (it) await conn.query('INSERT INTO garden_decors (user_id, item_id, zone, slot_x, slot_y) VALUES (?, ?, ?, ?, ?)', [userId, it.id, config.plant.mainZone, x, y]);
    }

    // Mục tiêu: một mục đang làm (nhiệm vụ đã xong có học, đang học dở, chưa học), một mục đã hoàn thành, một mục chưa có nhiệm vụ
    // doneDaysAgo: mục đã hoàn thành cách đây bao nhiêu ngày (để thử Kho lưu trữ: chỉ 2 mục xong gần nhất còn ngoài danh sách)
    const goal = async (title, status, tasks, doneDaysAgo = 0) => {
      const doneAt = status === 'completed' ? ago(doneDaysAgo * 24) : null;
      const deadline = new Date(Date.now() + (status === 'completed' ? -doneDaysAgo + 3 : 7) * 24 * HOUR);
      const [g] = await conn.query('INSERT INTO goals (user_id, title, status, deadline, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
        userId, title, status, dateOnly(deadline), doneAt, doneAt ? ago(doneDaysAgo * 24 + 24 * 10) : new Date(),
      ]);
      for (const [t, est, done, st] of tasks) {
        await conn.query('INSERT INTO tasks (goal_id, title, estimated_pomodoros, done_pomodoros, status, completed_at) VALUES (?, ?, ?, ?, ?, ?)', [
          g.insertId, t, est, done, st, st === 'done' ? (doneAt ?? new Date()) : null,
        ]);
      }
    };
    // Mục tiêu mẫu đã hoàn thành từ lâu, thêm trước để có id nhỏ hơn (cũ hơn)
    const OLD_DONE = [
      ['Học xong Python cơ bản', 60, [['Biến và kiểu dữ liệu', 2, 2], ['Vòng lặp và hàm', 3, 3], ['Làm bài tập tổng hợp', 2, 2]]],
      ['Ôn thi giữa kỳ Toán rời rạc', 45, [['Logic mệnh đề', 2, 2], ['Quan hệ và hàm', 2, 2]]],
      ['Đọc xong "Đắc nhân tâm"', 38, [['Phần 1–2', 3, 3], ['Phần 3–4', 3, 4]]],
      ['Luyện gõ phím 10 ngón', 30, [['Hàng phím cơ sở', 2, 2], ['Đạt 40 từ/phút', 3, 3]]],
      ['Làm đồ án Web tĩnh', 21, [['Thiết kế giao diện', 2, 2], ['Viết HTML/CSS', 3, 3], ['Đưa lên GitHub Pages', 1, 1]]],
      ['Học 300 từ vựng TOEIC', 14, [['Chủ đề văn phòng', 2, 2], ['Chủ đề du lịch', 2, 2], ['Ôn tập tổng hợp', 2, 3]]],
      ['Ôn SQL căn bản', 7, [['SELECT và JOIN', 2, 2], ['GROUP BY, HAVING', 2, 2]]],
    ];
    for (const [title, days, tasks] of OLD_DONE) {
      await goal(title, 'completed', tasks.map(([t, est, done]) => [t, est, done, 'done']), days);
    }
    await goal('Luyện nghe tiếng Anh B1', 'active', [
      ['Nghe podcast 30 phút', 2, 2, 'done'],
      ['Chép chính tả 1 bài', 3, 1, 'todo'],
      ['Học 20 từ vựng mới', 2, 0, 'todo'],
    ]);
    await goal('Ôn thi Cấu trúc dữ liệu', 'completed', [
      ['Danh sách liên kết', 2, 2, 'done'],
      ['Cây nhị phân', 2, 3, 'done'],
    ], 1);
    await goal('Đọc sách kỹ năng mềm', 'active', []);

    // Lịch sử vài phiên học đã xong (cho thống kê) nếu tài khoản có học
    if (MOOD_SETUP.lastStudy) {
      for (const [h, min] of [[2, 25], [26, 50], [50, 95]]) {
        await conn.query(
          "INSERT INTO study_sessions (user_id, planned_minutes, actual_minutes, started_at, last_active_at, ended_at, status) VALUES (?, ?, ?, ?, ?, ?, 'completed')",
          [userId, min > 25 ? config.session.maxMinutes : 25, min, ago(h + min / 60), ago(h + min / 60), ago(h)],
        );
      }
    }
  });

  console.log(`Đã tạo tài khoản ${ACCOUNTS.map(([e]) => e).join(', ')} / ${PASSWORD} (tâm trạng thú cưng: ${mood})`);
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
