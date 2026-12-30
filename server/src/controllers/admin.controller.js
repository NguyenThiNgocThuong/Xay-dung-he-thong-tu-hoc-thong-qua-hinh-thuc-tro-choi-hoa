/**
 * TẬP TIN: controllers/admin.controller.js – API quản trị vật phẩm (/api/admin/items, chỉ role admin).
 * VAI TRÒ: xem danh mục, sửa tên/mô tả/giá/độ no và mở/ngừng bán vật phẩm CÓ SẴN. Không có API thêm, xóa hay đổi
 *   loại/mã mô hình: hình 3D, icon và luật của vật phẩm nằm trong code nên vật phẩm mới do lập trình viên phát hành
 *   (mô hình + migration), thêm dòng trong CSDL thôi thì không có gì để vẽ.
 */
import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { parseId, validate } from '../utils/validate.js';
import { saleLock } from '../utils/rules.js';
import { ITEM_SELECT, toItem } from '../services/item.service.js';

const itemRules = {
  name: { type: 'string', label: 'Tên vật phẩm', min: 1, max: 100 },
  description: { type: 'string', label: 'Mô tả', max: 255, nullable: true },
  price: { type: 'int', label: 'Giá', min: 0, max: 100000 },
  effectValue: { type: 'int', label: 'Độ no', min: 0, max: 1000 },
  isActive: { type: 'bool', label: 'Đang bán' },
};
const itemColumns = {
  name: 'name',
  description: 'description',
  price: 'price',
  effectValue: 'effect_value',
  isActive: 'is_active',
};

const LOCK_REASON = {
  gift: 'Quà mốc độc quyền của thú cưng, không bán được',
  harvest: 'Chậu hoa chỉ có được khi thu hoạch cây, không bán được',
  retired: 'Vật phẩm của tính năng đã bỏ, không bán được',
  produce: 'Nông sản chỉ có được khi thu hoạch cây, người học bán ở Chợ, không bán ở cửa hàng',
};

const toAdminItem = (row) => {
  const item = toItem(row);
  return { ...item, saleLock: saleLock(item.modelKey, item.category.code) };
};

// Đọc một vật phẩm kèm loại; không có thì 404
async function loadItem(id) {
  const [[row]] = await pool.query(`${ITEM_SELECT} WHERE i.id = ?`, [id]);
  if (!row) throw new ApiError(404, 'Không tìm thấy vật phẩm');
  return toAdminItem(row);
}

// GET /api/admin/items - mọi vật phẩm còn dùng, kể cả đang ngừng bán; saleLock = lý do không mở bán được (null nếu bán được)
export async function listItems(req, res) {
  const [rows] = await pool.query(`${ITEM_SELECT} ORDER BY c.id, i.id`);
  res.json({ items: rows.map(toAdminItem).filter((i) => i.saleLock !== 'retired') });
}

// PATCH /api/admin/items/:id { name?, description?, price?, effectValue?, isActive? }
export async function updateItem(req, res) {
  const id = parseId(req.params.id);
  const item = await loadItem(id);
  const data = validate(req.body, itemRules);
  if (data.isActive && item.saleLock) throw new ApiError(400, LOCK_REASON[item.saleLock]);
  // món đang bán giá 0 thì ai cũng lấy không giới hạn (hạt giống còn thu hoạch ra xu)
  if ((data.isActive ?? item.isActive) && (data.price ?? item.price) < 1) {
    throw new ApiError(400, 'Dữ liệu không hợp lệ', { price: 'Vật phẩm đang bán phải có giá từ 1 xu' });
  }
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  if (keys.length > 0) {
    await pool.query(`UPDATE items SET ${keys.map((k) => `${itemColumns[k]} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => data[k]), id]);
  }
  res.json({ item: await loadItem(id) });
}
