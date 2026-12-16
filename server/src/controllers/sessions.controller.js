import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { elapsedMinutes } from '../utils/rules.js';
import { parseId, validate } from '../utils/validate.js';
import { finishSession, startSession } from '../services/gamification.service.js';
import { getProfile } from '../services/user.service.js';

const toSession = (s) => ({
  id: s.id,
  taskId: s.task_id,
  plannedMinutes: s.planned_minutes,
  actualMinutes: s.actual_minutes,
  startedAt: s.started_at,
  endedAt: s.ended_at,
  status: s.status,
});

// POST /api/sessions - bắt đầu phiên; không gửi plannedMinutes thì lấy từ cài đặt Pomodoro của người dùng
export async function createSession(req, res) {
  const data = validate(req.body, {
    taskId: { type: 'int', label: 'Nhiệm vụ', min: 1 },
    plannedMinutes: { type: 'int', label: 'Số phút dự kiến', min: config.session.minValidMinutes, max: 120 },
  });

  const id = await withTransaction(async (conn) => {
    let planned = data.plannedMinutes;
    if (!planned) {
      const [rows] = await conn.query('SELECT focus_minutes FROM pomodoro_settings WHERE user_id = ?', [req.user.id]);
      planned = rows[0]?.focus_minutes ?? config.session.defaultMinutes;
    }
    return startSession(conn, req.user.id, { taskId: data.taskId, plannedMinutes: planned });
  });

  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.status(201).json({ session: toSession(row) });
}

// GET /api/sessions/current - phiên đang chạy (để khôi phục đồng hồ khi tải lại trang)
export async function getCurrentSession(req, res) {
  const [rows] = await pool.query("SELECT * FROM study_sessions WHERE user_id = ? AND status = 'running'", [req.user.id]);
  res.json({ session: rows[0] ? toSession(rows[0]) : null });
}

// POST /api/sessions/:id/finish - hoàn thành phiên, tính thưởng
export async function finish(req, res) {
  const id = parseId(req.params.id);
  const result = await withTransaction((conn) => finishSession(conn, req.user.id, id));
  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.json({ ...result, session: toSession(row), user: await getProfile(req.user.id) });
}

// POST /api/sessions/:id/cancel - bỏ phiên giữa chừng, không thưởng
export async function cancel(req, res) {
  const id = parseId(req.params.id);
  await withTransaction(async (conn) => {
    const [[session]] = await conn.query('SELECT * FROM study_sessions WHERE id = ? AND user_id = ? FOR UPDATE', [
      id,
      req.user.id,
    ]);
    if (!session) throw new ApiError(404, 'Không tìm thấy phiên học');
    if (session.status !== 'running') throw new ApiError(409, 'Phiên học đã kết thúc');
    await conn.query("UPDATE study_sessions SET status = 'cancelled', actual_minutes = ?, ended_at = ? WHERE id = ?", [
      elapsedMinutes(session.started_at, session.planned_minutes),
      new Date(),
      id,
    ]);
  });
  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.json({ session: toSession(row) });
}

// GET /api/sessions?limit=20 - lịch sử phiên học
export async function listSessions(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const [rows] = await pool.query('SELECT * FROM study_sessions WHERE user_id = ? ORDER BY id DESC LIMIT ?', [
    req.user.id,
    limit,
  ]);
  res.json({ sessions: rows.map(toSession) });
}
