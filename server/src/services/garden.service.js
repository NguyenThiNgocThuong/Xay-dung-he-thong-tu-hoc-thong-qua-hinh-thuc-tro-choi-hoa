/**
 * TẬP TIN: services/garden.service.js – nghiệp vụ khu vườn.
 * VAI TRÒ: đọc khu vườn, gieo hạt (một/hàng loạt), dời, nhổ cây; quản lý bình nước và tưới cây.
 * HOẠT ĐỘNG: giai đoạn và tình trạng khát/héo tính lúc đọc bằng plantStateNow (rules.js); lần tưới kế tiếp mới ghi
 *   lại CSDL. Học xong phiên/nhiệm vụ/mục tiêu -> addWater; người chơi tự tưới -> waterPlants (1 giọt/cây) -> cây lớn.
 *   checkSlot bảo đảm server từ chối ô chưa mở khóa theo cấp.
 * ĐƯỢC GỌI TỪ: garden.controller và gamification.service (addWater, PLANT_SELECT, stateOf).
 */
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { checkDecorPlace, checkSlot, decorCells, decorFootprint, gardenSizeForLevel, plantStageFor, plantStateNow } from '../utils/rules.js';
import { addToInventory, findItem, listForSale, listInventory, takeFromInventory } from './item.service.js';

// Cây kèm hạt giống (tên, giá hạt dùng khi thu hoạch)
export const PLANT_SELECT = `SELECT p.*, i.model_key, i.name AS item_name, i.price AS item_price
  FROM plants p
  JOIN items i ON i.id = p.seed_item_id`;

// Trạng thái hiện tại của một dòng plants (giai đoạn, độ ẩm, khát/héo)
export function stateOf(p, now = new Date()) {
  return plantStateNow({ watered: p.watered_sessions, lastWateredAt: p.last_watered_at, plantedAt: p.planted_at }, now);
}

// Giai đoạn và héo/khỏe tính tại thời điểm đọc (xem plantStateNow), không phải giá trị cột đã lưu
function toPlant(p, now = new Date()) {
  const state = stateOf(p, now);
  return {
    id: p.id,
    itemId: p.seed_item_id,
    kind: p.model_key,
    name: p.item_name,
    zone: p.zone,
    x: p.slot_x,
    y: p.slot_y,
    stage: state.stage,
    watered: state.watered,
    moist: state.moist,
    thirsty: state.thirsty,
    withered: state.withered,
    dead: state.dead,
    daysToDeath: state.daysToDeath,
    idleDays: state.idleDays,
    nextStage: state.nextStage,
    toNext: state.toNext,
    harvests: p.harvests ?? 0,
    seedPrice: p.item_price,
    plantedAt: p.planted_at,
    lastWateredAt: p.last_watered_at,
  };
}

// Phong cảnh đang dùng; phong cảnh đã bị gỡ khỏi config thì về mặc định
async function currentTheme(conn, userId) {
  const [[u]] = await conn.query('SELECT garden_theme FROM users WHERE id = ?', [userId]);
  return config.gardenDecor.themes.includes(u?.garden_theme) ? u.garden_theme : config.gardenDecor.defaultTheme;
}

const userLevel = async (conn, userId) => {
  const [[user]] = await conn.query('SELECT level_id FROM users WHERE id = ?', [userId]);
  return user.level_id; // levels.id trùng số cấp (Cấp 1 có id 1...)
};

// ---------- Công trình trang trí và phong cảnh ----------
const DECOR_SELECT = `SELECT d.*, i.model_key, i.name FROM garden_decors d JOIN items i ON i.id = d.item_id`;
const cellKey = (zone, x, y) => `${zone}:${x}-${y}`;

const toDecor = (d) => {
  const [w, h] = decorFootprint(d.model_key);
  return { id: d.id, itemId: d.item_id, name: d.name, modelKey: d.model_key, zone: d.zone, x: d.slot_x, y: d.slot_y, w, h };
};

// Các ô đang bị chiếm (cây và mọi ô công trình phủ lên), trừ cây/công trình đang được dời. Khóa dòng để hai yêu cầu
// cùng lúc không đặt chồng lên nhau.
async function takenCells(conn, userId, { exceptPlant = null, exceptDecor = null } = {}) {
  const [plants] = await conn.query('SELECT id, zone, slot_x, slot_y FROM plants WHERE user_id = ? FOR UPDATE', [userId]);
  const [decors] = await conn.query(`${DECOR_SELECT} WHERE d.user_id = ? FOR UPDATE`, [userId]);
  const taken = new Set();
  plants.filter((p) => p.id !== exceptPlant).forEach((p) => taken.add(cellKey(p.zone, p.slot_x, p.slot_y)));
  decors
    .filter((d) => d.id !== exceptDecor)
    .forEach((d) => decorCells(d.model_key, d.slot_x, d.slot_y).forEach(([x, y]) => taken.add(cellKey(d.zone, x, y))));
  return taken;
}

// Đặt công trình trong kho đồ lên ô (zone, x, y) là góc trên trái của nó; mọi ô nó phủ phải đã mở khóa và còn trống
export async function placeGardenDecor(conn, userId, { itemId, zone, x, y }) {
  const item = await findItem(conn, itemId, 'garden_decor');
  const reason = checkDecorPlace(await userLevel(conn, userId), zone, item.model_key, x, y, await takenCells(conn, userId));
  if (reason) throw new ApiError(400, reason);
  if (!(await takeFromInventory(conn, userId, item.id))) throw new ApiError(400, `Bạn chưa có "${item.name}", ghé cửa hàng để mua`);
  await conn.query('INSERT INTO garden_decors (user_id, item_id, zone, slot_x, slot_y) VALUES (?, ?, ?, ?, ?)', [userId, item.id, zone, x, y]);
  return item.name;
}

// Dời công trình sang chỗ khác (kể cả khu mở rộng)
export async function moveGardenDecor(conn, userId, decorId, { zone, x, y }) {
  const [[d]] = await conn.query(`${DECOR_SELECT} WHERE d.id = ? AND d.user_id = ? FOR UPDATE`, [decorId, userId]);
  if (!d) throw new ApiError(404, 'Không tìm thấy công trình');
  const reason = checkDecorPlace(await userLevel(conn, userId), zone, d.model_key, x, y, await takenCells(conn, userId, { exceptDecor: d.id }));
  if (reason) throw new ApiError(400, reason);
  await conn.query('UPDATE garden_decors SET zone = ?, slot_x = ?, slot_y = ? WHERE id = ?', [zone, x, y, d.id]);
}

// Cất công trình: gỡ khỏi vườn và trả lại kho đồ (không mất xu đã mua)
export async function removeGardenDecor(conn, userId, decorId) {
  const [[d]] = await conn.query(`${DECOR_SELECT} WHERE d.id = ? AND d.user_id = ? FOR UPDATE`, [decorId, userId]);
  if (!d) throw new ApiError(404, 'Không tìm thấy công trình');
  await conn.query('DELETE FROM garden_decors WHERE id = ?', [d.id]);
  await addToInventory(conn, userId, d.item_id, 1);
  return d.name;
}

// Phong cảnh: danh sách kèm giá, đã có chưa (phong cảnh mặc định miễn phí, các phong cảnh khác là vật phẩm garden_theme)
// Dùng chung cho phong cảnh sân thú cưng (category pet_theme, config.pet.yard)
export async function themesFor(conn, userId, { themes, defaultTheme, themePrefix }, category) {
  const [rows] = await conn.query(
    `SELECT i.id, i.name, i.price, i.model_key, COALESCE(inv.quantity, 0) AS owned
       FROM items i JOIN item_categories c ON c.id = i.category_id AND c.code = ?
       LEFT JOIN inventories inv ON inv.item_id = i.id AND inv.user_id = ?`,
    [category, userId],
  );
  const byKey = Object.fromEntries(rows.map((r) => [r.model_key, r]));
  return themes.map((key) => {
    const it = byKey[themePrefix + key];
    return { key, free: key === defaultTheme, owned: key === defaultTheme || Number(it?.owned) > 0, itemId: it?.id ?? null, name: it?.name ?? null, price: it?.price ?? 0 };
  }).filter((t) => t.free || t.itemId); // phong cảnh chưa có vật phẩm trong CSDL thì không hiện
}

const themesOf = (conn, userId) => themesFor(conn, userId, config.gardenDecor, 'garden_theme');

// Đổi phong cảnh đang dùng: phải là phong cảnh miễn phí hoặc đã mua
export async function setGardenTheme(conn, userId, theme) {
  const t = (await themesOf(conn, userId)).find((x) => x.key === theme);
  if (!t) throw new ApiError(400, 'Phong cảnh không tồn tại');
  if (!t.owned) throw new ApiError(403, `Bạn chưa mua "${t.name}". Ghé cửa hàng để mua bằng xu`);
  await conn.query('UPDATE users SET garden_theme = ? WHERE id = ?', [theme, userId]);
}

// Khu vườn: vùng đang mở theo cấp, các khu mở rộng, cây đã trồng và túi hạt giống
export async function loadGarden(conn, userId) {
  const level = await userLevel(conn, userId);
  const [rows] = await conn.query(`${PLANT_SELECT} WHERE p.user_id = ? ORDER BY p.id`, [userId]);
  // Cập nhật cột status cho cây đã héo để CSDL phản ánh đúng; lần tưới kế tiếp sẽ đặt lại growing
  const now = new Date();
  const dried = rows.filter((p) => p.status === 'growing' && stateOf(p, now).withered).map((p) => p.id);
  if (dried.length) await conn.query("UPDATE plants SET status = 'withered' WHERE id IN (?)", [dried]);

  const { cols, rows: gridRows } = gardenSizeForLevel(level);
  return {
    level,
    water: await waterOf(conn, userId),
    size: { cols, rows: gridRows },
    zones: config.plant.zones.map((z) => ({ ...z, unlocked: level >= z.level })),
    plants: rows.map((p) => toPlant(p, now)),
    seeds: await listInventory(conn, userId, 'seed'),
    decors: (await conn.query(`${DECOR_SELECT} WHERE d.user_id = ? ORDER BY d.id`, [userId]))[0].map(toDecor),
    decorItems: await listInventory(conn, userId, 'garden_decor'), // công trình trong kho, chưa đặt
    decorShop: await listForSale(conn, userId, 'garden_decor'), // công trình bán trong khay Trang trí
    theme: await currentTheme(conn, userId),
    themes: await themesOf(conn, userId),
  };
}

// Gieo một hạt từ túi đồ vào ô trống đã mở khóa
export async function plantSeed(conn, userId, { itemId, zone, x, y }) {
  const reason = checkSlot(await userLevel(conn, userId), zone, x, y);
  if (reason) throw new ApiError(400, reason);
  const item = await findItem(conn, itemId, 'seed');

  if ((await takenCells(conn, userId)).has(cellKey(zone, x, y))) throw new ApiError(409, 'Ô này đã có cây hoặc công trình');
  if (!(await takeFromInventory(conn, userId, item.id))) throw new ApiError(400, `Bạn đã hết "${item.name}"`);

  const [result] = await conn.query(
    'INSERT INTO plants (user_id, seed_item_id, zone, slot_x, slot_y) VALUES (?, ?, ?, ?, ?)',
    [userId, item.id, zone, x, y],
  );
  const [[row]] = await conn.query(`${PLANT_SELECT} WHERE p.id = ?`, [result.insertId]);
  return toPlant(row);
}

// Gieo hàng loạt một loại hạt vào nhiều ô trong một transaction. Số ô được gieo cắt theo số hạt đang có nên không bao giờ
// trừ hạt mà không tạo cây; ô không hợp lệ (chưa mở, đã có cây, trùng lặp) bị bỏ qua.
// Trả về { planted: [plant], skipped: số ô bỏ qua, limited: bị giới hạn bởi số hạt }
export async function plantMany(conn, userId, { itemId, slots }) {
  const item = await findItem(conn, itemId, 'seed');
  const level = await userLevel(conn, userId);
  const [[inv]] = await conn.query('SELECT COALESCE((SELECT quantity FROM inventories WHERE user_id = ? AND item_id = ? FOR UPDATE), 0) AS seeds', [
    userId,
    item.id,
  ]);
  const cap = Number(inv.seeds);
  if (cap <= 0) throw new ApiError(400, `Bạn đã hết "${item.name}"`);

  const used = await takenCells(conn, userId); // ô có cây hoặc công trình
  const planted = [];
  let skipped = 0;
  let limited = false;
  for (const { zone, x, y } of slots) {
    const key = `${zone}:${x}-${y}`;
    if (used.has(key) || checkSlot(level, zone, x, y)) {
      skipped += 1;
      continue;
    }
    if (planted.length >= cap) {
      limited = true;
      break;
    }
    used.add(key);
    planted.push(await plantSeed(conn, userId, { itemId: item.id, zone, x, y }));
  }
  if (planted.length === 0) throw new ApiError(400, 'Không có ô nào trồng được trong các ô đã chọn');
  return { planted, skipped, limited };
}

// Dời cây sang ô trống khác đã mở khóa, kể cả sang khu mở rộng; giữ nguyên giai đoạn, độ ẩm, số lần thu hoạch
export async function movePlant(conn, userId, plantId, { zone, x, y }) {
  const [[plant]] = await conn.query('SELECT * FROM plants WHERE id = ? AND user_id = ? FOR UPDATE', [plantId, userId]);
  if (!plant) throw new ApiError(404, 'Không tìm thấy cây');
  if (stateOf(plant).dead) throw new ApiError(400, 'Cây đã chết, chỉ dọn đi được thôi');
  if (plant.zone === zone && plant.slot_x === x && plant.slot_y === y) return;
  const reason = checkSlot(await userLevel(conn, userId), zone, x, y);
  if (reason) throw new ApiError(400, reason);
  if ((await takenCells(conn, userId, { exceptPlant: plant.id })).has(cellKey(zone, x, y))) throw new ApiError(409, 'Ô này đã có cây hoặc công trình');
  await conn.query('UPDATE plants SET zone = ?, slot_x = ?, slot_y = ? WHERE id = ?', [zone, x, y, plantId]);
}

// Nhổ cây (thường để dọn cây héo lấy chỗ trồng cây mới); không hoàn lại hạt
export async function removePlant(conn, userId, plantId) {
  const [result] = await conn.query('DELETE FROM plants WHERE id = ? AND user_id = ?', [plantId, userId]);
  if (result.affectedRows === 0) throw new ApiError(404, 'Không tìm thấy cây');
}

// Bình nước của người dùng: { amount, capacity }
export async function waterOf(conn, userId) {
  const [[u]] = await conn.query('SELECT water FROM users WHERE id = ?', [userId]);
  return { amount: u.water, capacity: config.plant.water.capacity };
}

// Cộng nước vào bình (học xong phiên, xong nhiệm vụ/mục tiêu); bình đầy thì phần dư bị bỏ.
// Trả về { gained: số giọt thật sự vào bình, amount, capacity }
export async function addWater(conn, userId, drops) {
  const cap = config.plant.water.capacity;
  const [[u]] = await conn.query('SELECT water FROM users WHERE id = ? FOR UPDATE', [userId]);
  const gained = Math.max(0, Math.min(drops, cap - u.water));
  if (gained > 0) await conn.query('UPDATE users SET water = water + ? WHERE id = ?', [gained, userId]);
  return { gained, amount: u.water + gained, capacity: cap };
}

// Tưới cây bằng nước trong bình. plantId = một cây; bỏ trống = tưới mọi cây cần nước (ưu tiên cây héo, rồi cây khát).
// Cây đã chết thì không tưới được nữa. Cây còn ẩm (vừa tưới trong moistHours giờ) thì bỏ qua, không tốn nước. Mỗi cây tưới tốn water.perPlant giọt:
//  - cây đang héo: hồi lại (lần này không cộng sinh trưởng; phần thụt giai đoạn do bỏ bê được lưu lại)
//  - cây khỏe/khát: +1 lần tưới, có thể lên giai đoạn
// Hết nước giữa chừng thì dừng. Trả về { watered, revived, grown, skipped (còn ẩm), lacking (thiếu nước), water }
export async function waterPlants(conn, userId, { plantId = null } = {}) {
  const cost = config.plant.water.perPlant;
  const [plants] = await conn.query(
    `${PLANT_SELECT} WHERE p.user_id = ?${plantId ? ' AND p.id = ?' : ''} FOR UPDATE`,
    plantId ? [userId, plantId] : [userId],
  );
  if (plantId && plants.length === 0) throw new ApiError(404, 'Không tìm thấy cây');
  const [[user]] = await conn.query('SELECT water FROM users WHERE id = ? FOR UPDATE', [userId]);

  const now = new Date();
  const all = plants.map((p) => ({ p, s: stateOf(p, now) }));
  const states = all.filter(({ s }) => !s.dead);
  if (plantId && states.length === 0) throw new ApiError(400, 'Cây đã chết, không cứu được nữa. Hãy dọn đi để trồng cây mới');
  const rank = ({ s }) => (s.withered ? 0 : s.thirsty ? 1 : 2);
  const need = states.filter(({ s }) => !s.moist).sort((a, b) => rank(a) - rank(b) || b.s.idleDays - a.s.idleDays);
  const result = { watered: 0, revived: 0, grown: 0, skipped: states.length - need.length, lacking: 0 };
  if (plantId && need.length === 0) throw new ApiError(409, 'Cây vẫn còn ẩm, chưa cần tưới');
  if (need.length > 0 && user.water < cost) throw new ApiError(400, 'Bình hết nước rồi, học thêm một phiên để có nước tưới');

  let water = user.water;
  for (const { p, s } of need) {
    if (water < cost) {
      result.lacking += 1;
      continue;
    }
    water -= cost;
    const watered = s.withered ? s.watered : Math.min(s.watered + 1, 65535);
    const stage = plantStageFor(watered);
    if (s.withered) result.revived += 1;
    else if (stage !== s.stage) result.grown += 1;
    result.watered += 1;
    await conn.query(
      "UPDATE plants SET watered_sessions = ?, stage = ?, status = 'growing', last_watered_at = ? WHERE id = ?",
      [watered, stage, now, p.id],
    );
  }
  await conn.query('UPDATE users SET water = ? WHERE id = ?', [water, userId]);
  return { ...result, water: { amount: water, capacity: config.plant.water.capacity } };
}
