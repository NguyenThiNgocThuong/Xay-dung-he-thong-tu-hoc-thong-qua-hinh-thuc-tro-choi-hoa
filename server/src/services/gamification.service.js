/**
 * TẬP TIN: services/gamification.service.js – nghiệp vụ trò chơi hóa (phần TRUNG TÂM của hệ thống).
 * VAI TRÒ: biến hành động học tập thành phần thưởng: phiên học, xong nhiệm vụ/mục tiêu -> XP, xu, cấp, chuỗi ngày,
 *   nước tưới, thú cưng lớn; cùng các giao dịch tốn/nhận xu: mua đồ, thu hoạch cây, nhận quà mốc thú cưng.
 * HOẠT ĐỘNG CHUNG: mọi hàm nhận `conn` của withTransaction; applyReward ghi bảng rewards bằng INSERT IGNORE nên mỗi
 *   nguồn thưởng (loại + mã nguồn) chỉ được thưởng một lần, rồi cộng XP/xu và tự lên cấp (thưởng xu theo levels).
 */
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import {
  carriedSpecies,//giống thú cưng đang mang theo
  chainBonusFor,//chuỗi phiên liên tiếp
  chainLength,//độ dai chuỗi
  sessionUnits,//số phiên chuẩn
  dateString,//ngày hiện tại YYYY-MM-DD
  deepFocusBonus,//mốc tập trung sâu
  goalEarnsReward,//mục tiêu đủ điều kiện nhận thưởng
  harvestCoins,// xu thu hoạch
  levelForXp,//cấp theo XP
  nextStreak,// chuỗi ngày tiếp theo
  petLevel,//cấp thú cưng theo điểm phát triển
  sessionMinutes,//số phút phiên
  sessionReward,//phần thưởng phiên học
  sessionWater,//nước tưới phiên học
} from '../utils/rules.js';
import { PLANT_SELECT, addWater, stateOf } from './garden.service.js';
import { addToInventory, ownedQuantity } from './item.service.js';
import { ensurePet, growPet, milestoneSourceId } from './pet.service.js';

// Mọi hàm nhận `conn` đang nằm trong một transaction: XP, xu, rewards và chuỗi ngày cùng thành công hoặc cùng hủy.

// Ghi một phần thưởng và cộng XP/xu cho người dùng. UNIQUE (user, loại nguồn, mã nguồn) chống thưởng trùng:
// nếu nguồn này đã thưởng rồi thì trả về null và không cộng gì. Tự xử lý lên cấp (thưởng xu theo cấp).
export async function applyReward(conn, userId, { type, sourceId, xp = 0, coins = 0, content = null }) {
  const [inserted] = await conn.query(
    'INSERT IGNORE INTO rewards (user_id, source_type, source_id, xp, coins, content) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, type, sourceId, xp, coins, content],
  );
  if (inserted.affectedRows === 0) return null;

  await conn.query('UPDATE users SET total_xp = total_xp + ?, coins = coins + ? WHERE id = ?', [xp, coins, userId]);

  const [[user]] = await conn.query('SELECT total_xp, level_id FROM users WHERE id = ?', [userId]);
  const [levels] = await conn.query('SELECT id, name, min_xp, bonus_coins FROM levels ORDER BY min_xp');
  const reached = levelForXp(levels, user.total_xp);

  const levelUps = [];
  let bonusCoins = 0;
  for (const level of levels) {
    if (level.id <= user.level_id || level.id > reached.id) continue;
    const [bonus] = await conn.query(
      'INSERT IGNORE INTO rewards (user_id, source_type, source_id, xp, coins, content) VALUES (?, ?, ?, 0, ?, ?)',
      [userId, 'level_up', level.id, level.bonus_coins, `Lên ${level.name}`],
    );
    if (bonus.affectedRows > 0) {
      bonusCoins += level.bonus_coins;
      levelUps.push({ id: level.id, name: level.name, bonusCoins: level.bonus_coins });
    }
  }
  if (reached.id > user.level_id) {
    await conn.query('UPDATE users SET level_id = ?, coins = coins + ? WHERE id = ?', [reached.id, bonusCoins, userId]);
  }

  return { xp, coins: coins + bonusCoins, levelUps };
}

// Gộp phần thưởng; water = số giọt nước vào bình tưới (không ghi bảng rewards, chỉ để báo cho người dùng)
const merge = (total, part) => {
  if (!part) return total;
  total.xp += part.xp;
  total.coins += part.coins;
  total.water += part.water ?? 0;
  total.levelUps.push(...part.levelUps);
  return total;
};

export const emptyReward = () => ({ xp: 0, coins: 0, water: 0, levelUps: [] });

// Thưởng nước kèm một phần thưởng vừa ghi (null = nguồn đã thưởng rồi thì không cho nước nữa)
async function withWater(conn, userId, reward, drops) {
  if (!reward) return null;
  const { gained } = await addWater(conn, userId, drops);
  return { ...reward, water: gained };
}

// Thưởng khi hoàn thành nhiệm vụ: +XP (config.xp.taskCompleted) và nước tưới; mỗi nhiệm vụ một lần
export async function rewardTaskDone(conn, userId, task) {
  const reward = await applyReward(conn, userId, {
    type: 'task',
    sourceId: task.id,
    xp: config.xp.taskCompleted,
    content: `Hoàn thành nhiệm vụ "${task.title}"`,
  });
  return withWater(conn, userId, reward, config.plant.water.taskDone);
}

// Thưởng khi hoàn thành mục tiêu: +XP (config.xp.goalCompleted) và nước tưới; mỗi mục tiêu một lần
export async function rewardGoalDone(conn, userId, goal) {
  const reward = await applyReward(conn, userId, {
    type: 'goal',
    sourceId: goal.id,
    xp: config.xp.goalCompleted,
    content: `Hoàn thành mục tiêu "${goal.title}"`,
  });
  return withWater(conn, userId, reward, config.plant.water.goalDone);
}

// Đánh dấu hoàn thành mục tiêu và thưởng (một lần cho mỗi mục tiêu nhờ UNIQUE của rewards). Chống ăn gian: chỉ thưởng
// khi mục tiêu có nhiệm vụ và mọi nhiệm vụ đã có phiên học hợp lệ (goalEarnsReward); không đạt thì vẫn đánh dấu xong
// nhưng trả lời nhắc lý do. Trả về câu nhắc (hoặc null).
export async function completeGoal(conn, userId, goal, reward) {
  await conn.query("UPDATE goals SET status = 'completed', completed_at = NOW() WHERE id = ?", [goal.id]);
  const [tasks] = await conn.query('SELECT done_pomodoros FROM tasks WHERE goal_id = ?', [goal.id]);
  if (!goalEarnsReward(tasks)) {
    return tasks.length === 0
      ? 'Mục tiêu đã đánh dấu xong nhưng không có thưởng: hãy thêm nhiệm vụ và học bằng Pomodoro để nhận thưởng.'
      : 'Mục tiêu đã đánh dấu xong nhưng không có thưởng vì còn nhiệm vụ chưa học phiên Pomodoro nào.';
  }
  merge(reward, await rewardGoalDone(conn, userId, goal));
  return null;
}

// Phiên học gắn nhiệm vụ: nhiệm vụ đủ số phiên dự kiến thì hệ thống tự đánh dấu xong (có thưởng nhiệm vụ);
// mọi nhiệm vụ của mục tiêu đã xong thì mục tiêu cũng tự hoàn thành. Trả { task, goal } vừa tự xong (hoặc null).
async function autoCompleteTask(conn, userId, taskId, reward) {
  const [[task]] = await conn.query('SELECT * FROM tasks WHERE id = ? FOR UPDATE', [taskId]);
  if (!task || task.status === 'done' || task.done_pomodoros < task.estimated_pomodoros) return null;
  await conn.query("UPDATE tasks SET status = 'done', completed_at = NOW() WHERE id = ?", [task.id]);
  merge(reward, await rewardTaskDone(conn, userId, task));

  const [[goal]] = await conn.query('SELECT * FROM goals WHERE id = ? FOR UPDATE', [task.goal_id]);
  const [[{ remaining }]] = await conn.query("SELECT COUNT(*) AS remaining FROM tasks WHERE goal_id = ? AND status = 'todo'", [goal.id]);
  let goalDone = null;
  if (remaining === 0 && goal.status === 'active') {
    await completeGoal(conn, userId, goal, reward);
    goalDone = { id: goal.id, title: goal.title };
  }
  return { task: { id: task.id, title: task.title }, goal: goalDone };
}

// Bắt đầu phiên học. Mỗi người chỉ có một phiên đang chạy; nhiệm vụ gắn vào (nếu có) phải của chính họ.
export async function startSession(conn, userId, { taskId, plannedMinutes }) {
  const [running] = await conn.query("SELECT id FROM study_sessions WHERE user_id = ? AND status = 'running'", [userId]);
  if (running.length > 0) throw new ApiError(409, 'Bạn đang có một phiên học chưa kết thúc', { sessionId: running[0].id });

  if (taskId) {
    const [tasks] = await conn.query(
      'SELECT t.id FROM tasks t JOIN goals g ON g.id = t.goal_id WHERE t.id = ? AND g.user_id = ?',
      [taskId, userId],
    );
    if (tasks.length === 0) throw new ApiError(404, 'Không tìm thấy nhiệm vụ');
  }

  const [result] = await conn.query(
    'INSERT INTO study_sessions (user_id, task_id, planned_minutes, started_at) VALUES (?, ?, ?, ?)',
    [userId, taskId || null, plannedMinutes, new Date()],
  );
  return result.insertId;
}

// Kết thúc phiên: server tự tính số phút từ giờ bắt đầu nên client không gian lận được.
// Dưới ngưỡng tối thiểu thì phiên bị hủy và không thưởng.
// scale: tốc độ thời gian ảo của tài khoản demo (config.demo), người dùng thật là 1
export async function finishSession(conn, userId, sessionId, scale = 1) {
  const [[session]] = await conn.query('SELECT * FROM study_sessions WHERE id = ? AND user_id = ? FOR UPDATE', [
    sessionId,
    userId,
  ]);
  if (!session) throw new ApiError(404, 'Không tìm thấy phiên học');
  if (session.status !== 'running') throw new ApiError(409, 'Phiên học đã kết thúc');

  const actual = sessionMinutes(session, new Date(), scale);
  if (actual < config.session.minValidMinutes) {
    await conn.query("UPDATE study_sessions SET status = 'cancelled', actual_minutes = ?, ended_at = ? WHERE id = ?", [
      actual,
      new Date(),
      sessionId,
    ]);
    return { counted: false, actualMinutes: actual, reward: emptyReward() };
  }

  await conn.query("UPDATE study_sessions SET status = 'completed', actual_minutes = ?, ended_at = ?, paused_at = NULL WHERE id = ?", [
    actual,
    new Date(),
    sessionId,
  ]);
  // Phiên dài: thưởng tập trung sâu (xu + nước) theo mốc cao nhất đạt được
  const deep = deepFocusBonus(actual);
  // Chuỗi phiên liên tiếp (chuyên cần): server tự đếm theo giờ bắt đầu/kết thúc, client không khai được
  const [previous] = await conn.query(
    "SELECT started_at, ended_at, actual_minutes FROM study_sessions WHERE user_id = ? AND status = 'completed' AND id < ? ORDER BY id DESC LIMIT 30",
    [userId, sessionId],
  );
  const units = sessionUnits(actual); // phiên dài = nhiều phiên chuẩn
  const chain = chainLength(session.started_at, previous, scale, units);
  const streakBonus = chainBonusFor(chain, units);

  const reward = emptyReward();

  const [[{ earned }]] = await conn.query(
    "SELECT COALESCE(SUM(xp), 0) AS earned FROM rewards WHERE user_id = ? AND source_type = 'session' AND DATE(created_at) = CURDATE()",
    [userId],
  );
  // Bé thú cưng đang mang theo đi cùng phiên học: kỹ năng của bé cộng thêm XP/xu hoặc thêm nước tưới
  const [[owner]] = await conn.query(
    'SELECT u.level_id, p.species FROM users u LEFT JOIN pets p ON p.user_id = u.id AND p.is_carried = 1 WHERE u.id = ?',
    [userId],
  );
  const companion = owner.species ? carriedSpecies(owner.species, owner.level_id) : null;
  const perk = companion?.perk ?? null;
  const base = sessionReward(actual, Number(earned), perk);
  const bonusNote = base.bonusXp > 0 ? ` (+${base.bonusXp} XP nhờ thú cưng)` : base.bonusCoins > 0 ? ` (+${base.bonusCoins} xu nhờ thú cưng)` : '';
  const deepNote = deep ? ` (+${deep.coins} xu ${deep.label.toLowerCase()})` : '';
  const chainNote = streakBonus
    ? ` (+${streakBonus.coins} xu chuyên cần, phiên liên tiếp thứ ${units > 1 ? `${chain - units + 1}-${chain}` : chain})`
    : '';
  merge(reward, await applyReward(conn, userId, {
    type: 'session',
    sourceId: sessionId,
    xp: base.xp,
    coins: base.coins + (deep?.coins ?? 0) + (streakBonus?.coins ?? 0),
    content: `Phiên học ${actual} phút${bonusNote}${deepNote}${chainNote}`,
  }));

  let autoCompleted = null; // nhiệm vụ (và mục tiêu) hệ thống tự đánh dấu xong vì đủ số phiên
  if (session.task_id) {
    await conn.query('UPDATE tasks SET done_pomodoros = LEAST(done_pomodoros + ?, 255) WHERE id = ?', [units, session.task_id]);
    autoCompleted = await autoCompleteTask(conn, userId, session.task_id, reward);
  }

  // Chuỗi ngày: chỉ tính một lần mỗi ngày; đạt mốc thì thưởng xu một lần
  const [[user]] = await conn.query(
    'SELECT current_streak, longest_streak, last_study_date FROM users WHERE id = ? FOR UPDATE',
    [userId],
  );
  const today = dateString();
  const streak = nextStreak({
    lastDate: user.last_study_date,
    today,
    current: user.current_streak,
    longest: user.longest_streak,
  });
  await conn.query('UPDATE users SET current_streak = ?, longest_streak = ?, last_study_date = ? WHERE id = ?', [
    streak.current,
    streak.longest,
    today,
    userId,
  ]);
  const milestoneCoins = config.coins.streakMilestones[streak.current];
  if (streak.changed && milestoneCoins) {
    merge(reward, await applyReward(conn, userId, {
      type: 'streak',
      sourceId: streak.current,
      coins: milestoneCoins,
      content: `Chuỗi ${streak.current} ngày học liên tục`,
    }));
  }

  // Thú cưng lớn thêm theo số phút học; bình tưới nhận nước theo số phút (thêm giọt nếu bé mang theo có kỹ năng tưới)
  const growth = perk?.type === 'petGrowthBonus' ? Math.round(actual * (1 + perk.percent / 100)) : actual;
  const pet = await growPet(conn, userId, growth, units);
  const extraWater = perk?.type === 'extraWater' ? perk.drops : 0;
  const water = await addWater(conn, userId, sessionWater(actual, extraWater) + (deep?.water ?? 0) + (streakBonus?.water ?? 0));
  reward.water += water.gained;

  return {
    counted: true,
    actualMinutes: actual,
    streak: streak.current,
    reward,
    pet,
    water, // { gained, amount, capacity }: bình tưới sau phiên
    deepFocus: deep, // mốc thưởng tập trung sâu đạt được ({ minutes, coins, water, label }) hoặc null
    chain, // vị trí phiên trong chuỗi phiên liên tiếp (1 = phiên đầu)
    chainBonus: streakBonus, // thưởng chuyên cần của phiên này ({ coins, water }) hoặc null
    units, // số phiên chuẩn của phiên này (50 phút = 2)
    autoCompleted, // { task: {id, title}, goal: {id, title} | null } khi nhiệm vụ đủ phiên được tự đánh dấu xong

    // Kỹ năng của bé mang theo đã giúp gì trong phiên này (để trang Pomodoro báo lại)
    companion: companion && {
      species: companion.id,
      perk,
      bonusXp: base.bonusXp,
      bonusCoins: base.bonusCoins,
      extraWater, // số giọt nước thêm nhờ Cún Bông
      bonusGrowth: growth - actual, // số phút phát triển thêm cho thú cưng (kỹ năng của Mèo Bông Tuyết)
    },
  };
}

// Nhận quà mốc cấp thú cưng (pet.milestones), mỗi mốc một lần nhờ UNIQUE của rewards (source_type = pet_milestone).
// Quà là xu, hoặc hạt giống/phụ kiện được cộng vào kho đồ.
export async function claimPetMilestone(conn, userId, level) {
  const milestone = config.pet.milestones.find((m) => m.level === level);
  if (!milestone) throw new ApiError(404, 'Không có mốc quà ở cấp này');
  const pet = await ensurePet(conn, userId, { lock: true });
  if (petLevel(pet.growth_points).level < level) throw new ApiError(400, `Thú cưng cần đạt cấp ${level} để nhận quà này`);

  const { reward } = milestone;
  let item = null;
  if (reward.type !== 'coins' && reward.type !== 'water') {
    const [[row]] = await conn.query('SELECT id, name FROM items WHERE model_key = ?', [reward.item]);
    if (!row) throw new ApiError(500, `Thiếu vật phẩm quà ${reward.item} trong bảng items`);
    item = row;
  }
  const label = item
    ? `${item.name}${(reward.amount ?? 1) > 1 ? ` ×${reward.amount}` : ''}`
    : reward.type === 'water'
      ? `${reward.amount} giọt nước thần`
      : `${reward.amount} xu`;

  // Mỗi bé nhận quà mốc của riêng mình (source_id = pets.id * 1000 + cấp)
  const result = await applyReward(conn, userId, {
    type: 'pet_milestone',
    sourceId: milestoneSourceId(pet.id, level),
    coins: reward.type === 'coins' ? reward.amount : 0,
    content: `Quà cấp ${level} của ${pet.name}: ${label}`,
  });
  if (!result) throw new ApiError(409, 'Bạn đã nhận quà này rồi');

  // Nước thần: cộng thẳng vào bình tưới (bình đầy thì phần dư bị bỏ, như nước từ phiên học)
  if (reward.type === 'water') {
    const { gained } = await addWater(conn, userId, reward.amount);
    return { reward: { ...result, water: gained }, label };
  }

  // Phụ kiện chỉ cần sở hữu một chiếc
  if (item && !(reward.type === 'accessory' && (await ownedQuantity(conn, userId, item.id)) > 0)) {
    await addToInventory(conn, userId, item.id, reward.amount ?? 1);
  }
  return { reward: result, label };
}

// Thu hoạch cây đã ra hoa (không héo): nhận xu theo giá hạt (rewards.source_type = 'harvest',
// source_id = plants.id * 1000 + lần thu hoạch để mỗi lần là một nguồn riêng), cây quay về giai đoạn harvest.resetStage
// và giữ nguyên độ ẩm để tiếp tục chăm ra hoa lần nữa.
// Thu hoạch mọi cây đang ra hoa (không héo) của người dùng trong một transaction; trả số cây, tổng xu và phần thưởng gộp
export async function harvestAll(conn, userId) {
  const [rows] = await conn.query(`${PLANT_SELECT} WHERE p.user_id = ? FOR UPDATE`, [userId]);
  const ready = rows.filter((p) => {
    const st = stateOf(p);
    return st.stage === 'bloom' && !st.withered;
  });
  if (!ready.length) throw new ApiError(400, 'Chưa có cây nào ra hoa để thu hoạch');
  const reward = emptyReward();
  let coins = 0;
  let decors = 0; // số chậu hoa trang trí nhận được
  for (const p of ready) {
    const r = await harvestPlant(conn, userId, p.id);
    merge(reward, r.reward);
    coins += r.coins;
    decors += r.decor?.quantity ?? 0;
  }
  return { count: ready.length, coins, decors, reward };
}

// Thu hoạch một cây: kiểm tra ra hoa & không héo -> cộng xu (harvestCoins) -> đưa cây về giai đoạn resetStage
export async function harvestPlant(conn, userId, plantId) {
  const [[p]] = await conn.query(`${PLANT_SELECT} WHERE p.id = ? AND p.user_id = ? FOR UPDATE`, [plantId, userId]);
  if (!p) throw new ApiError(404, 'Không tìm thấy cây');
  const state = stateOf(p);
  if (state.withered) throw new ApiError(400, 'Cây đang héo, tưới cho cây hồi lại rồi mới thu hoạch được');
  if (state.stage !== 'bloom') throw new ApiError(400, 'Cây chưa ra hoa, chưa thu hoạch được');

  const harvests = p.harvests + 1;
  const coins = harvestCoins(p.item_price);
  const reward = await applyReward(conn, userId, {
    type: 'harvest',
    sourceId: p.id * 1000 + Math.min(harvests, 999),
    coins,
    content: `Thu hoạch ${p.item_name.replace(/^Hạt\s+/i, '')} lần ${harvests}`,
  });
  if (!reward) throw new ApiError(409, 'Cây này vừa được thu hoạch');
  // Kèm một chậu hoa cùng loại để trang trí sân thú cưng (hạt mới chưa có chậu tương ứng thì bỏ qua)
  const decor = await giveHarvestDecor(conn, userId, p.model_key);
  const reset = config.plant.harvest.resetStage;
  await conn.query('UPDATE plants SET watered_sessions = ?, stage = ?, harvests = ? WHERE id = ?', [
    config.plant.stageWaterings[reset],
    reset,
    Math.min(harvests, 65535),
    p.id,
  ]);
  return { reward: { ...reward, water: 0 }, coins, decor };
}

// Chậu hoa trang trí ứng với loại hạt vừa thu hoạch: cộng vào kho đồ, trả { name, modelKey } hoặc null
async function giveHarvestDecor(conn, userId, seedKey) {
  const { keyPrefix, perHarvest } = config.pet.decor;
  const [[item]] = await conn.query('SELECT id, name, model_key FROM items WHERE model_key = ?', [keyPrefix + seedKey]);
  if (!item) return null;
  await addToInventory(conn, userId, item.id, perHarvest);
  return { name: item.name, modelKey: item.model_key, quantity: perHarvest };
}

// Mua vật phẩm bằng xu: trừ xu, ghi giao dịch (purchases) và cộng vào kho đồ (inventories) trong cùng transaction
export async function purchaseItem(conn, userId, itemId, quantity) {
  const [[item]] = await conn.query(
    `SELECT i.*, c.code AS category_code FROM items i JOIN item_categories c ON c.id = i.category_id WHERE i.id = ?`,
    [itemId],
  );
  if (!item || !item.is_active) throw new ApiError(404, 'Vật phẩm không còn được bán');

  const owned = await ownedQuantity(conn, userId, item.id);
  // Phụ kiện, phong cảnh: chỉ mua một và không mua lại
  if (config.shop.uniqueCategories.includes(item.category_code)) {
    const what = item.category_code === 'accessory' ? 'phụ kiện' : 'phong cảnh';
    if (quantity > 1) throw new ApiError(400, `Mỗi ${what} chỉ mua một lần`);
    if (owned > 0) throw new ApiError(409, `Bạn đã có ${what} này`);
  }
  if (owned + quantity > config.shop.maxOwnedPerItem) {
    throw new ApiError(400, `Chỉ giữ tối đa ${config.shop.maxOwnedPerItem} "${item.name}"`);
  }

  const total = item.price * quantity;
  const [[user]] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [userId]);
  if (user.coins < total) throw new ApiError(400, `Không đủ xu: cần ${total} xu, bạn đang có ${user.coins} xu`);

  await conn.query('UPDATE users SET coins = coins - ? WHERE id = ?', [total, userId]);
  const [result] = await conn.query(
    'INSERT INTO purchases (user_id, item_id, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)',
    [userId, item.id, quantity, item.price, total],
  );
  await addToInventory(conn, userId, item.id, quantity);
  return { purchaseId: result.insertId, owned: owned + quantity, total };
}

export { merge as mergeReward };
