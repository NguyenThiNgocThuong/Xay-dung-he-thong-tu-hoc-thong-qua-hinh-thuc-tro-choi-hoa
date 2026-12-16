/**
 * TẬP TIN: services/coins.service.js – nguồn xu ngoài việc học (Đợt 4).
 * VAI TRÒ:
 *   - Xem quảng cáo: chiến dịch do admin đăng (ad_campaigns). startAdView ghi lượt xem theo giờ server; completeAdView
 *     chỉ thưởng khi đã xem đủ thời lượng, còn lượt trong ngày và chiến dịch còn mở (thưởng ghi rewards loại 'ad').
 *   - Nạp xu: thanh toán GIẢ LẬP. createTopup tạo giao dịch chờ; confirmTopup (người dùng bấm "đã thanh toán" hoặc admin
 *     xác nhận) cộng xu; refundTopup (admin) trừ lại xu.
 * Hàm nhận `conn` thì phải chạy trong transaction.
 */
import crypto from 'node:crypto';
import pool from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { adViewProblem, adViewsLeft, topupProblem } from '../utils/rules.js';
import { applyReward } from './gamification.service.js';

// Điều kiện chiến dịch đang mở: bật, trong khoảng ngày chạy, chưa hết lượt xem có thưởng
export const CAMPAIGN_OPEN = `c.is_active = 1
  AND (c.starts_on IS NULL OR c.starts_on <= CURDATE())
  AND (c.ends_on IS NULL OR c.ends_on >= CURDATE())
  AND (c.max_views IS NULL OR (SELECT COUNT(*) FROM ad_views v WHERE v.campaign_id = c.id AND v.completed_at IS NOT NULL) < c.max_views)`;

const toCampaign = (c) => ({
  id: c.id,
  partner: c.partner,
  title: c.title,
  videoUrl: c.video_url,
  durationSeconds: c.duration_seconds,
  coins: c.coins_per_view,
});

export const toTopup = (t) => ({
  id: t.id,
  code: t.code,
  packageId: t.package_id,
  packageName: t.package_name ?? null,
  amountVnd: t.amount_vnd,
  coins: t.coins,
  status: t.status,
  note: t.note,
  createdAt: t.created_at,
  paidAt: t.paid_at,
  expiresAt: t.status === 'pending' ? new Date(new Date(t.created_at).getTime() + config.topup.expireMinutes * 60000) : null,
});

const toPackage = (p) => ({ id: p.id, name: p.name, priceVnd: p.price_vnd, coins: p.coins, bonusCoins: p.bonus_coins, isActive: Boolean(p.is_active) });

async function viewsToday(conn, userId) {
  const [[{ n }]] = await conn.query(
    'SELECT COUNT(*) AS n FROM ad_views WHERE user_id = ? AND completed_at IS NOT NULL AND DATE(completed_at) = CURDATE()',
    [userId],
  );
  return Number(n);
}

// Trang "Thêm xu": quảng cáo đang mở, số lượt còn lại hôm nay, gói nạp và giao dịch gần đây
export async function coinsOverview(userId) {
  const [ads] = await pool.query(`SELECT c.* FROM ad_campaigns c WHERE ${CAMPAIGN_OPEN} ORDER BY c.coins_per_view DESC, c.id`);
  const [packages] = await pool.query('SELECT * FROM coin_packages WHERE is_active = 1 ORDER BY price_vnd');
  const [topups] = await pool.query(
    `SELECT t.*, p.name AS package_name FROM topups t JOIN coin_packages p ON p.id = t.package_id
      WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 10`,
    [userId],
  );
  const today = await viewsToday(pool, userId);
  return {
    ads: ads.map(toCampaign),
    adsToday: today,
    adsLeft: adViewsLeft(today),
    adsPerDay: config.ads.maxViewsPerDay,
    packages: packages.map(toPackage),
    topups: topups.map(toTopup),
  };
}

// Bắt đầu xem một quảng cáo: ghi giờ bắt đầu (server), dùng để kiểm tra đã xem đủ thời lượng lúc báo xong
export async function startAdView(conn, userId, campaignId) {
  const [[c]] = await conn.query(`SELECT c.* FROM ad_campaigns c WHERE c.id = ? AND ${CAMPAIGN_OPEN}`, [campaignId]);
  if (!c) throw new ApiError(404, 'Quảng cáo này không còn chạy');
  if (adViewsLeft(await viewsToday(conn, userId)) === 0) {
    throw new ApiError(429, `Hôm nay bạn đã xem đủ ${config.ads.maxViewsPerDay} quảng cáo, mai quay lại nhé`);
  }
  const [r] = await conn.query('INSERT INTO ad_views (user_id, campaign_id) VALUES (?, ?)', [userId, campaignId]);
  return { viewId: r.insertId, campaign: toCampaign(c) };
}

// Báo đã xem hết: kiểm tra thời lượng theo giờ server, lượt trong ngày, chiến dịch còn mở; thưởng một lần mỗi lượt xem
export async function completeAdView(conn, userId, viewId) {
  const [[v]] = await conn.query(
    `SELECT v.*, c.duration_seconds, c.coins_per_view, c.title FROM ad_views v JOIN ad_campaigns c ON c.id = v.campaign_id
      WHERE v.id = ? AND v.user_id = ? FOR UPDATE`,
    [viewId, userId],
  );
  if (!v) throw new ApiError(404, 'Không tìm thấy lượt xem');
  if (v.completed_at) throw new ApiError(409, 'Lượt xem này đã nhận xu rồi');
  const [[now]] = await conn.query('SELECT NOW() AS t');
  const problem = adViewProblem(new Date(v.started_at), new Date(now.t), v.duration_seconds);
  if (problem) throw new ApiError(400, problem);
  if (adViewsLeft(await viewsToday(conn, userId)) === 0) throw new ApiError(429, 'Hôm nay bạn đã xem đủ lượt quảng cáo có thưởng');
  const [[open]] = await conn.query(`SELECT c.id FROM ad_campaigns c WHERE c.id = ? AND ${CAMPAIGN_OPEN}`, [v.campaign_id]);
  if (!open) throw new ApiError(409, 'Chiến dịch vừa kết thúc, lượt xem này không được thưởng');

  await conn.query('UPDATE ad_views SET completed_at = NOW(), coins = ? WHERE id = ?', [v.coins_per_view, viewId]);
  await applyReward(conn, userId, { type: 'ad', sourceId: viewId, coins: v.coins_per_view, content: `Xem quảng cáo: ${v.title}` });
  return { coins: v.coins_per_view, adsLeft: adViewsLeft(await viewsToday(conn, userId)) };
}

async function loadTopup(conn, id, lock = false) {
  const [[t]] = await conn.query(
    `SELECT t.*, p.name AS package_name FROM topups t JOIN coin_packages p ON p.id = t.package_id WHERE t.id = ?${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  if (!t) throw new ApiError(404, 'Không tìm thấy giao dịch');
  return t;
}

// Tạo giao dịch nạp đang chờ thanh toán (giả lập); giá và số xu chép từ gói lúc tạo
export async function createTopup(conn, userId, packageId) {
  const [[p]] = await conn.query('SELECT * FROM coin_packages WHERE id = ? AND is_active = 1', [packageId]);
  if (!p) throw new ApiError(404, 'Gói nạp không tồn tại hoặc đã ngừng bán');
  const [[{ n }]] = await conn.query(
    "SELECT COUNT(*) AS n FROM topups WHERE user_id = ? AND status = 'pending' AND created_at > NOW() - INTERVAL ? MINUTE",
    [userId, config.topup.expireMinutes],
  );
  if (n >= config.topup.maxPendingPerUser) throw new ApiError(429, 'Bạn còn nhiều giao dịch đang chờ, hãy hoàn tất hoặc hủy bớt');
  const code = config.topup.codePrefix + crypto.randomBytes(4).toString('hex').toUpperCase();
  const [r] = await conn.query('INSERT INTO topups (user_id, package_id, code, amount_vnd, coins) VALUES (?, ?, ?, ?, ?)', [
    userId,
    p.id,
    code,
    p.price_vnd,
    p.coins + p.bonus_coins,
  ]);
  return toTopup(await loadTopup(conn, r.insertId));
}

// Xác nhận đã thanh toán: cộng xu. userId = null khi admin xác nhận tay (bỏ qua hạn chờ, ghi chú lại)
export async function confirmTopup(conn, topupId, { userId = null, note = null } = {}) {
  const t = await loadTopup(conn, topupId, true);
  if (userId != null && t.user_id !== userId) throw new ApiError(404, 'Không tìm thấy giao dịch');
  const [[now]] = await conn.query('SELECT NOW() AS t');
  const problem =
    userId != null ? topupProblem({ status: t.status, createdAt: new Date(t.created_at) }, new Date(now.t)) : t.status !== 'pending' ? 'Giao dịch đã xử lý xong' : null;
  if (problem) throw new ApiError(409, problem);
  await conn.query("UPDATE topups SET status = 'paid', paid_at = NOW(), note = COALESCE(?, note) WHERE id = ?", [note, t.id]);
  await conn.query('UPDATE users SET coins = coins + ? WHERE id = ?', [t.coins, t.user_id]);
  return toTopup(await loadTopup(conn, t.id));
}

// Người dùng hủy giao dịch đang chờ
export async function cancelTopup(conn, userId, topupId) {
  const t = await loadTopup(conn, topupId, true);
  if (t.user_id !== userId) throw new ApiError(404, 'Không tìm thấy giao dịch');
  if (t.status !== 'pending') throw new ApiError(409, 'Giao dịch đã xử lý xong');
  await conn.query("UPDATE topups SET status = 'cancelled' WHERE id = ?", [t.id]);
  return toTopup(await loadTopup(conn, t.id));
}

// Admin hoàn tiền giao dịch đã thanh toán: trừ lại số xu đã cộng (không để xu âm)
export async function refundTopup(conn, topupId, note) {
  const t = await loadTopup(conn, topupId, true);
  if (t.status !== 'paid') throw new ApiError(409, 'Chỉ hoàn được giao dịch đã thanh toán');
  await conn.query("UPDATE topups SET status = 'refunded', note = ? WHERE id = ?", [note, t.id]);
  await conn.query('UPDATE users SET coins = GREATEST(CAST(coins AS SIGNED) - ?, 0) WHERE id = ?', [t.coins, t.user_id]);
  return toTopup(await loadTopup(conn, t.id));
}

export { toPackage };
