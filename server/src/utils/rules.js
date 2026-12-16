import config from '../config/gamification.config.js';

// Các hàm thuần của luật trò chơi hóa, tách khỏi CSDL để kiểm thử được

// Ngày theo giờ máy, dạng YYYY-MM-DD khớp cột DATE
export const dateString = (date = new Date()) => date.toLocaleDateString('sv-SE');

export function previousDay(day) {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return dateString(d);
}

// Chuỗi ngày sau khi học vào ngày `today`: học liên tiếp thì +1, đứt quãng thì về 1, cùng ngày thì giữ nguyên
export function nextStreak({ lastDate, today, current, longest }) {
  let streak;
  if (lastDate === today) streak = Math.max(current, 1);
  else if (lastDate === previousDay(today)) streak = current + 1;
  else streak = 1;
  return { current: streak, longest: Math.max(longest, streak), changed: lastDate !== today };
}

// Cấp cao nhất có min_xp <= tổng XP. `levels` đã sắp theo min_xp tăng dần
export function levelForXp(levels, xp) {
  let found = levels[0];
  for (const level of levels) if (level.min_xp <= xp) found = level;
  return found;
}

// Thưởng của một phiên hoàn thành: XP có trần theo ngày, xu theo số phút học
export function sessionReward(actualMinutes, xpEarnedToday) {
  const rawXp = actualMinutes * config.xp.perMinute;
  const xp = Math.max(0, Math.min(rawXp, config.xp.dailyCapFromSessions - xpEarnedToday));
  const coins = Math.floor(actualMinutes / config.coins.minutesPerCoin);
  return { xp, coins };
}

// Số phút thực học: tính từ giờ server, không vượt số phút dự kiến
export function elapsedMinutes(startedAt, plannedMinutes, now = new Date()) {
  const started = new Date(String(startedAt).replace(' ', 'T'));
  const minutes = Math.floor((now - started) / 60000);
  return Math.max(0, Math.min(minutes, plannedMinutes));
}

// Giai đoạn thú cưng theo cấp: giai đoạn cao nhất có cấp tối thiểu <= cấp hiện tại
export function petStageForLevel(level) {
  const entries = Object.entries(config.pet.stageMinLevel);
  return entries.filter(([, min]) => level >= min).at(-1)[0];
}
