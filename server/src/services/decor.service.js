/**
 * TẬP TIN: services/decor.service.js – trang trí sân thú cưng (bảng pet_decors, vật phẩm loại decor) và phong cảnh sân (users.pet_theme).
 * Đồ trang trí: chậu hoa nhận khi thu hoạch (không bán) hoặc đồ mua bằng xu (decor_garden_*: dùng mô hình công trình vườn).
 * VAI TRÒ: đọc các chậu đang đặt; đặt chậu vào một chỗ trên sân (trừ kho đồ) hoặc cất chậu (trả lại kho đồ).
 * Chậu hoa nhận được khi thu hoạch cây (harvestPlant trong gamification.service.js).
 */
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { addToInventory, findItem, listForSale, takeFromInventory } from './item.service.js';
import { themesFor } from './garden.service.js';

// Khóa hạt của một chậu hoa (decor_seed_rose -> seed_rose): client dựng đúng mô hình cây ra hoa của hạt đó
const seedKeyOf = (modelKey) => modelKey.slice(config.pet.decor.keyPrefix.length);

// Phong cảnh sân: mặc định miễn phí, các phong cảnh khác là vật phẩm pet_theme mua một lần
const yardThemes = (conn, userId) => themesFor(conn, userId, config.pet.yard, 'pet_theme');

async function currentYardTheme(conn, userId) {
  const [[u]] = await conn.query('SELECT pet_theme FROM users WHERE id = ?', [userId]);
  return config.pet.yard.themes.includes(u?.pet_theme) ? u.pet_theme : config.pet.yard.defaultTheme;
}

// Đổi phong cảnh sân: phải là phong cảnh miễn phí hoặc đã mua
export async function setYardTheme(conn, userId, theme) {
  const t = (await yardThemes(conn, userId)).find((x) => x.key === theme);
  if (!t) throw new ApiError(400, 'Phong cảnh không tồn tại');
  if (!t.owned) throw new ApiError(403, `Bạn chưa mua "${t.name}". Ghé cửa hàng để mua bằng xu`);
  await conn.query('UPDATE users SET pet_theme = ? WHERE id = ?', [theme, userId]);
}

// Công trình sân (nhà, giếng, đài nước): mẫu đang dùng của từng chỗ và danh sách mẫu kèm giá, đã có chưa.
// Mẫu đầu tiên của mỗi chỗ miễn phí; mẫu khác phải mua (vật phẩm pet_landmark) mới dùng được.
async function landmarkState(conn, userId) {
  const { prefix, slots } = config.pet.landmarks;
  const [rows] = await conn.query(
    `SELECT i.id, i.name, i.price, i.model_key, COALESCE(inv.quantity, 0) AS owned
       FROM items i JOIN item_categories c ON c.id = i.category_id AND c.code = 'pet_landmark'
       LEFT JOIN inventories inv ON inv.item_id = i.id AND inv.user_id = ?`,
    [userId],
  );
  const byKey = Object.fromEntries(rows.map((r) => [r.model_key, r]));
  const [chosen] = await conn.query('SELECT slot, variant FROM pet_landmarks WHERE user_id = ?', [userId]);
  const picked = Object.fromEntries(chosen.map((r) => [r.slot, r.variant]));
  const options = {};
  const current = {};
  for (const [slot, variants] of Object.entries(slots)) {
    options[slot] = variants
      .map((key, i) => {
        const it = byKey[`${prefix}${slot}_${key}`];
        return { key, free: i === 0, owned: i === 0 || Number(it?.owned) > 0, itemId: it?.id ?? null, name: it?.name ?? null, price: it?.price ?? 0 };
      })
      .filter((v) => v.free || v.itemId); // mẫu chưa có vật phẩm trong CSDL thì không hiện
    const want = picked[slot];
    current[slot] = options[slot].some((v) => v.key === want && v.owned) ? want : variants[0];
  }
  return { current, options };
}

// Đổi mẫu công trình ở một chỗ: phải là mẫu miễn phí hoặc đã mua
export async function setLandmark(conn, userId, slot, variant) {
  const { options } = await landmarkState(conn, userId);
  const v = options[slot]?.find((x) => x.key === variant);
  if (!v) throw new ApiError(400, 'Mẫu công trình không tồn tại');
  if (!v.owned) throw new ApiError(403, `Bạn chưa mua "${v.name}". Mua bằng xu để dùng mẫu này`);
  await conn.query(
    'INSERT INTO pet_landmarks (user_id, slot, variant) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE variant = VALUES(variant)',
    [userId, slot, variant],
  );
}

// Sân thú cưng: số chỗ đặt và chậu đang đặt ở từng chỗ
export async function loadDecor(conn, userId) {
  const [rows] = await conn.query(
    `SELECT d.spot, i.id, i.name, i.model_key FROM pet_decors d JOIN items i ON i.id = d.item_id
      WHERE d.user_id = ? ORDER BY d.spot`,
    [userId],
  );
  const lm = await landmarkState(conn, userId);
  return {
    spots: config.pet.decor.spots,
    theme: await currentYardTheme(conn, userId), // phong cảnh sân đang dùng
    themes: await yardThemes(conn, userId), // [{ key, free, owned, itemId, name, price }]
    landmarks: lm.current, // { house, well, fountain }: mẫu đang dùng
    landmarkOptions: lm.options, // { house: [{ key, free, owned, itemId, name, price }], ... }
    shop: await listForSale(conn, userId, 'decor'), // đồ trang trí sân bán trong khay Trang trí (đèn, ghế...)
    placed: rows
      .filter((r) => r.spot < config.pet.decor.spots)
      .map((r) => ({ spot: r.spot, item: { id: r.id, name: r.name, modelKey: r.model_key, seedKey: seedKeyOf(r.model_key) } })),
  };
}

// Đặt chậu itemId vào chỗ `spot` (chỗ đang có chậu khác thì chậu cũ về kho); itemId null = cất chậu ở chỗ đó.
// Trả tên chậu bị thay ra (nếu có) để giao diện báo lại.
export async function placeDecor(conn, userId, spot, itemId) {
  if (spot >= config.pet.decor.spots) throw new ApiError(400, 'Chỗ đặt không hợp lệ');
  const item = itemId == null ? null : await findItem(conn, itemId, 'decor');

  const [[current]] = await conn.query(
    'SELECT d.item_id, i.name FROM pet_decors d JOIN items i ON i.id = d.item_id WHERE d.user_id = ? AND d.spot = ? FOR UPDATE',
    [userId, spot],
  );
  if (item && current?.item_id === item.id) return null; // đặt lại đúng chậu đang có: không đổi gì
  if (!item && !current) return null;

  if (item && !(await takeFromInventory(conn, userId, item.id, 1))) {
    throw new ApiError(400, item.is_active ? `Bạn chưa có "${item.name}". Ghé cửa hàng để mua bằng xu` : `Bạn chưa có "${item.name}". Thu hoạch cây ở Khu vườn để nhận chậu hoa`);
  }
  if (current) {
    await addToInventory(conn, userId, current.item_id, 1);
    await conn.query('DELETE FROM pet_decors WHERE user_id = ? AND spot = ?', [userId, spot]);
  }
  if (item) await conn.query('INSERT INTO pet_decors (user_id, spot, item_id) VALUES (?, ?, ?)', [userId, spot, item.id]);
  return current?.name ?? null;
}
