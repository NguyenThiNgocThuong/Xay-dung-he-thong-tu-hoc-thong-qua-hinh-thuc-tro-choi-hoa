/**
 * TẬP TIN: controllers/adminSystem.controller.js – API quản trị hệ thống (/api/admin, chỉ role admin, Đợt 4).
 * VAI TRÒ:
 *   - Tài khoản: tìm/lọc, xem chi tiết, khóa/mở khóa, kích hoạt, đổi vai trò (không tự khóa/hạ quyền chính mình).
 *   - Quảng cáo: CRUD chiến dịch của đối tác, thống kê lượt xem và xu đã phát.
 *   - Nạp xu: CRUD gói nạp; xem giao dịch, xác nhận tay giao dịch đang chờ, hoàn tiền giao dịch đã thanh toán.
 *   - Quà sự kiện: tặng xu và/hoặc vật phẩm cho mọi người học đang hoạt động.
 *   - Thống kê hệ thống: tổng quan và số liệu theo ngày.
 * Vật phẩm và loại vật phẩm ở admin.controller.js.
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { addDays, campaignState, dateString, streakNow } from '../utils/rules.js';
import { confirmTopup as confirmTopupTx, refundTopup as refundTopupTx, toPackage, toTopup } from '../services/coins.service.js';

const pageOf = (q) => Math.max(1, Number.parseInt(q.page, 10) || 1);
const num = (v) => Number(v) || 0;

/* ---------------- Tài khoản ---------------- */

const USER_STATS = `
  (SELECT COALESCE(SUM(s.actual_minutes), 0) FROM study_sessions s WHERE s.user_id = u.id AND s.status = 'completed') AS minutes,
  (SELECT COALESCE(SUM(t.amount_vnd), 0) FROM topups t WHERE t.user_id = u.id AND t.status = 'paid') AS topup_vnd`;

const toUser = (u) => ({
  id: u.id,
  email: u.email,
  displayName: u.display_name,
  role: u.role,
  status: u.status,
  level: u.level_id,
  totalXp: u.total_xp,
  coins: u.coins,
  streak: streakNow(u.current_streak, u.last_study_date),
  lastStudyDate: u.last_study_date,
  createdAt: u.created_at,
  minutes: num(u.minutes),
  topupVnd: num(u.topup_vnd),
});

// GET /api/admin/users?q=&status=&role=&page= - danh sách tài khoản (tìm theo email/tên)
export async function listUsers(req, res) {
  const q = validate(req.query, {
    q: { type: 'string', label: 'Từ khóa', max: 100 },
    status: { type: 'enum', label: 'Trạng thái', values: ['pending', 'active', 'locked'] },
    role: { type: 'enum', label: 'Vai trò', values: ['learner', 'admin'] },
  });
  const where = [];
  const args = [];
  if (q.q) {
    where.push('(u.email LIKE ? OR u.display_name LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`);
  }
  if (q.status) {
    where.push('u.status = ?');
    args.push(q.status);
  }
  if (q.role) {
    where.push('r.name = ?');
    args.push(q.role);
  }
  const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = pageOf(req.query);
  const size = config.admin.pageSize;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users u JOIN roles r ON r.id = u.role_id ${cond}`, args);
  const [rows] = await pool.query(
    `SELECT u.*, r.name AS role, ${USER_STATS} FROM users u JOIN roles r ON r.id = u.role_id ${cond}
      ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [...args, size, (page - 1) * size],
  );
  res.json({ users: rows.map(toUser), total: num(total), page, pageSize: size });
}

async function loadUser(id) {
  const [[u]] = await pool.query(`SELECT u.*, r.name AS role, ${USER_STATS} FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`, [id]);
  if (!u) throw new ApiError(404, 'Không tìm thấy tài khoản');
  return u;
}

// GET /api/admin/users/:id - chi tiết: chỉ số, thú cưng, phiên học gần đây, giao dịch nạp, lượt xem quảng cáo
export async function getUser(req, res) {
  const id = parseId(req.params.id);
  const u = await loadUser(id);
  const [sessions] = await pool.query(
    `SELECT s.id, s.started_at, s.actual_minutes, s.status, t.title AS task_title FROM study_sessions s
       LEFT JOIN tasks t ON t.id = s.task_id WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 10`,
    [id],
  );
  const [pets] = await pool.query('SELECT name, species, is_carried, growth_points FROM pets WHERE user_id = ? ORDER BY id', [id]);
  const [topups] = await pool.query(
    'SELECT t.*, p.name AS package_name FROM topups t JOIN coin_packages p ON p.id = t.package_id WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 10',
    [id],
  );
  const [[counts]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM goals WHERE user_id = ?) AS goals,
            (SELECT COUNT(*) FROM study_sessions WHERE user_id = ? AND status = 'completed') AS sessions,
            (SELECT COUNT(*) FROM plants WHERE user_id = ?) AS plants,
            (SELECT COUNT(*) FROM ad_views WHERE user_id = ? AND completed_at IS NOT NULL) AS ad_views`,
    [id, id, id, id],
  );
  res.json({
    user: toUser(u),
    counts: { goals: num(counts.goals), sessions: num(counts.sessions), plants: num(counts.plants), adViews: num(counts.ad_views) },
    pets: pets.map((p) => ({ name: p.name, species: p.species, carried: Boolean(p.is_carried), minutes: p.growth_points })),
    sessions: sessions.map((s) => ({ id: s.id, startedAt: s.started_at, minutes: s.actual_minutes, status: s.status, task: s.task_title })),
    topups: topups.map(toTopup),
  });
}

// PATCH /api/admin/users/:id { status?, role? } - khóa/mở khóa/kích hoạt, đổi vai trò
export async function updateUser(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body, {
    status: { type: 'enum', label: 'Trạng thái', values: ['active', 'locked'] },
    role: { type: 'enum', label: 'Vai trò', values: ['learner', 'admin'] },
  });
  if (id === req.user.id && (data.status === 'locked' || data.role === 'learner')) {
    throw new ApiError(400, 'Không thể tự khóa hoặc tự bỏ quyền quản trị của chính mình');
  }
  await loadUser(id);
  if (data.status) await pool.query('UPDATE users SET status = ? WHERE id = ?', [data.status, id]);
  if (data.role) await pool.query('UPDATE users SET role_id = (SELECT id FROM roles WHERE name = ?) WHERE id = ?', [data.role, id]);
  res.json({ user: toUser(await loadUser(id)) });
}

/* ---------------- Quảng cáo ---------------- */

const adRules = {
  partner: { type: 'string', label: 'Đối tác', min: 1, max: 100 },
  title: { type: 'string', label: 'Tiêu đề', min: 1, max: 150 },
  videoUrl: { type: 'string', label: 'Đường dẫn video', min: 1, max: 500, pattern: /^(https?:\/\/|\/)\S+$/ },
  durationSeconds: { type: 'int', label: 'Thời lượng (giây)', min: 5, max: 600 },
  coinsPerView: { type: 'int', label: 'Xu mỗi lượt', min: 1, max: 1000 },
  maxViews: { type: 'int', label: 'Lượt xem tối đa', min: 1, max: 10000000, nullable: true },
  startsOn: { type: 'date', label: 'Ngày bắt đầu', nullable: true },
  endsOn: { type: 'date', label: 'Ngày kết thúc', nullable: true },
  isActive: { type: 'bool', label: 'Đang chạy' },
};
const adColumns = {
  partner: 'partner',
  title: 'title',
  videoUrl: 'video_url',
  durationSeconds: 'duration_seconds',
  coinsPerView: 'coins_per_view',
  maxViews: 'max_views',
  startsOn: 'starts_on',
  endsOn: 'ends_on',
  isActive: 'is_active',
};
const AD_SELECT = `SELECT c.*,
    (SELECT COUNT(*) FROM ad_views v WHERE v.campaign_id = c.id AND v.completed_at IS NOT NULL) AS views,
    (SELECT COUNT(*) FROM ad_views v WHERE v.campaign_id = c.id AND v.completed_at IS NOT NULL AND DATE(v.completed_at) = CURDATE()) AS views_today,
    (SELECT COUNT(*) FROM ad_views v WHERE v.campaign_id = c.id) AS starts,
    (SELECT COALESCE(SUM(v.coins), 0) FROM ad_views v WHERE v.campaign_id = c.id) AS coins_paid
  FROM ad_campaigns c`;
const toAd = (c) => {
  const ad = {
    id: c.id,
    partner: c.partner,
    title: c.title,
    videoUrl: c.video_url,
    durationSeconds: c.duration_seconds,
    coinsPerView: c.coins_per_view,
    maxViews: c.max_views,
    startsOn: c.starts_on,
    endsOn: c.ends_on,
    isActive: Boolean(c.is_active),
    views: num(c.views),
    viewsToday: num(c.views_today),
    starts: num(c.starts), // lượt bấm xem (kể cả bỏ dở): so với views để biết tỉ lệ xem hết
    coinsPaid: num(c.coins_paid),
  };
  return { ...ad, state: campaignState(ad) }; // running | scheduled | ended | full | paused
};
async function loadAd(id) {
  const [[c]] = await pool.query(`${AD_SELECT} WHERE c.id = ?`, [id]);
  if (!c) throw new ApiError(404, 'Không tìm thấy chiến dịch');
  return toAd(c);
}
const checkDates = (startsOn, endsOn) => {
  if (startsOn && endsOn && startsOn > endsOn) throw new ApiError(400, 'Dữ liệu không hợp lệ', { endsOn: 'Ngày kết thúc phải sau ngày bắt đầu' });
};

export async function listAds(req, res) {
  const [rows] = await pool.query(`${AD_SELECT} ORDER BY c.is_active DESC, c.id DESC`);
  res.json({ ads: rows.map(toAd), adsPerDay: config.ads.maxViewsPerDay });
}

export async function createAd(req, res) {
  const required = ['partner', 'title', 'videoUrl', 'durationSeconds', 'coinsPerView'];
  const data = validate(req.body, Object.fromEntries(Object.entries(adRules).map(([k, r]) => [k, required.includes(k) ? { ...r, required: true } : r])));
  checkDates(data.startsOn, data.endsOn);
  const keys = Object.keys(adColumns).filter((k) => data[k] !== undefined);
  const [r] = await pool.query(
    `INSERT INTO ad_campaigns (${keys.map((k) => adColumns[k]).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
    keys.map((k) => data[k]),
  );
  res.status(201).json({ ad: await loadAd(r.insertId) });
}

export async function updateAd(req, res) {
  const id = parseId(req.params.id);
  const current = await loadAd(id);
  const data = validate(req.body, adRules);
  checkDates(data.startsOn === undefined ? current.startsOn : data.startsOn, data.endsOn === undefined ? current.endsOn : data.endsOn);
  const keys = Object.keys(adColumns).filter((k) => data[k] !== undefined);
  if (keys.length) await pool.query(`UPDATE ad_campaigns SET ${keys.map((k) => `${adColumns[k]} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => data[k]), id]);
  res.json({ ad: await loadAd(id) });
}

// Chiến dịch đã có lượt xem thì chỉ tắt để giữ thống kê và lịch sử thưởng
export async function deleteAd(req, res) {
  const id = parseId(req.params.id);
  const ad = await loadAd(id);
  if (ad.starts > 0) {
    await pool.query('UPDATE ad_campaigns SET is_active = 0 WHERE id = ?', [id]);
    return res.json({ deactivated: true, ad: await loadAd(id) });
  }
  await pool.query('DELETE FROM ad_campaigns WHERE id = ?', [id]);
  res.json({ deleted: true });
}

/* ---------------- Gói nạp và giao dịch ---------------- */

const packageRules = {
  name: { type: 'string', label: 'Tên gói', min: 1, max: 100 },
  priceVnd: { type: 'int', label: 'Giá (đồng)', min: 1000, max: 10000000 },
  coins: { type: 'int', label: 'Số xu', min: 1, max: 1000000 },
  bonusCoins: { type: 'int', label: 'Xu tặng thêm', min: 0, max: 1000000 },
  isActive: { type: 'bool', label: 'Đang bán' },
};
const packageColumns = { name: 'name', priceVnd: 'price_vnd', coins: 'coins', bonusCoins: 'bonus_coins', isActive: 'is_active' };
const PACKAGE_SELECT = `SELECT p.*,
    (SELECT COUNT(*) FROM topups t WHERE t.package_id = p.id AND t.status = 'paid') AS sold,
    (SELECT COUNT(*) FROM topups t WHERE t.package_id = p.id) AS orders
  FROM coin_packages p`;
const toPackageStats = (p) => ({ ...toPackage(p), sold: num(p.sold), orders: num(p.orders) });
async function loadPackage(id) {
  const [[p]] = await pool.query(`${PACKAGE_SELECT} WHERE p.id = ?`, [id]);
  if (!p) throw new ApiError(404, 'Không tìm thấy gói nạp');
  return toPackageStats(p);
}

export async function listPackages(req, res) {
  const [rows] = await pool.query(`${PACKAGE_SELECT} ORDER BY p.is_active DESC, p.price_vnd`);
  res.json({ packages: rows.map(toPackageStats) });
}

export async function createPackage(req, res) {
  const data = validate(req.body, {
    ...packageRules,
    name: { ...packageRules.name, required: true },
    priceVnd: { ...packageRules.priceVnd, required: true },
    coins: { ...packageRules.coins, required: true },
  });
  const [r] = await pool.query('INSERT INTO coin_packages (name, price_vnd, coins, bonus_coins, is_active) VALUES (?, ?, ?, ?, ?)', [
    data.name,
    data.priceVnd,
    data.coins,
    data.bonusCoins ?? 0,
    data.isActive ?? true,
  ]);
  res.status(201).json({ package: await loadPackage(r.insertId) });
}

export async function updatePackage(req, res) {
  const id = parseId(req.params.id);
  await loadPackage(id);
  const data = validate(req.body, packageRules);
  const keys = Object.keys(packageColumns).filter((k) => data[k] !== undefined);
  if (keys.length) await pool.query(`UPDATE coin_packages SET ${keys.map((k) => `${packageColumns[k]} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => data[k]), id]);
  res.json({ package: await loadPackage(id) });
}

// Gói đã có giao dịch thì chỉ ngừng bán để giữ lịch sử
export async function deletePackage(req, res) {
  const id = parseId(req.params.id);
  const p = await loadPackage(id);
  if (p.orders > 0) {
    await pool.query('UPDATE coin_packages SET is_active = 0 WHERE id = ?', [id]);
    return res.json({ deactivated: true, package: await loadPackage(id) });
  }
  await pool.query('DELETE FROM coin_packages WHERE id = ?', [id]);
  res.json({ deleted: true });
}

// GET /api/admin/topups?status=&q=&page= - giao dịch nạp (tìm theo mã hoặc email)
export async function listTopups(req, res) {
  const q = validate(req.query, {
    status: { type: 'enum', label: 'Trạng thái', values: ['pending', 'paid', 'cancelled', 'refunded'] },
    q: { type: 'string', label: 'Từ khóa', max: 100 },
  });
  const where = [];
  const args = [];
  if (q.status) {
    where.push('t.status = ?');
    args.push(q.status);
  }
  if (q.q) {
    where.push('(t.code LIKE ? OR u.email LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`);
  }
  const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = pageOf(req.query);
  const size = config.admin.pageSize;
  const from = 'FROM topups t JOIN coin_packages p ON p.id = t.package_id JOIN users u ON u.id = t.user_id';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${from} ${cond}`, args);
  const [rows] = await pool.query(
    `SELECT t.*, p.name AS package_name, u.email, u.display_name ${from} ${cond} ORDER BY t.id DESC LIMIT ? OFFSET ?`,
    [...args, size, (page - 1) * size],
  );
  res.json({
    topups: rows.map((t) => ({ ...toTopup(t), user: { id: t.user_id, email: t.email, displayName: t.display_name } })),
    total: num(total),
    page,
    pageSize: size,
  });
}

const noteRule = { note: { type: 'string', label: 'Ghi chú', max: 255 } };

// POST /api/admin/topups/:id/confirm { note? } - xác nhận tay giao dịch đang chờ (vd người dùng báo đã chuyển khoản)
export async function confirmTopup(req, res) {
  const id = parseId(req.params.id);
  const { note } = validate(req.body, noteRule);
  const topup = await withTransaction((conn) => confirmTopupTx(conn, id, { note: note || `Admin #${req.user.id} xác nhận` }));
  res.json({ topup });
}

// POST /api/admin/topups/:id/refund { note } - hoàn tiền: trừ lại xu đã cộng
export async function refundTopup(req, res) {
  const id = parseId(req.params.id);
  const { note } = validate(req.body, { note: { ...noteRule.note, required: true, min: 3 } });
  const topup = await withTransaction((conn) => refundTopupTx(conn, id, note));
  res.json({ topup });
}

/* ---------------- Quà sự kiện ---------------- */

// GET /api/admin/gifts - lịch sử quà sự kiện
export async function listGifts(req, res) {
  const [rows] = await pool.query(
    `SELECT g.*, i.name AS item_name, i.model_key, c.code AS category_code, u.display_name AS admin_name
       FROM gift_events g LEFT JOIN items i ON i.id = g.item_id LEFT JOIN item_categories c ON c.id = i.category_id
       LEFT JOIN users u ON u.id = g.created_by ORDER BY g.id DESC LIMIT 50`,
  );
  res.json({
    gifts: rows.map((g) => ({
      id: g.id,
      title: g.title,
      coins: g.coins,
      item: g.item_id ? { id: g.item_id, name: g.item_name, modelKey: g.model_key, category: g.category_code } : null,
      quantity: g.quantity,
      recipients: g.recipients,
      admin: g.admin_name,
      createdAt: g.created_at,
    })),
  });
}

// POST /api/admin/gifts { title, coins?, itemId?, quantity? } - tặng cho mọi người học đang hoạt động, trong một transaction.
// Xu ghi vào rewards loại 'event' (mỗi sự kiện mỗi người một lần, hiện trong lịch sử phần thưởng); vật phẩm vào kho đồ.
export async function createGift(req, res) {
  const data = validate(req.body, {
    title: { type: 'string', label: 'Tên sự kiện', required: true, min: 3, max: 150 },
    coins: { type: 'int', label: 'Số xu', min: 0, max: 10000 },
    itemId: { type: 'int', label: 'Vật phẩm', min: 1, nullable: true },
    quantity: { type: 'int', label: 'Số lượng', min: 1, max: 99 },
  });
  const coins = data.coins ?? 0;
  let quantity = data.itemId ? (data.quantity ?? 1) : 0;
  if (coins === 0 && !data.itemId) throw new ApiError(400, 'Quà phải có xu hoặc vật phẩm');

  const gift = await withTransaction(async (conn) => {
    // bấm Phát quà hai lần liền: cùng tên sự kiện trong vài phút thì coi là bấm trùng, không phát lần hai
    const [[dup]] = await conn.query('SELECT id FROM gift_events WHERE title = ? AND created_at > NOW() - INTERVAL ? MINUTE LIMIT 1 FOR UPDATE', [
      data.title,
      config.gifts.duplicateWindowMinutes,
    ]);
    if (dup) throw new ApiError(409, `Quà "${data.title}" vừa được phát, đổi tên sự kiện nếu muốn phát thêm đợt khác`);
    let unique = false; // phụ kiện, phong cảnh, công trình: mỗi người chỉ có một
    if (data.itemId) {
      const [[item]] = await conn.query('SELECT i.id, c.code FROM items i JOIN item_categories c ON c.id = i.category_id WHERE i.id = ?', [data.itemId]);
      if (!item) throw new ApiError(400, 'Dữ liệu không hợp lệ', { itemId: 'Vật phẩm không tồn tại' });
      if (config.shop.retiredCategories.includes(item.code)) throw new ApiError(400, 'Dữ liệu không hợp lệ', { itemId: 'Vật phẩm của tính năng đã bỏ' });
      unique = config.shop.uniqueCategories.includes(item.code);
      if (unique) quantity = 1;
    }
    const [r] = await conn.query('INSERT INTO gift_events (title, coins, item_id, quantity, created_by) VALUES (?, ?, ?, ?, ?)', [
      data.title,
      coins,
      data.itemId ?? null,
      quantity,
      req.user.id,
    ]);
    const [users] = await conn.query(
      "SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE u.status = 'active' AND r.name = 'learner'",
    );
    const ids = users.map((u) => u.id);
    if (ids.length) {
      await conn.query(
        `INSERT IGNORE INTO rewards (user_id, source_type, source_id, xp, coins, content)
         SELECT id, 'event', ?, 0, ?, ? FROM users WHERE id IN (?)`,
        [r.insertId, coins, `Quà sự kiện: ${data.title}`, ids],
      );
      if (coins) await conn.query('UPDATE users SET coins = coins + ? WHERE id IN (?)', [coins, ids]);
      if (data.itemId) {
        await conn.query(
          `INSERT INTO inventories (user_id, item_id, quantity) SELECT id, ?, ? FROM users WHERE id IN (?)
           ON DUPLICATE KEY UPDATE quantity = LEAST(quantity + VALUES(quantity), ?)`,
          [data.itemId, quantity, ids, unique ? 1 : config.shop.maxOwnedPerItem],
        );
      }
    }
    await conn.query('UPDATE gift_events SET recipients = ? WHERE id = ?', [ids.length, r.insertId]);
    return { id: r.insertId, recipients: ids.length };
  });
  res.status(201).json({ gift });
}

/* ---------------- Thống kê hệ thống ---------------- */

// GET /api/admin/stats - tổng quan và số liệu từng ngày trong config.admin.statsDays ngày gần nhất
export async function systemStats(req, res) {
  const days = config.admin.statsDays;
  const end = dateString();
  const start = addDays(end, -(days - 1));
  const learner = "JOIN roles r ON r.id = u.role_id AND r.name = 'learner'";

  const [[t]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM users u ${learner}) AS users,
       (SELECT COUNT(*) FROM users u ${learner} WHERE u.status = 'locked') AS locked,
       (SELECT COUNT(*) FROM users u ${learner} WHERE u.status = 'pending') AS pending,
       (SELECT COUNT(*) FROM users u ${learner} WHERE u.created_at >= CURDATE() - INTERVAL 6 DAY) AS new_users_7d,
       (SELECT COUNT(DISTINCT user_id) FROM study_sessions WHERE status = 'completed' AND started_at >= CURDATE() - INTERVAL 6 DAY) AS active_7d,
       (SELECT COALESCE(SUM(actual_minutes), 0) FROM study_sessions WHERE status = 'completed') AS minutes,
       (SELECT COUNT(*) FROM study_sessions WHERE status = 'completed') AS sessions,
       (SELECT COALESCE(SUM(coins), 0) FROM rewards WHERE source_type NOT IN ('ad', 'event')) AS coins_study,
       (SELECT COALESCE(SUM(coins), 0) FROM rewards WHERE source_type = 'ad') AS coins_ads,
       (SELECT COALESCE(SUM(coins), 0) FROM rewards WHERE source_type = 'event') AS coins_events,
       (SELECT COALESCE(SUM(coins), 0) FROM topups WHERE status = 'paid') AS coins_topup,
       (SELECT COALESCE(SUM(total_price), 0) FROM purchases) AS coins_spent,
       (SELECT COALESCE(SUM(amount_vnd), 0) FROM topups WHERE status = 'paid') AS revenue,
       (SELECT COUNT(*) FROM topups WHERE status = 'pending' AND created_at > NOW() - INTERVAL ? MINUTE) AS topups_pending,
       (SELECT COUNT(*) FROM ad_views WHERE completed_at IS NOT NULL) AS ad_views`,
    [config.topup.expireMinutes],
  );

  const byDay = async (sql) => new Map((await pool.query(sql, [start]))[0].map((r) => [String(r.day), num(r.n)]));
  const [newUsers, active, minutes, adViews, revenue] = await Promise.all([
    byDay(`SELECT DATE(u.created_at) AS day, COUNT(*) AS n FROM users u ${learner} WHERE u.created_at >= ? GROUP BY day`),
    byDay("SELECT DATE(started_at) AS day, COUNT(DISTINCT user_id) AS n FROM study_sessions WHERE status = 'completed' AND started_at >= ? GROUP BY day"),
    byDay("SELECT DATE(started_at) AS day, SUM(actual_minutes) AS n FROM study_sessions WHERE status = 'completed' AND started_at >= ? GROUP BY day"),
    byDay('SELECT DATE(completed_at) AS day, COUNT(*) AS n FROM ad_views WHERE completed_at >= ? GROUP BY day'),
    byDay("SELECT DATE(paid_at) AS day, SUM(amount_vnd) AS n FROM topups WHERE status = 'paid' AND paid_at >= ? GROUP BY day"),
  ]);
  const series = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    series.push({
      date: d,
      newUsers: newUsers.get(d) ?? 0,
      activeUsers: active.get(d) ?? 0,
      minutes: minutes.get(d) ?? 0,
      adViews: adViews.get(d) ?? 0,
      revenue: revenue.get(d) ?? 0,
    });
  }

  res.json({
    totals: {
      users: num(t.users),
      locked: num(t.locked),
      pending: num(t.pending),
      newUsers7d: num(t.new_users_7d),
      active7d: num(t.active_7d),
      minutes: num(t.minutes),
      sessions: num(t.sessions),
      coinsStudy: num(t.coins_study),
      coinsAds: num(t.coins_ads),
      coinsEvents: num(t.coins_events),
      coinsTopup: num(t.coins_topup),
      coinsSpent: num(t.coins_spent),
      revenue: num(t.revenue),
      topupsPending: num(t.topups_pending),
      adViews: num(t.ad_views),
    },
    days: series,
  });
}

/* ---------------- Doanh thu nạp xu ---------------- */

// Ngày đầu tháng YYYY-MM-01 lùi `back` tháng từ tháng của ngày `day`
const monthStart = (day, back = 0) => {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00`);
  d.setMonth(d.getMonth() - back);
  return dateString(d);
};
const pctChange = (now, before) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);

// GET /api/admin/revenue?range=7d|30d|90d|12m
// Doanh thu tính theo ngày thanh toán (paid_at). Giao dịch đã hoàn tiền vẫn tính vào doanh thu gộp của ngày được trả,
// thực thu = gộp - hoàn (bảng topups không lưu ngày hoàn nên khoản hoàn ghi về ngày thanh toán). Thanh toán giả lập.
export async function revenueStats(req, res) {
  const ranges = config.admin.revenueRanges;
  const range = ranges[req.query.range] ? req.query.range : config.admin.revenueDefaultRange;
  const monthly = range.endsWith('m');
  const today = dateString();
  const start = monthly ? monthStart(today, ranges[range] - 1) : addDays(today, -(ranges[range] - 1));
  const end = addDays(today, 1); // mốc mở: < ngày mai
  // kỳ trước cùng độ dài để so sánh
  const prevStart = monthly ? monthStart(today, 2 * ranges[range] - 1) : addDays(start, -ranges[range]);

  const PAID = "status IN ('paid', 'refunded')";
  const totalsOf = async (from, to) => {
    const [[r]] = await pool.query(
      `SELECT COALESCE(SUM(amount_vnd), 0) AS gross,
              COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount_vnd END), 0) AS refunded,
              COUNT(*) AS orders, SUM(status = 'refunded') AS refunds,
              COUNT(DISTINCT user_id) AS payers, COALESCE(SUM(CASE WHEN status = 'paid' THEN coins END), 0) AS coins
         FROM topups WHERE ${PAID} AND paid_at >= ? AND paid_at < ?`,
      [from, to],
    );
    const gross = num(r.gross);
    const refunded = num(r.refunded);
    return { gross, refunded, net: gross - refunded, orders: num(r.orders), refunds: num(r.refunds), payers: num(r.payers), coins: num(r.coins) };
  };
  const [now, prev] = await Promise.all([totalsOf(start, end), totalsOf(prevStart, start)]);

  // Giao dịch TẠO trong kỳ theo trạng thái (đơn chờ quá hạn coi là bỏ dở) -> tỉ lệ thanh toán thành công
  const [statusRows] = await pool.query(
    `SELECT CASE WHEN status = 'pending' AND created_at <= NOW() - INTERVAL ? MINUTE THEN 'expired' ELSE status END AS st, COUNT(*) AS n
       FROM topups WHERE created_at >= ? AND created_at < ? GROUP BY st`,
    [config.topup.expireMinutes, start, end],
  );
  const created = Object.fromEntries(statusRows.map((r) => [r.st, num(r.n)]));
  const createdTotal = Object.values(created).reduce((a, b) => a + b, 0);
  const finished = createdTotal - (created.pending ?? 0); // bỏ đơn còn đang chờ thanh toán

  const [[{ learners }]] = await pool.query(
    "SELECT COUNT(*) AS learners FROM users u JOIN roles r ON r.id = u.role_id AND r.name = 'learner' WHERE u.status <> 'locked'",
  );

  // Chuỗi theo ngày (hoặc tháng) của thực thu và khoản hoàn
  const bucket = monthly ? "DATE_FORMAT(paid_at, '%Y-%m')" : 'DATE(paid_at)';
  const [seriesRows] = await pool.query(
    `SELECT ${bucket} AS k, SUM(CASE WHEN status = 'paid' THEN amount_vnd ELSE 0 END) AS net,
            SUM(CASE WHEN status = 'refunded' THEN amount_vnd ELSE 0 END) AS refunded, COUNT(*) AS orders
       FROM topups WHERE ${PAID} AND paid_at >= ? AND paid_at < ? GROUP BY k`,
    [start, end],
  );
  const byKey = new Map(seriesRows.map((r) => [String(r.k), r]));
  const series = [];
  if (monthly) {
    for (let i = ranges[range] - 1; i >= 0; i -= 1) {
      const k = monthStart(today, i).slice(0, 7);
      const r = byKey.get(k);
      series.push({ key: k, net: num(r?.net), refunded: num(r?.refunded), orders: num(r?.orders) });
    }
  } else {
    for (let d = start; d < end; d = addDays(d, 1)) {
      const r = byKey.get(d);
      series.push({ key: d, net: num(r?.net), refunded: num(r?.refunded), orders: num(r?.orders) });
    }
  }

  // Cơ cấu thực thu theo gói, theo cách thanh toán; người nạp nhiều nhất
  const [packages] = await pool.query(
    `SELECT p.id, p.name, p.price_vnd, COUNT(*) AS orders, SUM(t.amount_vnd) AS revenue
       FROM topups t JOIN coin_packages p ON p.id = t.package_id
      WHERE t.status = 'paid' AND t.paid_at >= ? AND t.paid_at < ? GROUP BY p.id ORDER BY revenue DESC`,
    [start, end],
  );
  const [methods] = await pool.query(
    `SELECT method, COUNT(*) AS orders, SUM(amount_vnd) AS revenue FROM topups
      WHERE status = 'paid' AND paid_at >= ? AND paid_at < ? GROUP BY method ORDER BY revenue DESC`,
    [start, end],
  );
  const [payers] = await pool.query(
    `SELECT u.id, u.display_name, u.email, COUNT(*) AS orders, SUM(t.amount_vnd) AS revenue
       FROM topups t JOIN users u ON u.id = t.user_id
      WHERE t.status = 'paid' AND t.paid_at >= ? AND t.paid_at < ? GROUP BY u.id ORDER BY revenue DESC LIMIT ?`,
    [start, end, config.admin.revenueTopPayers],
  );

  res.json({
    range,
    ranges: Object.keys(ranges),
    monthly,
    from: start,
    to: today,
    totals: {
      ...now,
      avgOrder: now.orders - now.refunds > 0 ? Math.round(now.net / (now.orders - now.refunds)) : 0,
      learners: num(learners),
      successRate: finished > 0 ? Math.round((((created.paid ?? 0) + (created.refunded ?? 0)) / finished) * 1000) / 10 : null,
      created: {
        total: createdTotal,
        paid: created.paid ?? 0,
        refunded: created.refunded ?? 0,
        cancelled: created.cancelled ?? 0,
        expired: created.expired ?? 0,
        pending: created.pending ?? 0,
      },
    },
    previous: prev,
    change: { net: pctChange(now.net, prev.net), orders: pctChange(now.orders, prev.orders), payers: pctChange(now.payers, prev.payers) },
    series,
    packages: packages.map((p) => ({ id: p.id, name: p.name, priceVnd: num(p.price_vnd), orders: num(p.orders), revenue: num(p.revenue) })),
    methods: methods.map((m) => ({ method: m.method, orders: num(m.orders), revenue: num(m.revenue) })),
    payers: payers.map((p) => ({ id: p.id, displayName: p.display_name, email: p.email, orders: num(p.orders), revenue: num(p.revenue) })),
  });
}
