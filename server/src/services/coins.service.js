/**
 * TẬP TIN: services/coins.service.js – nguồn xu ngoài việc học (Đợt 4).
 * VAI TRÒ:
 *   - Xem quảng cáo: chiến dịch do admin đăng (ad_campaigns). startAdView ghi lượt xem theo giờ server; completeAdView
 *     chỉ thưởng khi đã xem đủ thời lượng, còn lượt trong ngày và chiến dịch còn mở (thưởng ghi rewards loại 'ad').
 *   - Nạp xu, không có tiền thật: giả lập (người dùng bấm "đã thanh toán") hoặc sandbox của MoMo/ZaloPay (startGatewayTopup tạo đơn,
 *     syncGatewayTopup hỏi cổng, đã trả mới cộng xu). createTopup tạo giao dịch chờ; confirmTopup cộng xu; refundTopup (admin) trừ lại xu.
 * Hàm nhận `conn` thì phải chạy trong transaction.
 */
import crypto from 'node:crypto';
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { adViewProblem, adViewsLeft, topupProblem } from '../utils/rules.js';
import { applyReward } from './gamification.service.js';
import * as momo from './momo.service.js';
import * as zalopay from './zalopay.service.js';

// Các cổng thanh toán, khóa = topups.method; mỗi cổng có createPayment và queryPayment
const GATEWAYS = { momo: { name: 'MoMo', ...momo }, zalopay: { name: 'ZaloPay', ...zalopay } };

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
  method: t.method,
  payUrl: t.status === 'pending' ? t.pay_url : null,
  gatewayTransId: t.gateway_trans_id,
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
  await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]); // xếp hàng các lượt mở cùng lúc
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
  // khóa dòng người dùng: báo xem xong nhiều lượt cùng lúc không vượt được số lượt mỗi ngày
  await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
  // mỗi lúc chỉ xem một quảng cáo: mở lượt mới thì lượt cũ chưa xem xong mất hiệu lực (không mở sẵn nhiều lượt
  // rồi chờ một lần để nhận xu của tất cả)
  const [[newer]] = await conn.query('SELECT id FROM ad_views WHERE user_id = ? AND id > ? LIMIT 1', [userId, viewId]);
  if (newer) throw new ApiError(409, 'Bạn đã mở một quảng cáo khác sau lượt này, lượt này không còn được thưởng');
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
export async function createTopup(conn, userId, packageId, method = 'demo') {
  const [[p]] = await conn.query('SELECT * FROM coin_packages WHERE id = ? AND is_active = 1', [packageId]);
  if (!p) throw new ApiError(404, 'Gói nạp không tồn tại hoặc đã ngừng bán');
  const [[{ n }]] = await conn.query(
    "SELECT COUNT(*) AS n FROM topups WHERE user_id = ? AND status = 'pending' AND created_at > NOW() - INTERVAL ? MINUTE",
    [userId, config.topup.expireMinutes],
  );
  if (n >= config.topup.maxPendingPerUser) throw new ApiError(429, 'Bạn còn nhiều giao dịch đang chờ, hãy hoàn tất hoặc hủy bớt');
  const code = config.topup.codePrefix + crypto.randomBytes(4).toString('hex').toUpperCase();
  const [r] = await conn.query('INSERT INTO topups (user_id, package_id, code, amount_vnd, coins, method) VALUES (?, ?, ?, ?, ?, ?)', [
    userId,
    p.id,
    code,
    p.price_vnd,
    p.coins + p.bonus_coins,
    method,
  ]);
  return toTopup(await loadTopup(conn, r.insertId));
}

// Xác nhận đã thanh toán: cộng xu. userId = null khi admin xác nhận tay (bỏ qua hạn chờ, ghi chú lại)
export async function confirmTopup(conn, topupId, { userId = null, note = null } = {}) {
  const t = await loadTopup(conn, topupId, true);
  if (userId != null && t.user_id !== userId) throw new ApiError(404, 'Không tìm thấy giao dịch');
  const [[now]] = await conn.query('SELECT NOW() AS t');
  // giao dịch qua cổng chỉ được cộng xu khi cổng báo đã trả (syncGatewayTopup), người dùng không tự xác nhận được
  if (userId != null && t.method !== 'demo') throw new ApiError(409, `Giao dịch này thanh toán qua ${GATEWAYS[t.method].name}, không tự xác nhận được`);
  const problem =
    userId != null ? topupProblem({ status: t.status, createdAt: new Date(t.created_at) }, new Date(now.t)) : t.status !== 'pending' ? 'Giao dịch đã xử lý xong' : null;
  if (problem) throw new ApiError(409, problem);
  await conn.query("UPDATE topups SET status = 'paid', paid_at = NOW(), note = COALESCE(?, note) WHERE id = ?", [note, t.id]);
  await conn.query('UPDATE users SET coins = coins + ? WHERE id = ?', [t.coins, t.user_id]);
  return toTopup(await loadTopup(conn, t.id));
}

// Nạp qua cổng (method: momo | zalopay): tạo giao dịch chờ rồi xin trang thanh toán. Gọi cổng ngoài transaction để không giữ khóa CSDL khi chờ mạng
export async function startGatewayTopup(userId, packageId, method) {
  const topup = await withTransaction((conn) => createTopup(conn, userId, packageId, method));
  try {
    const payUrl = await GATEWAYS[method].createPayment(topup);
    await pool.query('UPDATE topups SET pay_url = ? WHERE id = ?', [payUrl, topup.id]);
    return { ...topup, payUrl };
  } catch (err) {
    await pool.query("UPDATE topups SET status = 'cancelled', note = ? WHERE id = ?", [`Không tạo được đơn ${GATEWAYS[method].name}`, topup.id]);
    throw err;
  }
}

// Hỏi cổng thanh toán rồi cập nhật giao dịch: đã trả thì cộng xu (đúng một lần nhờ khóa dòng), thất bại thì hủy.
// Trả { topup, message }
export async function syncGatewayTopup(userId, topupId) {
  const before = await loadTopup(pool, topupId);
  const gateway = GATEWAYS[before.method];
  if (before.user_id !== userId || !gateway) throw new ApiError(404, 'Không tìm thấy giao dịch');
  if (before.status !== 'pending') return { topup: toTopup(before), message: '' };
  const result = await gateway.queryPayment(toTopup(before));
  return withTransaction(async (conn) => {
    const t = await loadTopup(conn, topupId, true);
    // hai yêu cầu kiểm tra cùng lúc: yêu cầu sau thấy giao dịch đã xử lý thì dừng
    if (t.status === 'pending' && result.state === 'paid') {
      await conn.query('UPDATE topups SET gateway_trans_id = ? WHERE id = ?', [result.transId, t.id]);
      await confirmTopup(conn, t.id);
    } else if (t.status === 'pending' && result.state === 'failed') {
      await conn.query("UPDATE topups SET status = 'cancelled', note = ? WHERE id = ?", [`${gateway.name}: ${result.message}`.slice(0, 255), t.id]);
    }
    return { topup: toTopup(await loadTopup(conn, t.id)), message: result.message };
  });
}

// Người dùng hủy giao dịch đang chờ
export async function cancelTopup(conn, userId, topupId) {
  const t = await loadTopup(conn, topupId, true);
  if (t.user_id !== userId) throw new ApiError(404, 'Không tìm thấy giao dịch');
  if (t.status !== 'pending') throw new ApiError(409, 'Giao dịch đã xử lý xong');
  // đơn qua cổng có thể vừa được trả: chỉ hủy theo kết quả cổng báo về
  if (t.method !== 'demo') throw new ApiError(409, `Giao dịch này hãy hủy trên trang thanh toán của ${GATEWAYS[t.method].name}`);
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
