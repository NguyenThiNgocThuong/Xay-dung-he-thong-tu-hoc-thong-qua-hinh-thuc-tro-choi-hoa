// Tạo tài khoản demo kèm chỉ số, cài đặt Pomodoro, thú cưng, mục tiêu, vài cây trong vườn và kho đồ (đã mua ở cửa hàng).
// Chạy: npm run seed:demo  (sau khi đã import database/schema.sql và database/seed.sql)
// Chạy lại nhiều lần được: tài khoản demo cũ sẽ bị xóa và tạo lại.
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../src/config/db.js';
import { petLevel, petStageForLevel } from '../src/utils/rules.js';

const PASSWORD = '123456';

const demoUsers = [
  {
    email: 'demo@studygarden.vn',
    displayName: 'Bạn Demo',
    role: 'learner',
    stats: { totalXp: 640, coins: 120, currentStreak: 5, longestStreak: 9 },
    // Bộ sưu tập: thỏ đang mang theo (cấp 7) và cún đã nhận nuôi (cấp 2) ở nhà
    pets: [
      { name: 'Bé Bông', species: 'bunny', carried: true, satiety: 70, growthPoints: 360 },
      { name: 'Cún Con', species: 'dog', carried: false, satiety: 85, growthPoints: 90 },
    ],
    // Tọa độ trong vùng 9x7 đã mở ở cấp 4 (cột 3..11, hàng 1..7), tránh ô sát công trình
    plants: [
      { seed: 'seed_sunflower', x: 6, y: 4, stage: 'bloom', watered: 10 },
      { seed: 'seed_tulip', x: 7, y: 4, stage: 'mature', watered: 7 },
      { seed: 'seed_cactus', x: 8, y: 5, stage: 'young', watered: 3 },
    ],
    // Kho đồ, ghi kèm giao dịch mua tương ứng để có lịch sử
    purchases: [
      { item: 'food_apple', quantity: 3 },
      { item: 'food_cookie', quantity: 1 },
      { item: 'seed_sunflower', quantity: 2 },
      { item: 'seed_tulip', quantity: 2 },
      { item: 'seed_rose', quantity: 1 },
      { item: 'acc_bow', quantity: 1 },
    ],
    goal: {
      title: 'Ôn tập Cấu trúc dữ liệu',
      targetMinutes: 600,
      tasks: ['Danh sách liên kết', 'Ngăn xếp và hàng đợi', 'Cây nhị phân tìm kiếm'],
    },
  },
  {
    email: 'sinhvien@studygarden.vn',
    displayName: 'Sinh Viên Mới',
    role: 'learner',
    stats: { totalXp: 0, coins: 50, currentStreak: 0, longestStreak: 0 },
    pets: [{ name: 'Trứng Nhỏ', species: 'bunny', carried: true, satiety: 80, growthPoints: 0 }],
    plants: [],
    purchases: [],
    goal: null,
  },
  {
    email: 'admin@studygarden.vn',
    displayName: 'Quản Trị Viên',
    role: 'admin',
    stats: { totalXp: 0, coins: 0, currentStreak: 0, longestStreak: 0 },
    pets: [],
    plants: [],
    purchases: [],
    goal: null,
  },
];

// Ngày hôm nay theo giờ máy, dạng YYYY-MM-DD cho cột DATE
const today = () => new Date().toLocaleDateString('sv-SE');

async function seed() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const [allItems] = await pool.query('SELECT id, model_key, price FROM items');
  if (allItems.length === 0) throw new Error('Bảng items trống - hãy import database/seed.sql trước');
  const itemOf = Object.fromEntries(allItems.map((i) => [i.model_key, i]));
  const [roles] = await pool.query('SELECT id, name FROM roles');
  const roleId = Object.fromEntries(roles.map((r) => [r.name, r.id]));
  // Cấp độ lớn nhất có min_xp <= tổng XP
  const [levels] = await pool.query('SELECT id, min_xp FROM levels ORDER BY min_xp');
  const levelOf = (xp) => levels.filter((l) => l.min_xp <= xp).at(-1).id;

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM users WHERE email IN (?)', [demoUsers.map((u) => u.email)]);

    for (const u of demoUsers) {
      const s = u.stats;
      const [userResult] = await conn.query(
        `INSERT INTO users
           (role_id, level_id, email, password_hash, display_name, total_xp, coins,
            current_streak, longest_streak, last_study_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [roleId[u.role], levelOf(s.totalXp), u.email, passwordHash, u.displayName, s.totalXp, s.coins,
          s.currentStreak, s.longestStreak, s.currentStreak > 0 ? today() : null],
      );
      const userId = userResult.insertId;

      await conn.query('INSERT INTO pomodoro_settings (user_id) VALUES (?)', [userId]);

      for (const p of u.pets) {
        const stage = petStageForLevel(petLevel(p.growthPoints).level);
        await conn.query(
          `INSERT INTO pets (user_id, name, species, is_carried, stage, satiety, growth_points, last_fed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, p.name, p.species, p.carried ? 1 : 0, stage, p.satiety, p.growthPoints, new Date()],
        );
      }

      for (const p of u.plants) {
        await conn.query(
          `INSERT INTO plants (user_id, seed_item_id, zone, slot_x, slot_y, stage, watered_sessions, last_watered_at)
           VALUES (?, ?, 'main', ?, ?, ?, ?, ?)`,
          [userId, itemOf[p.seed].id, p.x, p.y, p.stage, p.watered, new Date()],
        );
      }

      for (const p of u.purchases) {
        const item = itemOf[p.item];
        await conn.query(
          'INSERT INTO purchases (user_id, item_id, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)',
          [userId, item.id, p.quantity, item.price, item.price * p.quantity],
        );
        await conn.query('INSERT INTO inventories (user_id, item_id, quantity) VALUES (?, ?, ?)', [userId, item.id, p.quantity]);
      }

      if (u.goal) {
        const [goalResult] = await conn.query(
          'INSERT INTO goals (user_id, title, target_minutes) VALUES (?, ?, ?)',
          [userId, u.goal.title, u.goal.targetMinutes],
        );
        for (const title of u.goal.tasks) {
          await conn.query('INSERT INTO tasks (goal_id, title, estimated_pomodoros) VALUES (?, ?, 2)', [
            goalResult.insertId,
            title,
          ]);
        }
      }
    }
  });

  console.log('Đã tạo tài khoản demo (mật khẩu: 123456):');
  demoUsers.forEach((u) => console.log(`  - ${u.email}`));
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
