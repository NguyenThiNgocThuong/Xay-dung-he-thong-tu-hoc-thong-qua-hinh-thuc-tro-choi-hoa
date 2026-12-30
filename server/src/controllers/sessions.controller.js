/**
 * TẬP TIN: controllers/sessions.controller.js – API phiên học Pomodoro (/api/sessions).
 * VAI TRÒ: bắt đầu, xem phiên đang chạy, tạm dừng/tiếp tục, xác nhận còn học, hủy, hoàn thành (tính thưởng), lịch sử.
 * HOẠT ĐỘNG: client chỉ báo SỰ KIỆN (bắt đầu, dừng, tiếp, xong); số phút được tính hoàn toàn từ giờ server lưu trong
 *   study_sessions (started_at, paused_at, paused_seconds, last_active_at) nên không gian lận bằng đồng hồ máy được.
 *   Mỗi phản hồi kèm `rules` để đồng hồ client hỏi "còn học không" đúng như server tính.
 */
import pool, { withTransaction } from '../config/db.js';
import config from '../config/gamification.config.js';
import ApiError from '../utils/ApiError.js';
import { activeUntil, sessionMinutes, sessionSeconds, timeScaleFor } from '../utils/rules.js';
import { parseId, validate } from '../utils/validate.js';
import { checkStudyTask, finishSession, loadChain, startSession } from '../services/gamification.service.js';
import { getProfile } from '../services/user.service.js';

const toMs = (v) => new Date(String(v).replace(' ', 'T')).getTime();

// Luật tập trung gửi kèm phiên để đồng hồ phía client hỏi "còn học không" và báo mốc thưởng đúng như server tính
const FOCUS_RULES = {
  maxMinutes: config.session.maxMinutes,
  checkInEveryMinutes: config.session.checkInEveryMinutes,
  checkInGraceMinutes: config.session.checkInGraceMinutes,
  deepFocus: config.session.deepFocus,
  chain: config.session.chain,
  milestoneMinutes: config.session.milestoneMinutes,
};

// Dòng study_sessions -> object gửi client, kèm số giây server đang tính và luật tập trung
const toSession = (s, scale = 1) => ({
  id: s.id,
  taskId: s.task_id,
  plannedMinutes: s.planned_minutes,
  actualMinutes: s.actual_minutes,
  startedAt: s.started_at,
  endedAt: s.ended_at,
  status: s.status,
  lastActiveAt: s.last_active_at ?? s.started_at,
  paused: Boolean(s.paused_at),
  flow: s.planned_minutes >= config.session.maxMinutes, // đang ở chế độ Dòng chảy (học tiếp sau khi hết giờ)
  countedSeconds: s.status === 'running' ? sessionSeconds(s, new Date(), scale) : s.actual_minutes * 60, // số giây server đang tính
  rules: { ...FOCUS_RULES, timeScale: scale },
});

// Phiên vừa mở/khôi phục kèm chuỗi học đang nối, để đồng hồ hiện tiến độ tới mốc 25 phút kế tiếp
async function withChain(row, user) {
  const scale = timeScaleFor(user.email);
  return { ...toSession(row, scale), chain: await loadChain(pool, user.id, row, scale) };
}

// Phiên đang chạy của chính người dùng, khóa dòng để cập nhật
async function runningSession(conn, userId, id) {
  const [[session]] = await conn.query('SELECT * FROM study_sessions WHERE id = ? AND user_id = ? FOR UPDATE', [id, userId]);
  if (!session) throw new ApiError(404, 'Không tìm thấy phiên học');
  if (session.status !== 'running') throw new ApiError(409, 'Phiên học đã kết thúc');
  return session;
}

// Đọc lại phiên sau khi cập nhật và trả về cho client
async function respondSession(req, res, id) {
  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.json({ session: toSession(row, timeScaleFor(req.user.email)) });
}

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
  res.status(201).json({ session: await withChain(row, req.user) });
}

// GET /api/sessions/current - phiên đang chạy (để khôi phục đồng hồ khi tải lại trang)
export async function getCurrentSession(req, res) {
  const [rows] = await pool.query("SELECT * FROM study_sessions WHERE user_id = ? AND status = 'running'", [req.user.id]);
  res.json({ session: rows[0] ? await withChain(rows[0], req.user) : null });
}

// POST /api/sessions/:id/finish - hoàn thành phiên, tính thưởng
export async function finish(req, res) {
  const id = parseId(req.params.id);
  const result = await withTransaction((conn) => finishSession(conn, req.user.id, id, timeScaleFor(req.user.email)));
  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.json({ ...result, session: toSession(row, timeScaleFor(req.user.email)), user: await getProfile(req.user.id) });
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
    await conn.query("UPDATE study_sessions SET status = 'cancelled', actual_minutes = ?, ended_at = ?, paused_at = NULL WHERE id = ?", [
      sessionMinutes(session, new Date(), timeScaleFor(req.user.email)),
      new Date(),
      id,
    ]);
  });
  const [[row]] = await pool.query('SELECT * FROM study_sessions WHERE id = ?', [id]);
  res.json({ session: toSession(row, timeScaleFor(req.user.email)) });
}

// POST /api/sessions/:id/pause - tạm dừng: thời gian dừng không được tính (trước đây chỉ dừng đồng hồ phía client
// nên tạm dừng rồi bỏ đi vẫn đủ giờ). Đang quá hạn trả lời câu hỏi "còn học không" thì tính dừng từ lúc hỏi.
export async function pause(req, res) {
  const id = parseId(req.params.id);
  await withTransaction(async (conn) => {
    const session = await runningSession(conn, req.user.id, id);
    if (session.paused_at) return;
    const lastActive = toMs(session.last_active_at ?? session.started_at);
    await conn.query('UPDATE study_sessions SET paused_at = ? WHERE id = ?', [new Date(activeUntil(lastActive, Date.now(), timeScaleFor(req.user.email))), id]);
  });
  await respondSession(req, res, id);
}

// POST /api/sessions/:id/resume - học tiếp sau khi tạm dừng; cũng là một lần xác nhận còn học
export async function resume(req, res) {
  const id = parseId(req.params.id);
  await withTransaction(async (conn) => {
    const session = await runningSession(conn, req.user.id, id);
    if (!session.paused_at) return;
    const now = new Date();
    const gap = Math.max(0, Math.floor(((now.getTime() - toMs(session.paused_at)) * timeScaleFor(req.user.email)) / 1000)); // giây ảo
    await conn.query('UPDATE study_sessions SET paused_at = NULL, paused_seconds = paused_seconds + ?, last_active_at = ? WHERE id = ?', [
      gap,
      now,
      id,
    ]);
  });
  await respondSession(req, res, id);
}

// POST /api/sessions/:id/checkin { flow? } - người học xác nhận "vẫn đang học". Trả lời trễ (quá thời gian chờ) thì
// khoảng từ lúc hỏi tới lúc trả lời bị trừ như tạm dừng. flow = true: hết giờ phiên rồi mà muốn học tiếp
// (chế độ Dòng chảy): nâng số phút dự kiến lên maxMinutes để server tính tiếp.
export async function checkIn(req, res) {
  const id = parseId(req.params.id);
  const { flow } = validate(req.body, { flow: { type: 'bool', label: 'Học tiếp' } });
  await withTransaction(async (conn) => {
    const session = await runningSession(conn, req.user.id, id);
    if (session.paused_at) throw new ApiError(409, 'Phiên đang tạm dừng, hãy bấm Tiếp tục');
    const now = Date.now();
    const lastActive = toMs(session.last_active_at ?? session.started_at);
    const scale = timeScaleFor(req.user.email);
    const until = activeUntil(lastActive, now, scale);
    const late = until < now ? Math.floor(((now - until) * scale) / 1000) : 0;
    let planned = session.planned_minutes;
    if (flow) {
      // chỉ cho học tiếp khi đã học gần đủ số phút dự kiến (sai lệch đồng hồ tối đa 1 phút)
      if (sessionSeconds(session, new Date(), scale) < (planned - 1) * 60) throw new ApiError(409, 'Phiên chưa hết giờ');
      planned = config.session.maxMinutes;
    }
    await conn.query('UPDATE study_sessions SET last_active_at = ?, paused_seconds = paused_seconds + ?, planned_minutes = ? WHERE id = ?', [
      new Date(now),
      late,
      planned,
      id,
    ]);
  });
  await respondSession(req, res, id);
}

// POST /api/sessions/:id/task { taskId | null } - đổi nhiệm vụ gắn với phiên đang chạy (hoặc đang tạm dừng);
// phiên xong được tính cho nhiệm vụ mới. Nhiệm vụ phải của chính người dùng, chưa xong, thuộc mục tiêu đang làm.
export async function changeTask(req, res) {
  const id = parseId(req.params.id);
  const { taskId } = validate(req.body, { taskId: { type: 'int', label: 'Nhiệm vụ', min: 1, nullable: true } });
  await withTransaction(async (conn) => {
    await runningSession(conn, req.user.id, id);
    if (taskId) await checkStudyTask(conn, req.user.id, taskId);
    await conn.query('UPDATE study_sessions SET task_id = ? WHERE id = ?', [taskId ?? null, id]);
  });
  await respondSession(req, res, id);
}

// GET /api/sessions?limit=20 - lịch sử phiên học
export async function listSessions(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const [rows] = await pool.query('SELECT * FROM study_sessions WHERE user_id = ? ORDER BY id DESC LIMIT ?', [
    req.user.id,
    limit,
  ]);
  res.json({ sessions: rows.map((r) => toSession(r, timeScaleFor(req.user.email))) });
}
