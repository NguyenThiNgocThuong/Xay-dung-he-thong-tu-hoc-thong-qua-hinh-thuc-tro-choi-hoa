/**
 * TẬP TIN: controllers/stats.controller.js – API thống kê học tập (/api/stats), Đợt 4.
 * VAI TRÒ: thống kê ngày/tuần/khoảng ngày cho người dùng hiện tại.
 * HOẠT ĐỘNG: không có bảng thống kê riêng (theo CDM): mọi con số là truy vấn tổng hợp tại lúc đọc
 *   - phút học, số phiên: study_sessions có status = 'completed', theo ngày bắt đầu phiên;
 *   - XP, xu kiếm được: rewards theo ngày ghi thưởng (gồm phiên, nhiệm vụ, mục tiêu, chuỗi ngày, lên cấp, thu hoạch...).
 *   Hàm thuần điền ngày trống/tính tổng ở utils/rules.js (có test).
 */
import pool from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { addDays, dateString, daysBetween, fillDays, percentChange, streakNow, summarizeDays, weekRange } from '../utils/rules.js';

// Tổng hợp theo ngày trong [start, end] rồi điền đủ mọi ngày
async function dailyRows(userId, start, end) {
  const [sessions] = await pool.query(
    `SELECT DATE(started_at) AS day, SUM(actual_minutes) AS minutes, COUNT(*) AS sessions
       FROM study_sessions
      WHERE user_id = ? AND status = 'completed' AND started_at >= ? AND started_at < ?
      GROUP BY DATE(started_at)`,
    [userId, start, addDays(end, 1)],
  );
  const [rewards] = await pool.query(
    `SELECT DATE(created_at) AS day, SUM(xp) AS xp, SUM(coins) AS coins
       FROM rewards
      WHERE user_id = ? AND created_at >= ? AND created_at < ?
      GROUP BY DATE(created_at)`,
    [userId, start, addDays(end, 1)],
  );
  return fillDays(start, end, sessions, rewards);
}

async function dailyGoalOf(userId) {
  const [[u]] = await pool.query('SELECT daily_goal_minutes FROM users WHERE id = ?', [userId]);
  return u?.daily_goal_minutes ?? 0;
}

// GET /api/stats/week?date=YYYY-MM-DD - tuần (T2–CN) chứa ngày đó, mặc định tuần này; so với tuần trước
export async function getWeek(req, res) {
  const { date } = validate(req.query, { date: { type: 'date', label: 'Ngày' } });
  const today = dateString();
  const { start, end } = weekRange(date ?? today);
  const prev = weekRange(addDays(start, -1));

  const [days, previousDays, dailyGoalMinutes] = await Promise.all([
    dailyRows(req.user.id, start, end),
    dailyRows(req.user.id, prev.start, prev.end),
    dailyGoalOf(req.user.id),
  ]);
  const totals = summarizeDays(days);
  const previous = summarizeDays(previousDays);

  // Phút học theo mục tiêu (qua nhiệm vụ của phiên); phiên không gắn nhiệm vụ là "học tự do"
  const [goalRows] = await pool.query(
    `SELECT g.id AS goal_id, g.title, SUM(s.actual_minutes) AS minutes, COUNT(*) AS sessions
       FROM study_sessions s
       LEFT JOIN tasks t ON t.id = s.task_id
       LEFT JOIN goals g ON g.id = t.goal_id
      WHERE s.user_id = ? AND s.status = 'completed' AND s.started_at >= ? AND s.started_at < ?
      GROUP BY g.id, g.title
      ORDER BY minutes DESC`,
    [req.user.id, start, addDays(end, 1)],
  );
  const byGoal = goalRows.map((r) => ({
    goalId: r.goal_id,
    title: r.title ?? 'Học tự do',
    minutes: Number(r.minutes),
    sessions: Number(r.sessions),
  }));
  // Gom phần dư sau topGoals mục tiêu thành "Khác" để biểu đồ gọn
  const top = byGoal.slice(0, config.stats.topGoals);
  const rest = byGoal.slice(config.stats.topGoals);
  if (rest.length) {
    top.push({
      goalId: null,
      title: 'Mục tiêu khác',
      other: true,
      minutes: rest.reduce((a, r) => a + r.minutes, 0),
      sessions: rest.reduce((a, r) => a + r.sessions, 0),
    });
  }

  const [[done]] = await pool.query(
    `SELECT COUNT(*) AS n FROM tasks t JOIN goals g ON g.id = t.goal_id
      WHERE g.user_id = ? AND t.status = 'done' AND t.completed_at >= ? AND t.completed_at < ?`,
    [req.user.id, start, addDays(end, 1)],
  );

  res.json({
    today,
    start,
    end,
    dailyGoalMinutes,
    days: days.map((d) => ({ ...d, goalReached: dailyGoalMinutes > 0 && d.minutes >= dailyGoalMinutes })),
    totals: {
      ...totals,
      tasksCompleted: Number(done.n),
      goalDays: days.filter((d) => dailyGoalMinutes > 0 && d.minutes >= dailyGoalMinutes).length,
    },
    // days: từng ngày của tuần trước (cùng thứ tự T2–CN) để biểu đồ cột đôi so sánh từng thứ trong tuần
    previous: { start: prev.start, end: prev.end, ...previous, days: previousDays.map((d) => ({ date: d.date, minutes: d.minutes, sessions: d.sessions })) },
    change: {
      minutes: percentChange(totals.minutes, previous.minutes),
      sessions: percentChange(totals.sessions, previous.sessions),
      xp: percentChange(totals.xp, previous.xp),
    },
    byGoal: top,
  });
}

// GET /api/stats/day?date=YYYY-MM-DD - chi tiết một ngày: các phiên đã học, thưởng theo nguồn, nhiệm vụ xong
export async function getDay(req, res) {
  const { date = dateString() } = validate(req.query, { date: { type: 'date', label: 'Ngày' } });
  const next = addDays(date, 1);

  const [sessions] = await pool.query(
    `SELECT s.id, s.started_at, s.ended_at, s.actual_minutes, t.title AS task_title, g.title AS goal_title
       FROM study_sessions s
       LEFT JOIN tasks t ON t.id = s.task_id
       LEFT JOIN goals g ON g.id = t.goal_id
      WHERE s.user_id = ? AND s.status = 'completed' AND s.started_at >= ? AND s.started_at < ?
      ORDER BY s.started_at`,
    [req.user.id, date, next],
  );
  const [rewards] = await pool.query(
    `SELECT source_type, COUNT(*) AS n, SUM(xp) AS xp, SUM(coins) AS coins
       FROM rewards WHERE user_id = ? AND created_at >= ? AND created_at < ?
      GROUP BY source_type`,
    [req.user.id, date, next],
  );
  const [[done]] = await pool.query(
    `SELECT COUNT(*) AS n FROM tasks t JOIN goals g ON g.id = t.goal_id
      WHERE g.user_id = ? AND t.status = 'done' AND t.completed_at >= ? AND t.completed_at < ?`,
    [req.user.id, date, next],
  );
  const dailyGoalMinutes = await dailyGoalOf(req.user.id);

  const minutes = sessions.reduce((a, s) => a + s.actual_minutes, 0);
  res.json({
    date,
    minutes,
    dailyGoalMinutes,
    goalReached: dailyGoalMinutes > 0 && minutes >= dailyGoalMinutes,
    xp: rewards.reduce((a, r) => a + Number(r.xp), 0),
    coins: rewards.reduce((a, r) => a + Number(r.coins), 0),
    tasksCompleted: Number(done.n),
    sessions: sessions.map((s) => ({
      id: s.id,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      minutes: s.actual_minutes,
      task: s.task_title,
      goal: s.goal_title,
    })),
    rewards: rewards.map((r) => ({ type: r.source_type, count: Number(r.n), xp: Number(r.xp), coins: Number(r.coins) })),
  });
}

// GET /api/stats/days?from=&to= - từng ngày trong khoảng (tối đa config.stats.maxRangeDays), dùng cho lịch tháng
export async function getDays(req, res) {
  const today = dateString();
  const { from = addDays(today, -29), to = today } = validate(req.query, {
    from: { type: 'date', label: 'Từ ngày' },
    to: { type: 'date', label: 'Đến ngày' },
  });
  const span = daysBetween(from, to) + 1;
  if (span < 1) throw new ApiError(400, 'Khoảng ngày không hợp lệ', { to: 'Đến ngày phải sau Từ ngày' });
  if (span > config.stats.maxRangeDays) {
    throw new ApiError(400, `Chỉ xem tối đa ${config.stats.maxRangeDays} ngày một lần`);
  }
  const days = await dailyRows(req.user.id, from, to);
  res.json({ from, to, days, totals: summarizeDays(days) });
}

// GET /api/stats/overview - tổng từ trước tới nay (phút, phiên, số ngày có học, mục tiêu/nhiệm vụ đã xong)
export async function getOverview(req, res) {
  const [[s]] = await pool.query(
    `SELECT COALESCE(SUM(actual_minutes), 0) AS minutes, COUNT(*) AS sessions,
            COUNT(DISTINCT DATE(started_at)) AS study_days, MIN(DATE(started_at)) AS first_day
       FROM study_sessions WHERE user_id = ? AND status = 'completed'`,
    [req.user.id],
  );
  const [[g]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM goals WHERE user_id = ? AND status = 'completed') AS goals,
            (SELECT COUNT(*) FROM tasks t JOIN goals gg ON gg.id = t.goal_id WHERE gg.user_id = ? AND t.status = 'done') AS tasks`,
    [req.user.id, req.user.id],
  );
  const [[u]] = await pool.query('SELECT total_xp, current_streak, longest_streak, last_study_date FROM users WHERE id = ?', [req.user.id]);
  res.json({
    minutes: Number(s.minutes),
    sessions: Number(s.sessions),
    studyDays: Number(s.study_days),
    firstDay: s.first_day,
    goalsCompleted: Number(g.goals),
    tasksCompleted: Number(g.tasks),
    xp: u.total_xp,
    streak: streakNow(u.current_streak, u.last_study_date),
    longestStreak: u.longest_streak,
  });
}
