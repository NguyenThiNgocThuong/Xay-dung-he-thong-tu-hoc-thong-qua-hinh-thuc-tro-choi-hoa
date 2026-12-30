// Tạo dữ liệu mẫu cho tab Quà sự kiện của trang quản trị.
// Chạy: npm run seed:gifts   (chạy lại được: các đợt quà mẫu, theo tên, bị xóa và tạo lại)
// Nên chạy sau seed:test và seed:leaderboard (người nhận là các tài khoản @studygarden.vn đang hoạt động).
//   - 9 đợt quà theo dịp trong năm: chỉ xu, chỉ vật phẩm, hoặc cả hai (có phụ kiện mỗi người chỉ 1, đồ ăn, hạt giống);
//   - người nhận của mỗi đợt là tài khoản mẫu đã tạo trước ngày phát, nên số người nhận tăng dần theo thời gian;
//   - mỗi người nhận có phần thưởng loại event trong rewards (hiện ở lịch sử phần thưởng và thống kê ngày đó);
//     giống seed:ads, không cộng xu và không thêm vật phẩm vào kho để không đổi số dư của tài khoản kiểm thử.
import pool, { withTransaction } from '../src/config/db.js';
import config from '../src/config/gamification.config.js';

const SAMPLE_DOMAIN = '@studygarden.vn';

// [tên sự kiện, ngày phát, giờ, xu, model_key vật phẩm hoặc null, số lượng]
const GIFTS = [
  ['Quà chào mừng những người học đầu tiên', '2026-06-15', '09:00', 100, null, 0],
  ['Hè chăm học', '2026-07-01', '08:30', 0, 'seed_sunflower', 3],
  ['Chào năm học mới 2026-2027', '2026-09-05', '07:00', 50, null, 0],
  ['Tết Trung thu', '2026-09-25', '19:00', 20, 'food_cookie', 3],
  ['Ngày Phụ nữ Việt Nam 20/10', '2026-10-20', '08:00', 0, 'seed_rose', 2],
  ['Bù lỗi máy chủ ngày 03/11', '2026-11-04', '10:15', 30, null, 0],
  ['Mừng Ngày Nhà giáo Việt Nam 20/11', '2026-11-20', '07:30', 30, 'seed_tulip', 2],
  ['Tuần lễ ôn thi cuối kỳ', '2026-12-14', '08:00', 0, 'food_feast', 1],
  ['Giáng sinh 2026', '2026-12-24', '18:00', 50, 'acc_scarf', 1],
];

async function seed() {
  const [[admin]] = await pool.query(
    "SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'admin' ORDER BY u.id LIMIT 1",
  );
  const [learners] = await pool.query(
    `SELECT u.id, u.created_at FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.name = 'learner' AND u.status = 'active' AND u.email LIKE ? ORDER BY u.id`,
    [`%${SAMPLE_DOMAIN}`],
  );
  if (!learners.length) throw new Error('Chưa có tài khoản mẫu - hãy chạy seed:test và seed:leaderboard trước');
  const keys = GIFTS.map((g) => g[4]).filter(Boolean);
  const [items] = await pool.query(
    'SELECT i.id, i.model_key, c.code FROM items i JOIN item_categories c ON c.id = i.category_id WHERE i.model_key IN (?)',
    [keys],
  );
  const itemOf = Object.fromEntries(items.map((i) => [i.model_key, i]));
  for (const k of keys) if (!itemOf[k]) throw new Error(`Không có vật phẩm ${k} - kiểm tra lại migration`);
  const now = new Date();

  await withTransaction(async (conn) => {
    // Dọn các đợt quà mẫu cũ (theo tên) kèm phần thưởng của chúng
    const [old] = await conn.query('SELECT id FROM gift_events WHERE title IN (?)', [GIFTS.map((g) => g[0])]);
    if (old.length) {
      const ids = old.map((g) => g.id);
      await conn.query("DELETE FROM rewards WHERE source_type = 'event' AND source_id IN (?)", [ids]);
      await conn.query('DELETE FROM gift_events WHERE id IN (?)', [ids]);
    }

    let made = 0;
    let given = 0;
    for (const [title, day, time, coins, key, qty] of GIFTS) {
      const at = new Date(`${day}T${time}:00`);
      if (at > now) continue; // dịp chưa tới thì chưa phát
      const item = key ? itemOf[key] : null;
      const quantity = item ? (config.shop.uniqueCategories.includes(item.code) ? 1 : qty) : 0;
      const recipients = learners.filter((u) => new Date(u.created_at) <= at);
      const [r] = await conn.query(
        'INSERT INTO gift_events (title, coins, item_id, quantity, recipients, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [title, coins, item?.id ?? null, quantity, recipients.length, admin?.id ?? null, at],
      );
      if (recipients.length) {
        await conn.query('INSERT INTO rewards (user_id, source_type, source_id, xp, coins, content, created_at) VALUES ?', [
          recipients.map((u) => [u.id, 'event', r.insertId, 0, coins, `Quà sự kiện: ${title}`, at]),
        ]);
      }
      made++;
      given += recipients.length;
    }
    console.log(`Đã tạo ${made} đợt quà sự kiện mẫu, ${given} lượt nhận của ${learners.length} tài khoản mẫu`);
  });
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
