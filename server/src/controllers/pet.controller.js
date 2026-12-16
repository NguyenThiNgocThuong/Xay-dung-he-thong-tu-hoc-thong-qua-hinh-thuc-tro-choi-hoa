/**
 * TẬP TIN: controllers/pet.controller.js – API thú cưng (/api/pet).
 * VAI TRÒ: lớp mỏng: kiểm tra dữ liệu -> mở transaction -> gọi pet.service / claimPetMilestone -> trả pet mới nhất.
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import { parseId, validate } from '../utils/validate.js';
import { claimPetMilestone } from '../services/gamification.service.js';
import { carryPet, equipAccessory, feedPet, loadPet, renamePet } from '../services/pet.service.js';
import { placeDecor, setLandmark, setYardTheme } from '../services/decor.service.js';
import ApiError from '../utils/ApiError.js';
import { getProfile } from '../services/user.service.js';

// GET /api/pet - bé đang mang theo (độ no, tâm trạng, cấp tính tại thời điểm gọi) kèm bộ sưu tập
export async function getPet(req, res) {
  res.json({ pet: await loadPet(pool, req.user.id) });
}

// PATCH /api/pet { name?, species? } - species: mang theo bé loài đó (phải đã mở khóa; chưa nuôi thì nhận một quả trứng),
// name: đổi tên bé đang mang theo (sau khi đổi bé nếu gửi cả hai)
export async function patchPet(req, res) {
  const data = validate(req.body, {
    name: { type: 'string', label: 'Tên thú cưng', min: 1, max: config.pet.maxNameLength },
    species: { type: 'enum', label: 'Thú cưng', values: config.pet.species.map((s) => s.id) },
  });
  if (data.name === undefined && data.species === undefined) throw new ApiError(400, 'Không có thông tin nào để cập nhật');
  const pet = await withTransaction(async (conn) => {
    if (data.species !== undefined) await carryPet(conn, req.user.id, data.species);
    if (data.name !== undefined) await renamePet(conn, req.user.id, data.name);
    return loadPet(conn, req.user.id);
  });
  res.json({ pet });
}

// POST /api/pet/feed { itemId, petId? } - cho ăn bằng một món thức ăn trong kho đồ; petId: bé trong bộ sưu tập
// (bỏ trống là bé đang mang theo)
export async function feed(req, res) {
  const { itemId, petId } = validate(req.body, {
    itemId: { type: 'int', label: 'Thức ăn', required: true, min: 1 },
    petId: { type: 'int', label: 'Thú cưng', min: 1, nullable: true },
  });
  const result = await withTransaction(async (conn) => ({
    ...(await feedPet(conn, req.user.id, itemId, petId ?? null)),
    pet: await loadPet(conn, req.user.id),
  }));
  res.json(result);
}

// POST /api/pet/equip { itemId | null, wear? } - đeo thêm phụ kiện đang sở hữu (mỗi chỗ đeo một món, món cùng chỗ
// tự tháo ra, trả trong `replaced`); wear = false để tháo riêng món đó; itemId null để tháo hết
export async function equip(req, res) {
  const { itemId, wear } = validate(req.body, {
    itemId: { type: 'int', label: 'Phụ kiện', min: 1, nullable: true },
    wear: { type: 'bool', label: 'Đeo' },
  });
  const result = await withTransaction(async (conn) => {
    const replaced = await equipAccessory(conn, req.user.id, itemId ?? null, wear ?? true);
    return { replaced, pet: await loadPet(conn, req.user.id) };
  });
  res.json(result);
}

// POST /api/pet/milestones/:level/claim - nhận quà mốc cấp thú cưng
export async function claimMilestone(req, res) {
  const level = parseId(req.params.level);
  const result = await withTransaction(async (conn) => ({
    ...(await claimPetMilestone(conn, req.user.id, level)),
    pet: await loadPet(conn, req.user.id),
  }));
  res.json({ ...result, user: await getProfile(req.user.id) });
}

// PUT /api/pet/decor/:spot { itemId | null } - đặt chậu hoa trong kho vào chỗ :spot trên sân (chậu cũ ở chỗ đó về kho);
// itemId null để cất chậu. Trả `replaced` (tên chậu bị thay ra) và pet mới (kèm decor)
export async function setDecor(req, res) {
  const spot = Number(req.params.spot);
  if (!Number.isInteger(spot) || spot < 0) throw new ApiError(400, 'Chỗ đặt không hợp lệ');
  const { itemId } = validate(req.body, { itemId: { type: 'int', label: 'Chậu hoa', min: 1, nullable: true } });
  const result = await withTransaction(async (conn) => {
    const replaced = await placeDecor(conn, req.user.id, spot, itemId ?? null);
    return { replaced, pet: await loadPet(conn, req.user.id) };
  });
  res.json(result);
}

// PUT /api/pet/theme { theme } - đổi phong cảnh sân (phải miễn phí hoặc đã mua ở cửa hàng); trả pet mới (decor.theme)
export async function changeTheme(req, res) {
  const { theme } = validate(req.body, { theme: { type: 'enum', label: 'Phong cảnh', required: true, values: config.pet.yard.themes } });
  const pet = await withTransaction(async (conn) => {
    await setYardTheme(conn, req.user.id, theme);
    return loadPet(conn, req.user.id);
  });
  res.json({ pet });
}

// PUT /api/pet/landmark/:slot { variant } - đổi mẫu nhà / giếng / đài nước trên sân (miễn phí hoặc đã mua); trả pet mới
export async function changeLandmark(req, res) {
  const slot = req.params.slot;
  const variants = config.pet.landmarks.slots[slot];
  if (!variants) throw new ApiError(400, 'Chỗ công trình không hợp lệ');
  const { variant } = validate(req.body, { variant: { type: 'enum', label: 'Mẫu công trình', required: true, values: variants } });
  const pet = await withTransaction(async (conn) => {
    await setLandmark(conn, req.user.id, slot, variant);
    return loadPet(conn, req.user.id);
  });
  res.json({ pet });
}
