/**
 * TẬP TIN: services/leaderboard.service.js – bảng xếp hạng người học (Đợt 4).
 * VAI TRÒ: xếp hạng theo phút học tuần này, tổng XP hoặc chuỗi ngày; trả top N và hạng của chính người xem.
 * HOẠT ĐỘNG: tính lúc đọc từ users và study_sessions, không có bảng riêng. Bằng điểm thì đồng hạng; điểm 0 không xếp hạng.
 *   Chỉ xếp người học đã xác minh email và không bị khóa; tài khoản demo thời gian ảo học nhanh gấp nhiều lần nên bị loại.
 *   Chỉ trả tên hiển thị, cấp và loài bé mang theo: không trả id hay email của người khác.
 */
import pool from '../config/db.js';
import config from '../config/gamification.config.js';
import { addDays, carriedSpecies, dateString, timeScaleFor, weekRange } from '../utils/rules.js';

// Mỗi bảng: câu SELECT cho (user_id, score), chỉ gồm người có điểm > 0
const BOARDS = {
  week: ({ start, end }) => ({
    sql: `SELECT user_id, SUM(actual_minutes) AS score FROM study_sessions
           WHERE status = 'completed' AND started_at >= ? AND started_at < ?
           GROUP BY user_id HAVING score > 0`,
    params: [start, addDays(end, 1)],
  }),
  xp: () => ({ sql: 'SELECT id AS user_id, total_xp AS score FROM users WHERE total_xp > 0', params: [] }),
  // current_streak chỉ được ghi lại ở phiên kế tiếp, nên chuỗi đã đứt (không học từ hôm qua) phải loại lúc đọc
  streak: ({ today }) => ({
    sql: 'SELECT id AS user_id, current_streak AS score FROM users WHERE current_streak > 0 AND last_study_date >= ?',
    params: [addDays(today, -1)],
  }),
};
export const BOARD_KEYS = Object.keys(BOARDS);

// Vì sao người xem không được xếp hạng: demo | unverified | noScore
function unrankedReason(me) {
  if (timeScaleFor(me.email) > 1) return 'demo';
  return me.status === 'active' ? 'noScore' : 'unverified';
}

export async function loadLeaderboard(userId, board) {
  const today = dateString(new Date());
  const { start, end } = weekRange(today);
  const scores = BOARDS[board]({ today, start, end });
  const { topSize } = config.leaderboard;

  const [rows] = await pool.query(
    `SELECT * FROM (
       SELECT u.id, u.display_name, u.level_id, p.species, s.score,
              RANK() OVER (ORDER BY s.score DESC) AS place,
              ROW_NUMBER() OVER (ORDER BY s.score DESC, u.id) AS pos,
              COUNT(*) OVER () AS total
         FROM (${scores.sql}) s
         JOIN users u ON u.id = s.user_id
         JOIN roles r ON r.id = u.role_id
         LEFT JOIN pets p ON p.user_id = u.id AND p.is_carried = 1
        WHERE r.name = 'learner' AND u.status = 'active' AND LOWER(u.email) NOT IN (?)
     ) ranked
      WHERE pos <= ? OR id = ?
      ORDER BY pos`,
    [...scores.params, config.demo.emails, topSize, userId],
  );

  const toEntry = (r) => ({
    rank: Number(r.place),
    name: r.display_name,
    level: r.level_id,
    species: carriedSpecies(r.species, r.level_id).id,
    score: Number(r.score),
    isMe: r.id === userId,
  });
  const mine = rows.find((r) => r.id === userId);
  let reason = null;
  if (!mine) {
    const [[me]] = await pool.query('SELECT email, status FROM users WHERE id = ?', [userId]);
    reason = unrankedReason(me);
  }
  return {
    board,
    week: { start, end },
    topSize,
    total: rows.length ? Number(rows[0].total) : 0, // số người có mặt trong bảng
    top: rows.filter((r) => Number(r.pos) <= topSize).map(toEntry),
    me: mine ? toEntry(mine) : null,
    reason,
  };
}
