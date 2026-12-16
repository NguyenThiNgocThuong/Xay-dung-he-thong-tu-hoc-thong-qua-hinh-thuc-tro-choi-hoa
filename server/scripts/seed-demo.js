// Tạo tài khoản demo kèm chỉ số, cài đặt Pomodoro, thú cưng, mục tiêu và vài cây trong vườn.
// Chạy: npm run seed:demo  (sau khi đã import database/schema.sql và database/seed.sql)
// Chạy lại nhiều lần được: tài khoản demo cũ sẽ bị xóa và tạo lại.
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../src/config/db.js';

const PASSWORD = '123456';

const demoUsers = [
  {
    email: 'demo@studygarden.vn',
    displayName: 'Bạn Demo',
    role: 'learner',
    stats: { totalXp: 640, coins: 120, currentStreak: 5, longestStreak: 9 },
    pet: { name: 'Bé Mầm', stage: 'baby', satiety: 70, mood: 'happy', growthPoints: 360 },
    plants: [
      { seed: 'seed_sunflower', x: 0, y: 0, stage: 'mature', watered: 14 },
      { seed: 'seed_tulip', x: 1, y: 0, stage: 'young', watered: 7 },
      { seed: 'seed_cactus', x: 2, y: 1, stage: 'sprout', watered: 3 },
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
    pet: { name: 'Trứng Nhỏ', stage: 'egg', satiety: 80, mood: 'normal', growthPoints: 0 },
    plants: [],
    goal: null,
  },
  {
    email: 'admin@studygarden.vn',
    displayName: 'Quản Trị Viên',
    role: 'admin',
    stats: { totalXp: 0, coins: 0, currentStreak: 0, longestStreak: 0 },
    pet: null,
    plants: [],
    goal: null,
  },
];

// Ngày hôm nay theo giờ máy, dạng YYYY-MM-DD cho cột DATE
const today = () => new Date().toLocaleDateString('sv-SE');

async function seed() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const [seedItems] = await pool.query(
    `SELECT i.id, i.model_key FROM items i
       JOIN item_categories c ON c.id = i.category_id WHERE c.code = 'seed'`,
  );
  if (seedItems.length === 0) throw new Error('Bảng items trống - hãy import database/seed.sql trước');
  const [roles] = await pool.query('SELECT id, name FROM roles');
  const roleId = Object.fromEntries(roles.map((r) => [r.name, r.id]));
  // Cấp độ lớn nhất có min_xp <= tổng XP
  const [levels] = await pool.query('SELECT id, min_xp FROM levels ORDER BY min_xp');
  const levelOf = (xp) => levels.filter((l) => l.min_xp <= xp).at(-1).id;
  const seedId = Object.fromEntries(seedItems.map((i) => [i.model_key, i.id]));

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

      if (u.pet) {
        await conn.query(
          'INSERT INTO pets (user_id, name, stage, satiety, mood, growth_points) VALUES (?, ?, ?, ?, ?, ?)',
          [userId, u.pet.name, u.pet.stage, u.pet.satiety, u.pet.mood, u.pet.growthPoints],
        );
      }

      for (const p of u.plants) {
        await conn.query(
          `INSERT INTO plants (user_id, seed_item_id, slot_x, slot_y, stage, watered_sessions)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [userId, seedId[p.seed], p.x, p.y, p.stage, p.watered],
        );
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
