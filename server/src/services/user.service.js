/**
 * TẬP TIN: services/user.service.js – hồ sơ người dùng.
 * VAI TRÒ: gom thông tin tài khoản + chỉ số trò chơi hóa (cấp, XP, xu, chuỗi ngày, nước, phút học hôm nay) thành
 *   object `user` mà client hiển thị ở thanh chỉ số; chuyển cài đặt Pomodoro sang dạng client.
 */
import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { breaksFor, streakNow, timeScaleFor } from '../utils/rules.js';

// Hồ sơ trả về client: thông tin tài khoản, chỉ số trò chơi hóa và tiến độ hôm nay
export async function getProfile(userId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT u.*, r.name AS role, l.name AS level_name, l.min_xp AS level_min_xp,
            (SELECT min_xp FROM levels WHERE id = u.level_id + 1) AS next_min_xp,
            (SELECT COALESCE(SUM(actual_minutes), 0) FROM study_sessions
              WHERE user_id = u.id AND status = 'completed' AND DATE(started_at) = CURDATE()) AS today_minutes
       FROM users u
       JOIN roles r ON r.id = u.role_id
       JOIN levels l ON l.id = u.level_id
      WHERE u.id = ?`,
    [userId],
  );
  if (rows.length === 0) throw new ApiError(404, 'Không tìm thấy người dùng');
  return toProfile(rows[0]);
}

// Chuyển dòng users (+ cấp) thành hồ sơ gửi client, không bao giờ trả password_hash
export function toProfile(u) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    avatar: u.avatar,
    dailyGoalMinutes: u.daily_goal_minutes,
    role: u.role,
    status: u.status,
    emailVerified: u.status !== 'pending',
    timeScale: timeScaleFor(u.email), // > 1: tài khoản demo chạy thời gian ảo
    xp: u.total_xp,
    coins: u.coins,
    streak: streakNow(u.current_streak, u.last_study_date),
    longestStreak: u.longest_streak,
    lastStudyDate: u.last_study_date,
    level: {
      id: u.level_id,
      name: u.level_name,
      minXp: u.level_min_xp,
      nextMinXp: u.next_min_xp, // null nếu đã ở cấp cao nhất
    },
    todayMinutes: Number(u.today_minutes),
    createdAt: u.created_at,
  };
}

// Chuyển dòng pomodoro_settings thành object camelCase cho client
// Giờ nghỉ luôn suy ra từ số phút học (breaksFor), cột trong bảng chỉ lưu lại kết quả ở lần lưu gần nhất
export const toSettings = (s) => {
  const breaks = breaksFor(s.focus_minutes);
  return {
    focusMinutes: s.focus_minutes,
    shortBreakMinutes: breaks.short,
    longBreakMinutes: breaks.long,
    sessionsBeforeLongBreak: breaks.sessionsBeforeLong,
    soundEnabled: Boolean(s.sound_enabled),
  };
};

// Tua thời gian 1 ngày cho tài khoản demo: lùi mọi mốc thời gian của tài khoản 24 giờ (phiên học, phần thưởng, cây,
// thú cưng, ngày học gần nhất) như thể đã qua một ngày, để xem cây khát/héo, thú cưng đói/buồn, chuỗi ngày, trần XP
// ngày mới mà không phải chờ. Chỉ tài khoản trong config.demo.emails gọi được.
export async function skipDemoDay(conn, userId) {
  const day = 'INTERVAL 1 DAY';
  await conn.query(`UPDATE users SET last_study_date = DATE_SUB(last_study_date, ${day}), created_at = DATE_SUB(created_at, ${day}) WHERE id = ?`, [userId]);
  await conn.query(
    `UPDATE study_sessions SET started_at = DATE_SUB(started_at, ${day}), ended_at = DATE_SUB(ended_at, ${day}),
       last_active_at = DATE_SUB(last_active_at, ${day}), paused_at = DATE_SUB(paused_at, ${day}) WHERE user_id = ?`,
    [userId],
  );
  await conn.query(`UPDATE rewards SET created_at = DATE_SUB(created_at, ${day}) WHERE user_id = ?`, [userId]);
  await conn.query(`UPDATE plants SET planted_at = DATE_SUB(planted_at, ${day}), last_watered_at = DATE_SUB(last_watered_at, ${day}) WHERE user_id = ?`, [userId]);
  await conn.query(`UPDATE pets SET last_fed_at = DATE_SUB(last_fed_at, ${day}), created_at = DATE_SUB(created_at, ${day}) WHERE user_id = ?`, [userId]);
}

// Tua về 1 ngày (ngược với skipDemoDay) để lấy lại trạng thái cây/thú cưng trước khi tua, phục vụ kiểm thử.
// Mỗi dòng dời tới tối đa 1 ngày nhưng không vượt quá hiện tại (dòng mới tạo sau khi tua chỉ dời tới "bây giờ"),
// nên không có mốc nào nằm ở tương lai; các cột cùng một dòng dời cùng khoảng để giữ thứ tự (phiên vẫn đủ phút).
// Khoảng dời tính trước trong bảng phụ vì MySQL gán cột từ trái sang phải: tính ngay trong SET thì cột sau
// thấy giá trị đã dời của cột trước.
export async function rewindDemoDay(conn, userId) {
  const DAY = 86400;
  const shiftRows = (table, cols, latest) => conn.query(
    `UPDATE ${table} t JOIN (
       SELECT id, GREATEST(0, LEAST(${DAY}, TIMESTAMPDIFF(SECOND, ${latest}, NOW()))) sec FROM ${table} WHERE user_id = ?
     ) x ON x.id = t.id
     SET ${cols.map((c) => `t.${c} = DATE_ADD(t.${c}, INTERVAL x.sec SECOND)`).join(', ')}`,
    [userId],
  );
  await conn.query(
    `UPDATE users SET last_study_date = LEAST(DATE_ADD(last_study_date, INTERVAL 1 DAY), CURDATE()),
       created_at = LEAST(DATE_ADD(created_at, INTERVAL 1 DAY), NOW()) WHERE id = ?`,
    [userId],
  );
  await shiftRows('study_sessions', ['started_at', 'ended_at', 'last_active_at', 'paused_at'],
    'GREATEST(started_at, COALESCE(ended_at, started_at), COALESCE(last_active_at, started_at), COALESCE(paused_at, started_at))');
  await shiftRows('rewards', ['created_at'], 'created_at');
  await shiftRows('plants', ['planted_at', 'last_watered_at'], 'GREATEST(planted_at, COALESCE(last_watered_at, planted_at))');
  await shiftRows('pets', ['created_at', 'last_fed_at'], 'GREATEST(created_at, COALESCE(last_fed_at, created_at))');
}
