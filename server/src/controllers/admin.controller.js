/**
 * TẬP TIN: controllers/admin.controller.js – API quản trị (/api/admin, chỉ role admin).
 * VAI TRÒ: CRUD vật phẩm và loại vật phẩm. Vật phẩm đã có người mua/sở hữu/trồng thì "xóa" = ngừng bán (is_active = 0)
 *   để giữ lịch sử; loại còn vật phẩm thì không cho xóa.
 */
import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { ITEM_SELECT, toItem } from '../services/item.service.js';

// Quản trị vật phẩm và loại vật phẩm (chỉ vai trò admin, xem routes/admin.routes.js)

const MODEL_KEY = /^[a-z0-9_]+$/;

const itemRules = {
  categoryId: { type: 'int', label: 'Loại vật phẩm', min: 1 },
  name: { type: 'string', label: 'Tên vật phẩm', min: 1, max: 100 },
  description: { type: 'string', label: 'Mô tả', max: 255, nullable: true },
  price: { type: 'int', label: 'Giá', min: 0, max: 100000 },
  effectValue: { type: 'int', label: 'Giá trị tác dụng', min: 0, max: 1000 },
  modelKey: { type: 'string', label: 'Mã mô hình', min: 1, max: 50, pattern: MODEL_KEY },
  isActive: { type: 'bool', label: 'Đang bán' },
};
const itemColumns = {
  categoryId: 'category_id',
  name: 'name',
  description: 'description',
  price: 'price',
  effectValue: 'effect_value',
  modelKey: 'model_key',
  isActive: 'is_active',
};

const categoryRules = {
  code: { type: 'string', label: 'Mã loại', min: 2, max: 30, pattern: MODEL_KEY },
  name: { type: 'string', label: 'Tên loại', min: 1, max: 100 },
  description: { type: 'string', label: 'Mô tả', max: 255, nullable: true },
};

// Lấy các trường client thực sự gửi lên và có trong danh sách cột được phép sửa
const pick = (data, columns) => Object.keys(data).filter((k) => data[k] !== undefined && columns[k]);

// Đọc một vật phẩm kèm loại; không có thì 404
async function loadItem(id) {
  const [[row]] = await pool.query(`${ITEM_SELECT} WHERE i.id = ?`, [id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy vật phẩm');
  return toItem(row);
}

// Bảo đảm loại vật phẩm tồn tại trước khi gán vật phẩm vào
async function ensureCategory(id) {
  const [[row]] = await pool.query('SELECT id FROM item_categories WHERE id = ?', [id]);
  if (!row) throw new ApiError(400, 'Dữ liệu không hợp lệ', { categoryId: 'Loại vật phẩm không tồn tại' });
}

// GET /api/admin/items - mọi vật phẩm, kể cả đã ngừng bán
export async function listItems(req, res) {
  const [rows] = await pool.query(`${ITEM_SELECT} ORDER BY c.id, i.id`);
  res.json({ items: rows.map(toItem) });
}

// POST /api/admin/items
export async function createItem(req, res) {
  const data = validate(req.body, {
    ...itemRules,
    categoryId: { ...itemRules.categoryId, required: true },
    name: { ...itemRules.name, required: true },
    price: { ...itemRules.price, required: true },
    modelKey: { ...itemRules.modelKey, required: true },
  });
  await ensureCategory(data.categoryId);
  const [result] = await pool.query(
    `INSERT INTO items (category_id, name, description, price, effect_value, model_key, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.categoryId, data.name, data.description ?? null, data.price, data.effectValue ?? 0, data.modelKey, data.isActive ?? true],
  );
  res.status(201).json({ item: await loadItem(result.insertId) });
}

// PATCH /api/admin/items/:id
export async function updateItem(req, res) {
  const id = parseId(req.params.id);
  await loadItem(id);
  const data = validate(req.body, itemRules);
  if (data.categoryId) await ensureCategory(data.categoryId);
  const keys = pick(data, itemColumns);
  if (keys.length > 0) {
    await pool.query(`UPDATE items SET ${keys.map((k) => `${itemColumns[k]} = ?`).join(', ')} WHERE id = ?`, [
      ...keys.map((k) => data[k]),
      id,
    ]);
  }
  res.json({ item: await loadItem(id) });
}

// DELETE /api/admin/items/:id - vật phẩm đã có người mua/sở hữu/trồng thì chỉ ngừng bán để giữ lịch sử và kho đồ
export async function deleteItem(req, res) {
  const id = parseId(req.params.id);
  await loadItem(id);
  const [[{ used }]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM purchases WHERE item_id = ?) + (SELECT COUNT(*) FROM inventories WHERE item_id = ?)
          + (SELECT COUNT(*) FROM plants WHERE seed_item_id = ?) + (SELECT COUNT(*) FROM pet_items WHERE item_id = ?)
          + (SELECT COUNT(*) FROM pet_decors WHERE item_id = ?)
          + (SELECT COUNT(*) FROM garden_decors WHERE item_id = ?) AS used`,
    [id, id, id, id, id, id],
  );
  if (used > 0) {
    await pool.query('UPDATE items SET is_active = 0 WHERE id = ?', [id]);
    return res.json({ deactivated: true, item: await loadItem(id) });
  }
  await pool.query('DELETE FROM items WHERE id = ?', [id]);
  res.json({ deleted: true });
}

// GET /api/admin/categories - kèm số vật phẩm của từng loại
export async function listCategories(req, res) {
  const [rows] = await pool.query(
    `SELECT c.*, (SELECT COUNT(*) FROM items WHERE category_id = c.id) AS item_count
       FROM item_categories c ORDER BY c.id`,
  );
  res.json({
    categories: rows.map((c) => ({ id: c.id, code: c.code, name: c.name, description: c.description, itemCount: c.item_count })),
  });
}

// Mã loại đã được loại khác dùng chưa (mã phải duy nhất)
async function codeTaken(code, exceptId = 0) {
  const [rows] = await pool.query('SELECT id FROM item_categories WHERE code = ? AND id <> ?', [code, exceptId]);
  return rows.length > 0;
}

// POST /api/admin/categories
export async function createCategory(req, res) {
  const data = validate(req.body, {
    ...categoryRules,
    code: { ...categoryRules.code, required: true },
    name: { ...categoryRules.name, required: true },
  });
  if (await codeTaken(data.code)) throw new ApiError(409, 'Mã loại đã tồn tại');
  const [result] = await pool.query('INSERT INTO item_categories (code, name, description) VALUES (?, ?, ?)', [
    data.code,
    data.name,
    data.description ?? null,
  ]);
  res.status(201).json({ category: { id: result.insertId, ...data, itemCount: 0 } });
}

// PATCH /api/admin/categories/:id - mã loại được hệ thống dùng (food/accessory/seed) nên chỉ đổi khi loại chưa có vật phẩm
export async function updateCategory(req, res) {
  const id = parseId(req.params.id);
  const [[category]] = await pool.query(
    'SELECT c.*, (SELECT COUNT(*) FROM items WHERE category_id = c.id) AS item_count FROM item_categories c WHERE c.id = ?',
    [id],
  );
  if (!category) throw new ApiError(404, 'Không tìm thấy loại vật phẩm');
  const data = validate(req.body, categoryRules);
  if (data.code && data.code !== category.code) {
    if (category.item_count > 0) throw new ApiError(409, 'Loại đã có vật phẩm nên không đổi được mã');
    if (await codeTaken(data.code, id)) throw new ApiError(409, 'Mã loại đã tồn tại');
  }
  const columns = { code: 'code', name: 'name', description: 'description' };
  const keys = pick(data, columns);
  if (keys.length > 0) {
    await pool.query(`UPDATE item_categories SET ${keys.map((k) => `${columns[k]} = ?`).join(', ')} WHERE id = ?`, [
      ...keys.map((k) => data[k]),
      id,
    ]);
  }
  const [[row]] = await pool.query('SELECT * FROM item_categories WHERE id = ?', [id]);
  res.json({ category: { id: row.id, code: row.code, name: row.name, description: row.description, itemCount: category.item_count } });
}

// DELETE /api/admin/categories/:id - chỉ xóa được loại chưa có vật phẩm
export async function deleteCategory(req, res) {
  const id = parseId(req.params.id);
  const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM items WHERE category_id = ?', [id]);
  if (count > 0) throw new ApiError(409, 'Loại này còn vật phẩm, hãy chuyển hoặc xóa vật phẩm trước');
  const [result] = await pool.query('DELETE FROM item_categories WHERE id = ?', [id]);
  if (result.affectedRows === 0) throw new ApiError(404, 'Không tìm thấy loại vật phẩm');
  res.status(204).end();
}
