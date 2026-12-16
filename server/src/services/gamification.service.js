import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { dateString, elapsedMinutes, levelForXp, nextStreak, sessionReward } from '../utils/rules.js';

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

const merge = (total, part) => {
  if (!part) return total;
  total.xp += part.xp;
  total.coins += part.coins;
  total.levelUps.push(...part.levelUps);
  return total;
};

export const emptyReward = () => ({ xp: 0, coins: 0, levelUps: [] });

export async function rewardTaskDone(conn, userId, task) {
  return applyReward(conn, userId, {
    type: 'task',
    sourceId: task.id,
    xp: config.xp.taskCompleted,
    content: `Hoàn thành nhiệm vụ "${task.title}"`,
  });
}

export async function rewardGoalDone(conn, userId, goal) {
  return applyReward(conn, userId, {
    type: 'goal',
    sourceId: goal.id,
    xp: config.xp.goalCompleted,
    content: `Hoàn thành mục tiêu "${goal.title}"`,
  });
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
export async function finishSession(conn, userId, sessionId) {
  const [[session]] = await conn.query('SELECT * FROM study_sessions WHERE id = ? AND user_id = ? FOR UPDATE', [
    sessionId,
    userId,
  ]);
  if (!session) throw new ApiError(404, 'Không tìm thấy phiên học');
  if (session.status !== 'running') throw new ApiError(409, 'Phiên học đã kết thúc');

  const actual = elapsedMinutes(session.started_at, session.planned_minutes);
  if (actual < config.session.minValidMinutes) {
    await conn.query("UPDATE study_sessions SET status = 'cancelled', actual_minutes = ?, ended_at = ? WHERE id = ?", [
      actual,
      new Date(),
      sessionId,
    ]);
    return { counted: false, actualMinutes: actual, reward: emptyReward() };
  }

  await conn.query("UPDATE study_sessions SET status = 'completed', actual_minutes = ?, ended_at = ? WHERE id = ?", [
    actual,
    new Date(),
    sessionId,
  ]);

  const reward = emptyReward();

  const [[{ earned }]] = await conn.query(
    "SELECT COALESCE(SUM(xp), 0) AS earned FROM rewards WHERE user_id = ? AND source_type = 'session' AND DATE(created_at) = CURDATE()",
    [userId],
  );
  const base = sessionReward(actual, Number(earned));
  merge(reward, await applyReward(conn, userId, {
    type: 'session',
    sourceId: sessionId,
    xp: base.xp,
    coins: base.coins,
    content: `Phiên học ${actual} phút`,
  }));

  if (session.task_id) {
    await conn.query('UPDATE tasks SET done_pomodoros = LEAST(done_pomodoros + 1, 255) WHERE id = ?', [session.task_id]);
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

  return { counted: true, actualMinutes: actual, streak: streak.current, reward };
}

export { merge as mergeReward };
