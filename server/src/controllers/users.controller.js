/**
 * TẬP TIN: controllers/users.controller.js – API hồ sơ (/api/users/me...).
 * VAI TRÒ: xem/sửa hồ sơ, xem/sửa cài đặt Pomodoro, lịch sử phần thưởng, tua ngày cho tài khoản demo.
 */
import pool, { withTransaction } from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { getProfile, rewindDemoDay, skipDemoDay, toSettings } from '../services/user.service.js';
import { breaksFor, timeScaleFor } from '../utils/rules.js';

// GET /api/users/me
export async function getMe(req, res) {
  res.json({ user: await getProfile(req.user.id) });
}

// PATCH /api/users/me
export async function updateMe(req, res) {
  const data = validate(req.body, {
    displayName: { type: 'string', label: 'Tên hiển thị', min: 2, max: 100 },
    avatar: { type: 'string', label: 'Ảnh đại diện', max: 255, nullable: true },
    dailyGoalMinutes: { type: 'int', label: 'Mục tiêu phút mỗi ngày', min: 5, max: 720 },
  });

  const columns = { displayName: 'display_name', avatar: 'avatar', dailyGoalMinutes: 'daily_goal_minutes' };
  const sets = Object.keys(data).filter((k) => data[k] !== undefined);
  if (sets.length > 0) {
    await pool.query(
      `UPDATE users SET ${sets.map((k) => `${columns[k]} = ?`).join(', ')} WHERE id = ?`,
      [...sets.map((k) => data[k]), req.user.id],
    );
  }
  res.json({ user: await getProfile(req.user.id) });
}

// GET /api/users/me/settings
export async function getSettings(req, res) {
  const [rows] = await pool.query('SELECT * FROM pomodoro_settings WHERE user_id = ?', [req.user.id]);
  if (rows.length === 0) throw new ApiError(404, 'Chưa có cài đặt Pomodoro');
  res.json({ settings: toSettings(rows[0]) });
}

// PUT /api/users/me/settings { focusMinutes?, soundEnabled? } - giờ nghỉ do hệ thống tính từ số phút học, không nhận từ client
export async function updateSettings(req, res) {
  const data = validate(req.body, {
    focusMinutes: { type: 'int', label: 'Số phút học', min: 5, max: 120 },
    soundEnabled: { type: 'bool', label: 'Âm thanh' },
  });

  if (data.focusMinutes) {
    const breaks = breaksFor(data.focusMinutes);
    Object.assign(data, { shortBreakMinutes: breaks.short, longBreakMinutes: breaks.long, sessionsBeforeLongBreak: breaks.sessionsBeforeLong });
  }
  const columns = {
    focusMinutes: 'focus_minutes',
    shortBreakMinutes: 'short_break_minutes',
    longBreakMinutes: 'long_break_minutes',
    sessionsBeforeLongBreak: 'sessions_before_long_break',
    soundEnabled: 'sound_enabled',
  };
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  if (keys.length > 0) {
    await pool.query(
      `UPDATE pomodoro_settings SET ${keys.map((k) => `${columns[k]} = ?`).join(', ')} WHERE user_id = ?`,
      [...keys.map((k) => data[k]), req.user.id],
    );
  }
  const [rows] = await pool.query('SELECT * FROM pomodoro_settings WHERE user_id = ?', [req.user.id]);
  res.json({ settings: toSettings(rows[0]) });
}

// GET /api/users/me/rewards?limit=20 - lịch sử phần thưởng
export async function getRewards(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const [rows] = await pool.query(
    'SELECT id, source_type, xp, coins, content, created_at FROM rewards WHERE user_id = ? ORDER BY id DESC LIMIT ?',
    [req.user.id, limit],
  );
  res.json({
    rewards: rows.map((r) => ({
      id: r.id,
      type: r.source_type,
      xp: r.xp,
      coins: r.coins,
      content: r.content,
      createdAt: r.created_at,
    })),
  });
}

// POST /api/users/me/demo/skip-day - tài khoản demo thời gian ảo: tua nhanh 1 ngày (người dùng thật bị từ chối)
export async function demoSkipDay(req, res) {
  if (timeScaleFor(req.user.email) === 1) throw new ApiError(403, 'Chỉ tài khoản demo mới tua thời gian được');
  await withTransaction((conn) => skipDemoDay(conn, req.user.id));
  res.json({ user: await getProfile(req.user.id) });
}

// POST /api/users/me/demo/rewind-day - tài khoản demo: tua về 1 ngày (lấy lại trạng thái cây, thú cưng để kiểm thử)
export async function demoRewindDay(req, res) {
  if (timeScaleFor(req.user.email) === 1) throw new ApiError(403, 'Chỉ tài khoản demo mới tua thời gian được');
  await withTransaction((conn) => rewindDemoDay(conn, req.user.id));
  res.json({ user: await getProfile(req.user.id) });
}
