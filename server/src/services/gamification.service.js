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
  breaksFor,//giờ nghỉ theo số phút học
  carriedSpecies,//giống thú cưng đang mang theo
  chainKeepMinutes,//nghỉ tối đa mà vẫn giữ chuỗi
  chainOf,//chuỗi học hiện tại
  chainRestMinutes,//số phút nghỉ gợi ý
  dateString,//ngày hiện tại YYYY-MM-DD
  deepFocusBonus,//mốc tập trung sâu
  goalEarnsReward,//mục tiêu đủ điều kiện nhận thưởng
  hungerRate,//hệ số thưởng theo độ no của bé
  cropKeyOf,// nông sản ứng với loại hạt
  levelForXp,//cấp theo XP
  milestoneReward,//thưởng mốc 25 phút cộng dồn
  nextStreak,// chuỗi ngày tiếp theo
  petLevel,//cấp thú cưng theo điểm phát triển
  sessionGrowth,//số phút tính cho thú cưng lớn
  sessionMinutes,//số phút phiên
  sessionReward,//phần thưởng phiên học
  sessionWater,//nước tưới phiên học
} from '../utils/rules.js';
import { PLANT_SELECT, addWater, stateOf } from './garden.service.js';
import { addToInventory, ownedQuantity } from './item.service.js';
import { ensurePet, growPet, milestoneSourceId, satietyOf } from './pet.service.js';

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

// Nhiệm vụ gắn vào phiên học phải của chính người dùng, chưa xong và thuộc mục tiêu đang làm (đúng như ô chọn nhiệm vụ
// của Pomodoro): học cho nhiệm vụ đã xong hay mục tiêu đã lưu trữ không có ý nghĩa
export async function checkStudyTask(conn, userId, taskId) {
  const [[task]] = await conn.query(
    'SELECT t.status, g.status AS goal_status FROM tasks t JOIN goals g ON g.id = t.goal_id WHERE t.id = ? AND g.user_id = ?',
    [taskId, userId],
  );
  if (!task) throw new ApiError(404, 'Không tìm thấy nhiệm vụ');
  if (task.status === 'done') throw new ApiError(400, 'Nhiệm vụ này đã xong, hãy chọn nhiệm vụ khác hoặc học tự do');
  if (task.goal_status !== 'active') throw new ApiError(400, 'Mục tiêu của nhiệm vụ này không còn đang làm, hãy chọn nhiệm vụ khác');
}

// Bắt đầu phiên học. Mỗi người chỉ có một phiên đang chạy; nhiệm vụ gắn vào (nếu có) phải của chính họ.
export async function startSession(conn, userId, { taskId, plannedMinutes }) {
  // khóa dòng người dùng: hai yêu cầu bắt đầu cùng lúc (bấm hai lần, hai tab) không tạo được hai phiên đang chạy
  await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
  // đọc có khóa (FOR UPDATE) để thấy cả phiên vừa được yêu cầu kia tạo: đọc thường trong transaction dùng ảnh chụp
  // dữ liệu từ lệnh đọc đầu tiên nên có thể bỏ sót
  const [running] = await conn.query("SELECT id FROM study_sessions WHERE user_id = ? AND status = 'running' FOR UPDATE", [userId]);
  if (running.length > 0) throw new ApiError(409, 'Bạn đang có một phiên học chưa kết thúc', { sessionId: running[0].id });

  if (taskId) await checkStudyTask(conn, userId, taskId);

  const [result] = await conn.query(
    'INSERT INTO study_sessions (user_id, task_id, planned_minutes, started_at) VALUES (?, ?, ?, ?)',
    [userId, taskId || null, plannedMinutes, new Date()],
  );
  return result.insertId;
}

// Chuỗi học tính tới phiên `session` (dòng study_sessions): server tự đếm theo giờ bắt đầu/kết thúc, client không khai được.
// Phiên đang chạy có actual_minutes = 0 nên `minutes` là số phút của các phiên trước. restMinutes: giờ nghỉ gợi ý;
// keepSeconds: số giây thật được nghỉ mà vẫn giữ chuỗi.
export async function loadChain(conn, userId, session, scale = 1) {
  // chuỗi không thể qua một ngày không nghỉ dài, nên chỉ cần đọc các phiên trong 24 giờ trước đó
  const [previous] = await conn.query(
    `SELECT started_at, ended_at, actual_minutes FROM study_sessions
     WHERE user_id = ? AND status = 'completed' AND id < ? AND started_at >= DATE_SUB(?, INTERVAL 1 DAY) ORDER BY id`,
    [userId, session.id, session.started_at],
  );
  const [[st]] = await conn.query('SELECT focus_minutes FROM pomodoro_settings WHERE user_id = ?', [userId]);
  const breaks = breaksFor(st?.focus_minutes ?? config.session.defaultMinutes);
  const chain = chainOf(previous, session, breaks, scale);
  return {
    ...chain,
    restMinutes: chainRestMinutes(chain.runMinutes, breaks.short),
    keepSeconds: Math.round((chainKeepMinutes(chain.runMinutes, breaks) * 60) / scale) + config.session.chain.confirmGraceSeconds,
  };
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
  // Thưởng theo phút cộng dồn trong chuỗi: phút lẻ của phiên trước dồn sang phiên này, đạt mốc nào thưởng mốc đó
  const chain = await loadChain(conn, userId, { ...session, actual_minutes: actual, ended_at: new Date() }, scale);
  const before = chain.minutes - actual;
  const steady = milestoneReward(before, chain.minutes);

  const reward = emptyReward();

  const [[{ earned }]] = await conn.query(
    "SELECT COALESCE(SUM(xp), 0) AS earned FROM rewards WHERE user_id = ? AND source_type = 'session' AND DATE(created_at) = CURDATE()",
    [userId],
  );
  // Bé thú cưng đang mang theo đi cùng phiên học: kỹ năng của bé cộng thêm XP/xu hoặc thêm nước tưới
  const [[owner]] = await conn.query(
    'SELECT u.level_id, p.species, p.satiety, p.last_fed_at, p.created_at, p.is_carried FROM users u LEFT JOIN pets p ON p.user_id = u.id AND p.is_carried = 1 WHERE u.id = ?',
    [userId],
  );
  const companion = owner.species ? carriedSpecies(owner.species, owner.level_id) : null;
  const perk = companion?.perk ?? null;
  const base = sessionReward(actual, Number(earned), perk, before);
  const bonusNote = base.bonusXp > 0 ? ` (+${base.bonusXp} XP nhờ thú cưng)` : base.bonusCoins > 0 ? ` (+${base.bonusCoins} xu nhờ thú cưng)` : '';
  const deepNote = deep ? ` (+${deep.coins} xu ${deep.label.toLowerCase()})` : '';
  const chainNote = steady.coins ? ` (+${steady.coins} xu chuyên cần, ${chain.minutes} phút trong chuỗi)` : '';
  // Bé mang theo đói (độ no lúc xong phiên, trước khi phiên này cộng thêm) thì XP và xu của phiên bị giảm
  const satiety = owner.species ? satietyOf(owner) : null;
  const hunger = hungerRate(satiety);
  const fullXp = base.xp;
  const fullCoins = base.coins + (deep?.coins ?? 0) + steady.coins;
  const sessionXp = Math.round(fullXp * hunger.rate);
  const sessionCoins = Math.round(fullCoins * hunger.rate);
  const hungerNote = hunger.rate < 1 ? ` (bé đói, độ no ${satiety}: còn ${Math.round(hunger.rate * 100)}% thưởng)` : '';
  merge(reward, await applyReward(conn, userId, {
    type: 'session',
    sourceId: sessionId,
    xp: sessionXp,
    coins: sessionCoins,
    content: `Phiên học ${actual} phút${bonusNote}${deepNote}${chainNote}${hungerNote}`,
  }));

  let autoCompleted = null; // nhiệm vụ (và mục tiêu) hệ thống tự đánh dấu xong vì đủ số phiên
  if (session.task_id) {
    await conn.query('UPDATE tasks SET done_pomodoros = LEAST(done_pomodoros + 1, 255) WHERE id = ?', [session.task_id]);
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
  const growth = sessionGrowth(actual, perk, before);
  const pet = await growPet(conn, userId, growth, steady.milestones);
  const extraWater = perk?.type === 'extraWater' ? perk.drops * steady.milestones : 0;
  const water = await addWater(conn, userId, sessionWater(actual, before) + extraWater + (deep?.water ?? 0) + steady.water);
  reward.water += water.gained;

  return {
    counted: true,
    actualMinutes: actual,
    streak: streak.current,
    streakMilestone: streak.changed && milestoneCoins ? streak.current : null, // vừa đạt mốc chuỗi ngày (để bé ăn mừng)
    reward,
    pet,
    water, // { gained, amount, capacity }: bình tưới sau phiên
    deepFocus: deep, // mốc thưởng tập trung sâu đạt được ({ minutes, coins, water, label }) hoặc null
    chain, // chuỗi sau phiên này: { sessions, minutes, runSessions, runMinutes, restMinutes, keepSeconds }
    milestones: steady, // mốc 25 phút đạt được trong phiên: { milestones, coins, water } (xu, nước chuyên cần)
    autoCompleted, // { task: {id, title}, goal: {id, title} | null } khi nhiệm vụ đủ phiên được tự đánh dấu xong
    // Thưởng phiên bị giảm vì bé mang theo đói: { satiety, rate, lostXp, lostCoins } hoặc null
    hunger: hunger.rate < 1 ? { satiety, rate: hunger.rate, below: hunger.below, lostXp: fullXp - sessionXp, lostCoins: fullCoins - sessionCoins } : null,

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

// Thu hoạch cây đã ra hoa (không héo): nhận nông sản cùng loại (đem bán hoặc giao đơn ở Chợ, xem market.service.js)
// và một chậu hoa trang trí sân thú cưng; cây quay về giai đoạn harvest.resetStage, giữ nguyên độ ẩm để ra hoa lần nữa.
// Thu hoạch mọi cây đang ra hoa (không héo) của người dùng trong một transaction; trả số cây, nông sản gộp theo loại
export async function harvestAll(conn, userId) {
  const [rows] = await conn.query(`${PLANT_SELECT} WHERE p.user_id = ? FOR UPDATE`, [userId]);
  const ready = rows.filter((p) => {
    const st = stateOf(p);
    return st.stage === 'bloom' && !st.withered;
  });
  if (!ready.length) throw new ApiError(400, 'Chưa có cây nào ra hoa để thu hoạch');
  const crops = new Map(); // modelKey -> { name, modelKey, quantity }
  let decors = 0; // số chậu hoa trang trí nhận được
  for (const p of ready) {
    const r = await harvestPlant(conn, userId, p.id);
    if (r.crop) {
      const c = crops.get(r.crop.modelKey) ?? { ...r.crop, quantity: 0 };
      c.quantity += r.crop.quantity;
      crops.set(c.modelKey, c);
    }
    decors += r.decor?.quantity ?? 0;
  }
  return { count: ready.length, crops: [...crops.values()], decors, reward: emptyReward() };
}

// Thu hoạch một cây: kiểm tra ra hoa & không héo -> cộng nông sản + chậu hoa vào kho -> đưa cây về giai đoạn resetStage
export async function harvestPlant(conn, userId, plantId) {
  const [[p]] = await conn.query(`${PLANT_SELECT} WHERE p.id = ? AND p.user_id = ? FOR UPDATE`, [plantId, userId]);
  if (!p) throw new ApiError(404, 'Không tìm thấy cây');
  const state = stateOf(p);
  if (state.dead) throw new ApiError(400, 'Cây đã chết, không thu hoạch được nữa');
  if (state.withered) throw new ApiError(400, 'Cây đang héo, tưới cho cây hồi lại rồi mới thu hoạch được');
  if (state.stage !== 'bloom') throw new ApiError(400, 'Cây chưa ra hoa, chưa thu hoạch được');

  const harvests = p.harvests + 1;
  const crop = await giveHarvestItem(conn, userId, cropKeyOf(p.model_key), config.market.perHarvest);
  // Kèm một chậu hoa cùng loại để trang trí sân thú cưng (hạt mới chưa có chậu tương ứng thì bỏ qua)
  const decor = await giveHarvestItem(conn, userId, config.pet.decor.keyPrefix + p.model_key, config.pet.decor.perHarvest);
  const reset = config.plant.harvest.resetStage;
  await conn.query('UPDATE plants SET watered_sessions = ?, stage = ?, harvests = ? WHERE id = ?', [
    config.plant.stageWaterings[reset],
    reset,
    Math.min(harvests, 65535),
    p.id,
  ]);
  return { reward: emptyReward(), crop, decor };
}

// Vật phẩm nhận khi thu hoạch (nông sản, chậu hoa) theo model_key: cộng vào kho, trả { name, modelKey, quantity, price }
// hoặc null nếu loại hạt này chưa có vật phẩm tương ứng
async function giveHarvestItem(conn, userId, modelKey, quantity) {
  if (!modelKey) return null;
  const [[item]] = await conn.query('SELECT id, name, model_key, price FROM items WHERE model_key = ?', [modelKey]);
  if (!item) return null;
  await addToInventory(conn, userId, item.id, quantity);
  return { name: item.name, modelKey: item.model_key, quantity, price: item.price };
}

// Mua vật phẩm bằng xu: trừ xu, ghi giao dịch (purchases) và cộng vào kho đồ (inventories) trong cùng transaction
export async function purchaseItem(conn, userId, itemId, quantity) {
  const [[item]] = await conn.query(
    `SELECT i.*, c.code AS category_code FROM items i JOIN item_categories c ON c.id = i.category_id WHERE i.id = ?`,
    [itemId],
  );
  if (!item || !item.is_active) throw new ApiError(404, 'Vật phẩm không còn được bán');

  // khóa dòng người dùng trước khi đếm đồ đang có: hai lần mua cùng lúc phải chờ nhau, nên không mua trùng được
  // phụ kiện/phong cảnh chỉ được có một, và không trừ xu hai lần khi số dư chỉ đủ một
  const [[user]] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [userId]);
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
