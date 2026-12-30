/**
 * TẬP TIN: services/pet.service.js – nghiệp vụ thú cưng ảo.
 * VAI TRÒ: đọc trạng thái bé đang mang theo + bộ sưu tập, cho ăn, đeo/tháo phụ kiện, đổi bé, cho bé lớn sau phiên học.
 * HOẠT ĐỘNG: độ no/tâm trạng/cấp KHÔNG chạy nền mà tính lại mỗi lần đọc (satietyNow, petMood, petLevel trong
 *   rules.js) từ thời điểm lưu gần nhất; chỉ bé is_carried = 1 lớn lên khi người dùng học. Bé nào cũng đói dần,
 *   bé ở nhà đói chậm hơn và dừng ở mức sàn (homeSatietyNow); bé nào trong bộ sưu tập cũng cho ăn được.
 * ĐƯỢC GỌI TỪ: pet.controller (API /api/pet) và gamification.service (growPet trong finishSession, quà mốc).
 */
import { loadDecor } from './decor.service.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { accessoryFits, carriedSpecies, foodFits, slotsClash, dateString, petLevel, petMood, petStageForLevel, homeSatietyNow, satietyNow, speciesInfo, stageCanEat } from '../utils/rules.js';
import { findItem, ownedQuantity, takeFromInventory } from './item.service.js';

// Bộ sưu tập thú cưng: mỗi người tối đa một con mỗi loài (UNIQUE user_id + species), mỗi con có tên, phút học
// (cấp, giai đoạn), độ no, phụ kiện, quà mốc riêng. Đúng một con có is_carried = 1 (đang mang theo).
//
// pets.satiety là độ no tại thời điểm pets.last_fed_at; độ no hiện tại = giá trị đó trừ dần theo thời gian (không cần
// tác vụ chạy nền). Con đang mang theo đói theo luật thường; con ở nhà đói chậm hơn và không tụt dưới mức sàn.
// Mỗi lần đổi bé mang theo đều lưu lại độ no và dời mốc last_fed_at để hai luật không tính chồng lên nhau.
export const satietyOf = (pet, now = new Date()) =>
  (pet.is_carried ? satietyNow : homeSatietyNow)(pet.satiety, pet.last_fed_at ?? pet.created_at, now);

const defaultName = (species) => speciesInfo(species)?.defaultName ?? 'Bé Bông';

// Tạo một con mới (bắt đầu là trứng) của loài `species`
export async function createPet(conn, userId, species, carried) {
  await conn.query('INSERT IGNORE INTO pets (user_id, species, name, is_carried, last_fed_at) VALUES (?, ?, ?, ?, ?)', [
    userId,
    species,
    defaultName(species),
    carried ? 1 : 0,
    new Date(),
  ]);
}

// Con đang mang theo. Tài khoản cũ chưa có con nào thì tạo bù con mặc định; có con nhưng chưa con nào được
// mang theo thì mang con đầu tiên.
export async function ensurePet(conn, userId, { lock = false } = {}) {
  const sql = `SELECT * FROM pets WHERE user_id = ? AND is_carried = 1 LIMIT 1${lock ? ' FOR UPDATE' : ''}`;
  let [[pet]] = await conn.query(sql, [userId]);
  if (pet) return pet;
  const [[any]] = await conn.query('SELECT id FROM pets WHERE user_id = ? ORDER BY id LIMIT 1', [userId]);
  if (any) await conn.query('UPDATE pets SET is_carried = 1, last_fed_at = ? WHERE id = ?', [new Date(), any.id]);
  else await createPet(conn, userId, config.pet.defaultSpecies, true);
  [[pet]] = await conn.query(sql, [userId]);
  return pet;
}

async function userInfo(conn, userId) {
  const [[user]] = await conn.query('SELECT last_study_date, level_id FROM users WHERE id = ?', [userId]);
  return { lastStudyDate: user?.last_study_date ?? null, level: user?.level_id ?? 1 }; // levels.id trùng số cấp
}

// Quà mốc tính riêng từng con: rewards.source_id = pets.id * 1000 + cấp
export const milestoneSourceId = (petId, level) => petId * 1000 + level;

// Con đang mang theo trả về client (cấp, độ no, tâm trạng tính tại thời điểm đọc; phụ kiện, mốc quà của chính con đó)
// kèm bộ sưu tập: loài nào đã mở khóa, đã nhận nuôi chưa (tên, cấp, giai đoạn), con nào đang mang theo
export async function loadPet(conn, userId) {
  const pet = await ensurePet(conn, userId);
  const user = await userInfo(conn, userId);
  const satiety = satietyOf(pet);
  const mood = petMood({ satiety, lastStudyDate: user.lastStudyDate, createdDate: String(pet.created_at).slice(0, 10) });
  const { level, percent } = petLevel(pet.growth_points);
  const stage = petStageForLevel(level);
  // Lưu lại tâm trạng/giai đoạn để CSDL phản ánh đúng; độ no thì không lưu vì mốc thời gian sẽ bị dời
  if (mood !== pet.mood || stage !== pet.stage) {
    await conn.query('UPDATE pets SET mood = ?, stage = ? WHERE id = ?', [mood, stage, pet.id]);
  }

  const [worn] = await conn.query(
    `SELECT i.id, i.name, i.model_key FROM pet_items pi JOIN items i ON i.id = pi.item_id
      WHERE pi.pet_id = ? AND pi.in_use = 1 ORDER BY i.id`,
    [pet.id],
  );
  const [claimed] = await conn.query(
    "SELECT source_id FROM rewards WHERE user_id = ? AND source_type = 'pet_milestone' AND source_id BETWEEN ? AND ?",
    [userId, milestoneSourceId(pet.id, 0), milestoneSourceId(pet.id, 999)],
  );
  const claimedLevels = new Set(claimed.map((r) => r.source_id - milestoneSourceId(pet.id, 0)));

  const [owned] = await conn.query(
    'SELECT id, species, name, growth_points, satiety, last_fed_at, created_at, is_carried FROM pets WHERE user_id = ?',
    [userId],
  );
  const ownedBySpecies = Object.fromEntries(owned.map((p) => [p.species, p]));

  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    // Dữ liệu cũ mang con chưa đủ cấp mở khóa thì vẫn hiển thị con đó, nhưng kỹ năng theo bé mặc định
    perk: carriedSpecies(pet.species, user.level).perk,
    collection: config.pet.species.map((s) => {
      const own = ownedBySpecies[s.id];
      const ownLevel = own ? petLevel(own.growth_points).level : null;
      return {
        id: s.id,
        unlockLevel: s.unlockLevel,
        perk: s.perk,
        unlocked: user.level >= s.unlockLevel,
        carried: s.id === pet.species,
        defaultName: s.defaultName,
        unfitAccessories: s.unfitAccessories ?? [],
        unfitReason: s.unfitReason ?? null,
        // null nếu chưa nhận nuôi (mang theo lần đầu thì bắt đầu từ trứng với tên mặc định)
        pet: own && {
          id: own.id,
          name: own.name,
          level: ownLevel,
          stage: petStageForLevel(ownLevel),
          totalMinutes: own.growth_points,
          satiety: satietyOf(own),
        },
      };
    }),
    stage,
    level,
    levelPercent: percent,
    totalMinutes: pet.growth_points,
    satiety,
    maxSatiety: config.pet.maxSatiety,
    mood,
    lastFedAt: pet.last_fed_at,
    // các món đang đeo (mỗi chỗ một món); món đeo từ trước khi có luật hợp dáng mà nay không hợp thì coi như chưa đeo
    accessories: worn
      .filter((a) => accessoryFits(pet.species, a.model_key))
      .map((a) => ({ id: a.id, name: a.name, modelKey: a.model_key })),
    decor: await loadDecor(conn, userId), // chậu hoa trang trí đang đặt trên sân
    milestones: config.pet.milestones.map((m) => ({
      level: m.level,
      reward: m.reward,
      reached: level >= m.level,
      claimed: claimedLevels.has(m.level),
    })),
  };
}

// Đổi tên con đang mang theo
export async function renamePet(conn, userId, name) {
  const pet = await ensurePet(conn, userId);
  await conn.query('UPDATE pets SET name = ? WHERE id = ?', [name, pet.id]);
}

// Mang theo con của loài `species` (phải đã mở khóa theo cấp người dùng). Chưa nuôi loài đó thì nhận nuôi một
// quả trứng mới. Đổi bé thì chốt độ no hiện tại của cả hai bé rồi dời mốc thời gian: từ đây bé cất về nhà đói theo
// luật ở nhà, bé được mang theo đói theo luật thường.
export async function carryPet(conn, userId, species) {
  const info = speciesInfo(species);
  if (!info) throw new ApiError(400, 'Không có bé thú cưng này');
  const { level } = await userInfo(conn, userId);
  if (level < info.unlockLevel) throw new ApiError(403, `Cần đạt cấp ${info.unlockLevel} để mở khóa bé này`);

  const current = await ensurePet(conn, userId, { lock: true });
  if (current.species === species) return;
  const now = new Date();
  await conn.query('UPDATE pets SET satiety = ?, last_fed_at = ?, is_carried = 0 WHERE id = ?', [satietyOf(current, now), now, current.id]);

  const [[next]] = await conn.query('SELECT * FROM pets WHERE user_id = ? AND species = ? FOR UPDATE', [userId, species]);
  if (next) {
    await conn.query('UPDATE pets SET satiety = ?, last_fed_at = ?, is_carried = 1 WHERE id = ?', [satietyOf(next, now), now, next.id]);
  } else await createPet(conn, userId, species, true);
}

// Tên gọi ngắn của loài cho thông báo
const SPECIES_NAME = { bunny: 'Thỏ', dog: 'Cún', hamster: 'Hamster', cat: 'Mèo' };

// Cho ăn một bé trong bộ sưu tập (petId; bỏ trống là bé đang mang theo): dùng một món trong kho, cộng độ no theo
// items.effect_value (không vượt mức tối đa)
export async function feedPet(conn, userId, itemId, petId = null) {
  const item = await findItem(conn, itemId, 'food');
  let pet;
  if (petId) {
    [[pet]] = await conn.query('SELECT * FROM pets WHERE id = ? AND user_id = ? FOR UPDATE', [petId, userId]);
    if (!pet) throw new ApiError(404, 'Không tìm thấy bé thú cưng này');
  } else pet = await ensurePet(conn, userId, { lock: true });
  if (!foodFits(pet.species, item.model_key)) {
    const owner = SPECIES_NAME[config.pet.speciesFood[item.model_key]] ?? 'bé khác';
    throw new ApiError(400, `${item.name} là món riêng của ${owner}, bé này không ăn được`);
  }
  if (!stageCanEat(petStageForLevel(petLevel(pet.growth_points).level), item.model_key)) {
    throw new ApiError(400, `${pet.name} còn non, chỉ uống được sữa. Đợi bé lên cấp ${config.pet.stageMinLevel.teen} rồi cho ăn ${item.name} nhé`);
  }
  const now = new Date();
  const current = satietyOf(pet, now);
  if (current >= config.pet.maxSatiety) throw new ApiError(409, `${pet.name} đã no căng rồi (${current}/${config.pet.maxSatiety}), đợi bé đói bớt rồi cho ăn nhé`);
  if (!(await takeFromInventory(conn, userId, item.id))) {
    throw new ApiError(400, `Bạn chưa có "${item.name}", hãy mua ở cửa hàng`);
  }
  const satiety = Math.min(config.pet.maxSatiety, current + item.effect_value);
  await conn.query('UPDATE pets SET satiety = ?, last_fed_at = ? WHERE id = ?', [satiety, now, pet.id]);
  return { gained: satiety - current, item: item.name, petId: pet.id, petName: pet.name, carried: Boolean(pet.is_carried) };
}

// Trang bị phụ kiện cho con đang mang theo (bảng pet_items = quan hệ Trang bị, riêng từng con).
// Phụ kiện thuộc kho đồ chung nên con nào cũng đeo được; mỗi con mỗi lúc đeo một phụ kiện; itemId = null để tháo.
// Đeo/tháo phụ kiện cho bé đang mang theo. itemId null: tháo hết; wear = false: tháo riêng món đó;
// wear = true: đeo thêm, tự tháo món đang chiếm cùng chỗ (slotsClash). Trả về các món vừa bị thay ra.
export async function equipAccessory(conn, userId, itemId, wear = true) {
  const pet = await ensurePet(conn, userId, { lock: true });
  if (!itemId) {
    await conn.query('UPDATE pet_items SET in_use = 0 WHERE pet_id = ?', [pet.id]);
    return [];
  }
  if (!wear) {
    await conn.query('UPDATE pet_items SET in_use = 0 WHERE pet_id = ? AND item_id = ?', [pet.id, itemId]);
    return [];
  }
  const item = await findItem(conn, itemId, 'accessory');
  if ((await ownedQuantity(conn, userId, item.id)) === 0) throw new ApiError(400, 'Bạn chưa sở hữu phụ kiện này');
  if (!accessoryFits(pet.species, item.model_key)) {
    throw new ApiError(400, `${item.name} không hợp với bé này. ${speciesInfo(pet.species)?.unfitReason ?? ''}`.trim());
  }
  const [worn] = await conn.query(
    'SELECT i.id, i.name, i.model_key FROM pet_items pi JOIN items i ON i.id = pi.item_id WHERE pi.pet_id = ? AND pi.in_use = 1',
    [pet.id],
  );
  const replaced = worn.filter((w) => w.id !== item.id && slotsClash(w.model_key, item.model_key));
  if (replaced.length) {
    await conn.query('UPDATE pet_items SET in_use = 0 WHERE pet_id = ? AND item_id IN (?)', [pet.id, replaced.map((w) => w.id)]);
  }
  await conn.query(
    'INSERT INTO pet_items (pet_id, item_id, in_use) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE in_use = 1',
    [pet.id, item.id],
  );
  return replaced.map((w) => w.name);
}

// Sau mỗi phiên học hợp lệ: con đang mang theo lớn thêm theo số phút và được cộng độ no. Trả về cấp để báo lên cấp.
// milestones: số mốc 25 phút vừa đạt (session.milestoneMinutes), mỗi mốc cộng một lần độ no
export async function growPet(conn, userId, minutes, milestones = 0) {
  const [[pet]] = await conn.query('SELECT * FROM pets WHERE user_id = ? AND is_carried = 1 FOR UPDATE', [userId]);
  if (!pet) return null;
  const now = new Date();
  const before = petLevel(pet.growth_points).level;
  const growth = pet.growth_points + minutes;
  const { level } = petLevel(growth);
  const satiety = Math.min(config.pet.maxSatiety, satietyOf(pet, now) + config.pet.satietyPerMilestone * milestones);
  const today = dateString(now);
  const mood = petMood({ satiety, lastStudyDate: today, createdDate: String(pet.created_at).slice(0, 10), today });
  await conn.query(
    'UPDATE pets SET growth_points = ?, satiety = ?, last_fed_at = ?, stage = ?, mood = ? WHERE id = ?',
    [growth, satiety, now, petStageForLevel(level), mood, pet.id],
  );
  return { name: pet.name, species: pet.species, level, levelUp: level > before, satiety };
}
