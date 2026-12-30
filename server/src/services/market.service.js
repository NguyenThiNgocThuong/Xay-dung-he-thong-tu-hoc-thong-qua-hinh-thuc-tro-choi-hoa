/**
 * TẬP TIN: services/market.service.js – Chợ nông sản (bảng produce_sales).
 * VAI TRÒ: thu hoạch cây được nông sản (vật phẩm loại `produce`); ở Chợ người học bán nông sản lấy xu theo giá
 *   items.price của từng món (admin chỉnh ở trang Quản trị > Vật phẩm).
 * HOẠT ĐỘNG: bán = trừ kho đồ + ghi produce_sales + cộng xu qua applyReward (rewards.source_type = 'market',
 *   source_id = produce_sales.id) trong cùng transaction.
 */
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { applyReward } from './gamification.service.js';
import { findItem, listInventory, takeFromInventory } from './item.service.js';

// Chợ của người dùng: nông sản đang có trong kho kèm giá bán
export async function loadMarket(conn, userId) {
  const produce = await listInventory(conn, userId, config.market.category);
  return { produce: produce.map((p) => ({ ...p, sellPrice: p.price })) };
}

// Bán nông sản: trừ kho, cộng xu = giá x số lượng (ghi rewards để thống kê thấy khoản xu này)
export async function sellProduce(conn, userId, { itemId, quantity }) {
  const item = await findItem(conn, itemId, config.market.category);
  if (!(await takeFromInventory(conn, userId, item.id, quantity))) throw new ApiError(400, `Bạn không có đủ ${quantity} ${item.name}`);
  const coins = item.price * quantity;
  const [res] = await conn.query(
    'INSERT INTO produce_sales (user_id, item_id, quantity, unit_price, total_coins) VALUES (?, ?, ?, ?, ?)',
    [userId, item.id, quantity, item.price, coins],
  );
  const reward = await applyReward(conn, userId, { type: 'market', sourceId: res.insertId, coins, content: `Bán ${quantity} ${item.name}` });
  return { coins, name: item.name, quantity, reward: { ...reward, water: 0 } };
}
