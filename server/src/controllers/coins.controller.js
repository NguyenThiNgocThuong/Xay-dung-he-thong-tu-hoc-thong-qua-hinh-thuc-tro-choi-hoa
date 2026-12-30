/**
 * TẬP TIN: controllers/coins.controller.js – API "Thêm xu" cho người học (/api/coins, Đợt 4).
 * VAI TRÒ: xem quảng cáo nhận xu và nạp xu (giả lập hoặc sandbox MoMo/ZaloPay). Luật ở services/coins.service.js.
 */
import { withTransaction } from '../config/db.js';
import { parseId, validate } from '../utils/validate.js';
import { getProfile } from '../services/user.service.js';
import * as coins from '../services/coins.service.js';

// GET /api/coins - quảng cáo đang chạy, lượt còn lại hôm nay, gói nạp, giao dịch gần đây
export async function overview(req, res) {
  res.json(await coins.coinsOverview(req.user.id));
}

// POST /api/coins/ads/:id/start - bắt đầu xem quảng cáo
export async function startAd(req, res) {
  const id = parseId(req.params.id);
  res.status(201).json(await withTransaction((conn) => coins.startAdView(conn, req.user.id, id)));
}

// POST /api/coins/ads/views/:id/complete - báo đã xem hết, nhận xu
export async function completeAd(req, res) {
  const id = parseId(req.params.id);
  const result = await withTransaction((conn) => coins.completeAdView(conn, req.user.id, id));
  res.json({ ...result, user: await getProfile(req.user.id) });
}

// POST /api/coins/topups { packageId, method? } - tạo giao dịch nạp xu; method 'momo'/'zalopay' trả kèm payUrl để chuyển sang cổng
export async function createTopup(req, res) {
  const { packageId, method } = validate(req.body, {
    packageId: { type: 'int', label: 'Gói nạp', required: true, min: 1 },
    method: { type: 'enum', label: 'Cách thanh toán', values: ['demo', 'momo', 'zalopay'] },
  });
  const topup =
    method && method !== 'demo'
      ? await coins.startGatewayTopup(req.user.id, packageId, method)
      : await withTransaction((conn) => coins.createTopup(conn, req.user.id, packageId));
  res.status(201).json({ topup });
}

// POST /api/coins/topups/:id/sync - hỏi cổng thanh toán xem giao dịch đã thanh toán chưa, đã trả thì cộng xu
export async function syncTopup(req, res) {
  const id = parseId(req.params.id);
  const result = await coins.syncGatewayTopup(req.user.id, id);
  res.json({ ...result, user: await getProfile(req.user.id) });
}

// POST /api/coins/topups/:id/confirm - giả lập thanh toán thành công
export async function confirmTopup(req, res) {
  const id = parseId(req.params.id);
  const topup = await withTransaction((conn) => coins.confirmTopup(conn, id, { userId: req.user.id }));
  res.json({ topup, user: await getProfile(req.user.id) });
}

// POST /api/coins/topups/:id/cancel - hủy giao dịch đang chờ
export async function cancelTopup(req, res) {
  const id = parseId(req.params.id);
  res.json({ topup: await withTransaction((conn) => coins.cancelTopup(conn, req.user.id, id)) });
}
