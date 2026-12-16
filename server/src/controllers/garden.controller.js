/**
 * TẬP TIN: controllers/garden.controller.js – API khu vườn (/api/garden).
 * VAI TRÒ: lớp mỏng: kiểm tra dữ liệu -> transaction -> gọi garden.service / harvestPlant, harvestAll -> trả vườn mới.
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import { parseId, validate } from '../utils/validate.js';
import ApiError from '../utils/ApiError.js';
import { harvestAll, harvestPlant } from '../services/gamification.service.js';
import { loadGarden, moveGardenDecor, movePlant, placeGardenDecor, plantMany, plantSeed, removeGardenDecor, removePlant, setGardenTheme, waterPlants } from '../services/garden.service.js';

const ZONE_RULE = () => ({ type: 'enum', label: 'Khu vực', values: [config.plant.mainZone, ...config.plant.zones.map((z) => z.id)] });
const MAX_BATCH = 120; // số ô tối đa mỗi lần gieo hàng loạt

// GET /api/garden - vùng đã mở, khu mở rộng, cây và túi hạt giống
export async function getGarden(req, res) {
  res.json({ garden: await loadGarden(pool, req.user.id) });
}

// POST /api/garden/plants { itemId, zone?, x, y } - gieo hạt vào ô trống đã mở khóa
export async function createPlant(req, res) {
  const data = validate(req.body, {
    itemId: { type: 'int', label: 'Hạt giống', required: true, min: 1 },
    zone: { type: 'enum', label: 'Khu vực', values: [config.plant.mainZone, ...config.plant.zones.map((z) => z.id)] },
    x: { type: 'int', label: 'Cột', required: true, min: 0, max: 255 },
    y: { type: 'int', label: 'Hàng', required: true, min: 0, max: 255 },
  });
  const result = await withTransaction(async (conn) => {
    const plant = await plantSeed(conn, req.user.id, { ...data, zone: data.zone ?? config.plant.mainZone });
    return { plant, garden: await loadGarden(conn, req.user.id) };
  });
  res.status(201).json(result);
}

// DELETE /api/garden/plants/:id - nhổ cây
export async function deletePlant(req, res) {
  await removePlant(pool, req.user.id, parseId(req.params.id));
  res.json({ garden: await loadGarden(pool, req.user.id) });
}

// POST /api/garden/water { plantId? } - tưới một cây, hoặc mọi cây cần nước khi không gửi plantId (tốn nước trong bình)
export async function water(req, res) {
  const data = validate(req.body ?? {}, { plantId: { type: 'int', label: 'Cây', min: 1 } });
  const result = await withTransaction(async (conn) => {
    const watered = await waterPlants(conn, req.user.id, { plantId: data.plantId ?? null });
    return { result: watered, garden: await loadGarden(conn, req.user.id) };
  });
  res.json(result);
}

// POST /api/garden/plants/:id/harvest - thu hoạch cây đã ra hoa, nhận xu
export async function harvest(req, res) {
  const id = parseId(req.params.id);
  const result = await withTransaction(async (conn) => {
    const harvested = await harvestPlant(conn, req.user.id, id);
    return { ...harvested, garden: await loadGarden(conn, req.user.id) };
  });
  res.json(result);
}

// POST /api/garden/harvest - thu hoạch tất cả cây đang ra hoa (không héo)
export async function harvestEverything(req, res) {
  const result = await withTransaction(async (conn) => ({
    ...(await harvestAll(conn, req.user.id)),
    garden: await loadGarden(conn, req.user.id),
  }));
  res.json(result);
}

// POST /api/garden/plants/batch { itemId, slots: [{ zone, x, y }] } - gieo hàng loạt một loại hạt
export async function createPlants(req, res) {
  const data = validate(req.body ?? {}, {
    itemId: { type: 'int', label: 'Hạt giống', required: true, min: 1 },
  });
  const raw = Array.isArray(req.body?.slots) ? req.body.slots : [];
  if (raw.length === 0 || raw.length > MAX_BATCH) throw new ApiError(400, `Chọn từ 1 đến ${MAX_BATCH} ô để gieo`);
  const slots = raw.map((sl) =>
    validate(sl ?? {}, {
      zone: ZONE_RULE(),
      x: { type: 'int', label: 'Cột', required: true, min: 0, max: 255 },
      y: { type: 'int', label: 'Hàng', required: true, min: 0, max: 255 },
    }),
  ).map((sl) => ({ ...sl, zone: sl.zone ?? config.plant.mainZone }));
  const result = await withTransaction(async (conn) => {
    const r = await plantMany(conn, req.user.id, { itemId: data.itemId, slots });
    return { planted: r.planted.length, skipped: r.skipped, limited: r.limited, garden: await loadGarden(conn, req.user.id) };
  });
  res.status(201).json(result);
}

// PUT /api/garden/plants/:id/move { zone, x, y } - dời cây (cùng chậu) sang ô trống khác
export async function move(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body ?? {}, {
    zone: ZONE_RULE(),
    x: { type: 'int', label: 'Cột', required: true, min: 0, max: 255 },
    y: { type: 'int', label: 'Hàng', required: true, min: 0, max: 255 },
  });
  const garden = await withTransaction(async (conn) => {
    await movePlant(conn, req.user.id, id, { ...data, zone: data.zone ?? config.plant.mainZone });
    return loadGarden(conn, req.user.id);
  });
  res.json({ garden });
}

// ---------- Công trình trang trí và phong cảnh ----------
const SLOT_RULES = () => ({
  zone: ZONE_RULE(),
  x: { type: 'int', label: 'Cột', required: true, min: 0, max: 255 },
  y: { type: 'int', label: 'Hàng', required: true, min: 0, max: 255 },
});

// POST /api/garden/decors { itemId, zone?, x, y } - đặt công trình trong kho lên ô (x, y là ô góc trên trái)
export async function createDecor(req, res) {
  const data = validate(req.body, { itemId: { type: 'int', label: 'Công trình', required: true, min: 1 }, ...SLOT_RULES() });
  const result = await withTransaction(async (conn) => {
    const name = await placeGardenDecor(conn, req.user.id, { ...data, zone: data.zone ?? config.plant.mainZone });
    return { name, garden: await loadGarden(conn, req.user.id) };
  });
  res.status(201).json(result);
}

// PUT /api/garden/decors/:id/move { zone?, x, y } - dời công trình
export async function moveDecor(req, res) {
  const id = parseId(req.params.id);
  const data = validate(req.body ?? {}, SLOT_RULES());
  const garden = await withTransaction(async (conn) => {
    await moveGardenDecor(conn, req.user.id, id, { ...data, zone: data.zone ?? config.plant.mainZone });
    return loadGarden(conn, req.user.id);
  });
  res.json({ garden });
}

// DELETE /api/garden/decors/:id - cất công trình về kho đồ
export async function deleteDecor(req, res) {
  const id = parseId(req.params.id);
  const result = await withTransaction(async (conn) => ({
    name: await removeGardenDecor(conn, req.user.id, id),
    garden: await loadGarden(conn, req.user.id),
  }));
  res.json(result);
}

// PUT /api/garden/theme { theme } - đổi phong cảnh (miễn phí hoặc đã mua)
export async function changeTheme(req, res) {
  const { theme } = validate(req.body, { theme: { type: 'enum', label: 'Phong cảnh', required: true, values: config.gardenDecor.themes } });
  const garden = await withTransaction(async (conn) => {
    await setGardenTheme(conn, req.user.id, theme);
    return loadGarden(conn, req.user.id);
  });
  res.json({ garden });
}
