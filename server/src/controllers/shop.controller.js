/**
 * TẬP TIN: controllers/shop.controller.js – API cửa hàng và kho đồ (/api/shop, /api/users/me/inventory).
 * VAI TRÒ: liệt kê vật phẩm đang bán, mua bằng xu (purchaseItem trong gamification.service), lịch sử mua, kho đồ.
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import { validate } from '../utils/validate.js';
import { listInventory, toItem } from '../services/item.service.js';
import { purchaseItem } from '../services/gamification.service.js';
import { getProfile } from '../services/user.service.js';

// GET /api/shop/items - vật phẩm đang bán (is_active = 1) kèm số lượng người dùng đang có;
// trừ đồ trang trí/phong cảnh (shop.trayOnlyCategories) bán trong khay Trang trí của trang Khu vườn, Thú cưng
export async function listItems(req, res) {
  const [rows] = await pool.query(
    `SELECT i.*, c.code AS category_code, c.name AS category_name, COALESCE(inv.quantity, 0) AS owned
       FROM items i
       JOIN item_categories c ON c.id = i.category_id
       LEFT JOIN inventories inv ON inv.item_id = i.id AND inv.user_id = ?
      WHERE i.is_active = 1 AND c.code NOT IN (?)
      ORDER BY c.id, i.price, i.id`,
    [req.user.id, config.shop.trayOnlyCategories],
  );
  // Chỉ những loại còn vật phẩm đang bán (loại đã ngừng như chậu cây không hiện tab trống)
  const [categories] = await pool.query(
    `SELECT c.id, c.code, c.name, c.description FROM item_categories c
      WHERE c.code NOT IN (?) AND EXISTS (SELECT 1 FROM items i WHERE i.category_id = c.id AND i.is_active = 1) ORDER BY c.id`,
    [config.shop.trayOnlyCategories],
  );
  res.json({
    categories,
    items: rows.map((r) => ({ ...toItem(r), owned: r.owned })),
    limits: { maxQuantityPerPurchase: config.shop.maxQuantityPerPurchase },
  });
}

// POST /api/shop/purchases { itemId, quantity? } - mua bằng xu
export async function createPurchase(req, res) {
  const data = validate(req.body, {
    itemId: { type: 'int', label: 'Vật phẩm', required: true, min: 1 },
    quantity: { type: 'int', label: 'Số lượng', min: 1, max: config.shop.maxQuantityPerPurchase },
  });
  const result = await withTransaction((conn) => purchaseItem(conn, req.user.id, data.itemId, data.quantity ?? 1));
  res.status(201).json({ ...result, user: await getProfile(req.user.id) });
}

// GET /api/shop/purchases?limit=20 - lịch sử giao dịch mua
export async function listPurchases(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const [rows] = await pool.query(
    `SELECT p.*, i.name AS item_name, i.model_key, c.code AS category_code
       FROM purchases p JOIN items i ON i.id = p.item_id JOIN item_categories c ON c.id = i.category_id
      WHERE p.user_id = ? ORDER BY p.id DESC LIMIT ?`,
    [req.user.id, limit],
  );
  res.json({
    purchases: rows.map((p) => ({
      id: p.id,
      itemId: p.item_id,
      itemName: p.item_name,
      modelKey: p.model_key,
      category: p.category_code,
      quantity: p.quantity,
      unitPrice: p.unit_price,
      totalPrice: p.total_price,
      createdAt: p.created_at,
    })),
  });
}

// GET /api/users/me/inventory?category=food|accessory|seed|decor - kho đồ
export async function getInventory(req, res) {
  const category = ['food', 'accessory', 'seed', 'decor', 'garden_decor', 'garden_theme', 'pet_theme', 'pet_landmark'].includes(req.query.category) ? req.query.category : null;
  res.json({ items: await listInventory(pool, req.user.id, category) });
}
