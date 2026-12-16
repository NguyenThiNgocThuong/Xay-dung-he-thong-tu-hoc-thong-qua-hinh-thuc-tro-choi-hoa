import pool from '../config/db.js';
import ApiError from '../utils/ApiError.js';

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
    xp: u.total_xp,
    coins: u.coins,
    streak: u.current_streak,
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

export const toSettings = (s) => ({
  focusMinutes: s.focus_minutes,
  shortBreakMinutes: s.short_break_minutes,
  longBreakMinutes: s.long_break_minutes,
  sessionsBeforeLongBreak: s.sessions_before_long_break,
  soundEnabled: Boolean(s.sound_enabled),
});
