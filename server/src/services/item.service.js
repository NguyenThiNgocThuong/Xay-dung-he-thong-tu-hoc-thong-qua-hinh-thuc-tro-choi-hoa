/**
 * TẬP TIN: services/item.service.js – vật phẩm và kho đồ (bảng items, inventories).
 * VAI TRÒ: hàm dùng chung để tìm vật phẩm, đếm/cộng/trừ số lượng sở hữu; mỗi món giữ tối đa config.shop.maxOwnedPerItem.
 * ĐƯỢC GỌI TỪ: gamification (mua, quà), pet (thức ăn, phụ kiện), garden (hạt giống), shop/admin controller.
 */
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';

// Vật phẩm kèm loại vật phẩm; dùng chung cho cửa hàng, kho đồ, thú cưng, khu vườn và trang quản trị
export const ITEM_SELECT = `SELECT i.*, c.code AS category_code, c.name AS category_name
                              FROM items i JOIN item_categories c ON c.id = i.category_id`;

// Đổi một dòng items (tên cột snake_case) thành object gửi client (camelCase)
export const toItem = (i) => ({
  id: i.id,
  name: i.name,
  description: i.description,
  price: i.price,
  effectValue: i.effect_value,
  modelKey: i.model_key,
  isActive: Boolean(i.is_active),
  category: { id: i.category_id, code: i.category_code, name: i.category_name },
});

// Tìm vật phẩm; truyền `category` (food/accessory/seed) để bắt buộc đúng loại
export async function findItem(conn, itemId, category = null) {
  const [[item]] = await conn.query(`${ITEM_SELECT} WHERE i.id = ?`, [itemId]);
  if (!item) throw new ApiError(404, 'Không tìm thấy vật phẩm');
  if (category && item.category_code !== category) throw new ApiError(400, 'Vật phẩm không đúng loại');
  return item;
}

// Số lượng người dùng đang sở hữu một vật phẩm (bảng inventories = quan hệ Sở hữu)
export async function ownedQuantity(conn, userId, itemId) {
  const [[row]] = await conn.query('SELECT quantity FROM inventories WHERE user_id = ? AND item_id = ? FOR UPDATE', [
    userId,
    itemId,
  ]);
  return row?.quantity ?? 0;
}

// Cộng vật phẩm vào kho đồ (chưa có thì tạo dòng mới), không vượt quá mức giữ tối đa
export async function addToInventory(conn, userId, itemId, quantity) {
  await conn.query(
    `INSERT INTO inventories (user_id, item_id, quantity) VALUES (?, ?, LEAST(?, ?))
     ON DUPLICATE KEY UPDATE quantity = LEAST(quantity + ?, ?)`,
    [userId, itemId, quantity, config.shop.maxOwnedPerItem, quantity, config.shop.maxOwnedPerItem],
  );
}

// Dùng bớt vật phẩm (cho ăn, gieo hạt). Hết thì xóa dòng sở hữu. Trả về false nếu không đủ số lượng.
export async function takeFromInventory(conn, userId, itemId, quantity = 1) {
  const [result] = await conn.query(
    'UPDATE inventories SET quantity = quantity - ? WHERE user_id = ? AND item_id = ? AND quantity >= ?',
    [quantity, userId, itemId, quantity],
  );
  if (result.affectedRows === 0) return false;
  await conn.query('DELETE FROM inventories WHERE user_id = ? AND item_id = ? AND quantity = 0', [userId, itemId]);
  return true;
}

// Kho đồ của người dùng, tùy chọn lọc theo loại
// Vật phẩm đang bán của một loại kèm số lượng đang có (khay Trang trí tự bán đồ của mình, không qua trang Cửa hàng)
export async function listForSale(conn, userId, category) {
  const [rows] = await conn.query(
    `SELECT i.*, c.code AS category_code, c.name AS category_name, COALESCE(inv.quantity, 0) AS owned
       FROM items i
       JOIN item_categories c ON c.id = i.category_id
       LEFT JOIN inventories inv ON inv.item_id = i.id AND inv.user_id = ?
      WHERE i.is_active = 1 AND c.code = ?
      ORDER BY i.price, i.id`,
    [userId, category],
  );
  return rows.map((r) => ({ ...toItem(r), owned: Number(r.owned) }));
}

export async function listInventory(conn, userId, category = null) {
  const [rows] = await conn.query(
    `SELECT i.*, c.code AS category_code, c.name AS category_name, inv.quantity
       FROM inventories inv
       JOIN items i ON i.id = inv.item_id
       JOIN item_categories c ON c.id = i.category_id
      WHERE inv.user_id = ? AND inv.quantity > 0 ${category ? 'AND c.code = ?' : ''}
      ORDER BY c.id, i.price, i.id`,
    category ? [userId, category] : [userId],
  );
  return rows.map((r) => ({ ...toItem(r), quantity: r.quantity }));
}
