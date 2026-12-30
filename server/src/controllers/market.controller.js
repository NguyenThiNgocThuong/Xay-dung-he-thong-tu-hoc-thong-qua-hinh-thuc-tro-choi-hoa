/**
 * TẬP TIN: controllers/market.controller.js – API Chợ nông sản (/api/market).
 * VAI TRÒ: lớp mỏng: kiểm tra dữ liệu -> transaction -> market.service -> trả chợ mới và hồ sơ (xu vừa đổi).
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import { validate } from '../utils/validate.js';
import { loadMarket, sellProduce } from '../services/market.service.js';
import { getProfile } from '../services/user.service.js';

// GET /api/market - nông sản trong kho kèm giá bán
export async function getMarket(req, res) {
  res.json({ market: await loadMarket(pool, req.user.id) });
}

// POST /api/market/sell { itemId, quantity } - bán nông sản lấy xu
export async function sell(req, res) {
  const data = validate(req.body, {
    itemId: { type: 'int', label: 'Nông sản', required: true, min: 1 },
    quantity: { type: 'int', label: 'Số lượng', required: true, min: 1, max: config.market.maxSellPerTrade },
  });
  const result = await withTransaction(async (conn) => ({
    ...(await sellProduce(conn, req.user.id, data)),
    market: await loadMarket(conn, req.user.id),
  }));
  res.json({ ...result, user: await getProfile(req.user.id) });
}
