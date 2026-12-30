// Tạo giao dịch nạp xu mẫu cho tab Doanh thu và ô Doanh thu ở Tổng quan của trang quản trị.
// Chạy: npm run seed:revenue   (chạy lại được: giao dịch mẫu có mã SGM… bị xóa và tạo lại; không đụng giao dịch thật)
// Nên chạy sau seed:test và seed:leaderboard để có nhiều người nạp. Dữ liệu trải 24 tháng (đủ cho kỳ 12 tháng và kỳ trước cùng độ dài
// để so sánh), số đơn tăng dần theo thời gian, đủ trạng thái: đã trả, hoàn tiền, đã hủy, bỏ dở (chờ quá hạn),
// đủ ba cách thanh toán (giả lập, MoMo, ZaloPay) và vài người nạp nhiều để thấy bảng người nạp nhiều nhất.
// Chỉ ghi bảng topups, không cộng xu vào tài khoản (xu mẫu không ảnh hưởng luật chơi). Thanh toán giả lập, không có tiền thật.
import pool, { withTransaction } from '../src/config/db.js';
import config from '../src/config/gamification.config.js';

const CODE_PREFIX = 'SGM';
// Chỉ gán giao dịch mẫu cho tài khoản mẫu, không để email người dùng thật hiện trong bảng người nạp nhiều nhất
const SAMPLE_DOMAIN = '@studygarden.vn';
const MONTHS = 24;
const DAY = 24 * 60 * 60 * 1000;

// Số ngẫu nhiên có hạt giống để chạy lại ra cùng một bộ số liệu
function seededRandom(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}
const rand = seededRandom(20261227);
const pick = (weights) => {
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of weights) if ((r -= w) < 0) return v;
  return weights.at(-1)[0];
};
const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');

async function seed() {
  const [packages] = await pool.query('SELECT id, price_vnd, coins, bonus_coins FROM coin_packages ORDER BY price_vnd');
  if (!packages.length) throw new Error('Chưa có gói xu - hãy chạy migration dot4_admin_coins.sql');
  const [learners] = await pool.query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.name = 'learner' AND u.status = 'active' AND LOWER(u.email) NOT IN (?) AND u.email LIKE ? ORDER BY u.id`,
    [config.demo.emails, `%${SAMPLE_DOMAIN}`],
  );
  if (!learners.length) throw new Error('Chưa có người học - hãy chạy seed:test và seed:leaderboard trước');

  // Gói rẻ bán chạy nhất, gói lớn ít người mua; vài người đầu danh sách nạp nhiều hơn hẳn (người nạp nhiều nhất)
  const packageWeights = packages.map((p, i) => [p, [5, 3.5, 1.5][i] ?? 1]);
  const payerWeights = learners.map((u, i) => [u.id, i < 3 ? 6 - i : 1]);
  const now = Date.now();
  const rows = [];
  for (let m = MONTHS - 1; m >= 0; m--) {
    // Tháng gần đây nhiều đơn hơn (người dùng tăng dần), có dao động
    const orders = Math.round((20 + (MONTHS - 1 - m) * 1.5) * (0.8 + rand() * 0.4));
    for (let k = 0; k < orders; k++) {
      const created = new Date(now - (m * 30 + rand() * 30) * DAY);
      if (created.getTime() > now - 60 * 60 * 1000) continue; // không tạo giao dịch trong một giờ vừa qua
      created.setHours(8 + Math.floor(rand() * 15), Math.floor(rand() * 60), Math.floor(rand() * 60));
      if (created.getTime() > now) created.setTime(now - 2 * 60 * 60 * 1000);
      const pkg = pick(packageWeights);
      const method = pick([['demo', 4], ['zalopay', 3.5], ['momo', 2.5]]);
      const status = pick([['paid', 85], ['refunded', 4], ['cancelled', 6], ['pending', 5]]); // pending = bỏ dở, đã quá hạn
      const paid = status === 'paid' || status === 'refunded';
      rows.push([
        pick(payerWeights), pkg.id, `${CODE_PREFIX}${String(rows.length + 1).padStart(6, '0')}${digits(3)}`, pkg.price_vnd, pkg.coins + pkg.bonus_coins, status, method,
        paid && method !== 'demo' ? digits(12) : null,
        status === 'refunded' ? 'Hoàn tiền mẫu: người dùng nạp nhầm gói' : null,
        created, paid ? new Date(created.getTime() + (1 + rand() * 9) * 60 * 1000) : null,
      ]);
    }
  }

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM topups WHERE code LIKE ?', [`${CODE_PREFIX}%`]);
    await conn.query(
      `INSERT INTO topups (user_id, package_id, code, amount_vnd, coins, status, method, gateway_trans_id, note, created_at, paid_at)
       VALUES ?`,
      [rows],
    );
  });
  const paidCount = rows.filter((r) => r[5] === 'paid').length;
  const net = rows.filter((r) => r[5] === 'paid').reduce((s, r) => s + r[3], 0);
  console.log(`Đã tạo ${rows.length} giao dịch nạp mẫu trong ${MONTHS} tháng (${paidCount} đã trả, thực thu ${net.toLocaleString('vi-VN')}đ) cho ${learners.length} người học`);
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
