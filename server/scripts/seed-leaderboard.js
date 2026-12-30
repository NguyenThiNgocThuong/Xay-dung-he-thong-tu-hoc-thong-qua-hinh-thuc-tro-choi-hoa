// Tạo người học mẫu cho Bảng xếp hạng (phút học tuần này, tổng XP, chuỗi ngày) để bảng có nhiều người khi demo/chụp hình.
// Chạy: npm run seed:leaderboard   (chạy lại được: các tài khoản bxh*@studygarden.vn cũ bị xóa và tạo lại; mật khẩu 123456)
// Nên chạy sau seed:test để test@studygarden.vn (475 phút tuần này, chuỗi 6 ngày) đứng giữa bảng:
//   - có người đồng hạng với tài khoản test (cùng 475 phút, cùng chuỗi 6 ngày) để thấy đồng điểm thì đồng hạng;
//   - có người chuỗi đã đứt chỉ xuất hiện ở bảng XP;
//   - có một tài khoản chưa xác minh và một tài khoản bị khóa điểm rất cao nhưng không được xếp hạng.
// Dữ liệu khớp luật chơi: XP chỉ đến từ phiên học (1 XP/phút, mỗi ngày không quá trần XP từ phiên), mỗi phiên có phần thưởng
// trong rewards; tổng XP = tổng phút đã học; chuỗi ngày, chuỗi dài nhất và ngày học gần nhất suy ra từ lịch sử phiên.
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../src/config/db.js';
import config from '../src/config/gamification.config.js';
import { addDays, dateString, petLevel, petStageForLevel, weekRange } from '../src/utils/rules.js';

const PASSWORD = '123456';
const DOMAIN = '@studygarden.vn';
const HOUR = 60 * 60 * 1000;
const STEP = 25; // phiên học mẫu dài 25 hoặc 50 phút

// [tên hiển thị, cấp, phút học tuần này, chuỗi ngày, học lần cuối cách đây mấy ngày, loài mang theo, trạng thái]
// Chuỗi đã đứt (học lần cuối trước hôm qua) không có trong bảng chuỗi ngày dù current_streak còn ghi số cũ
const LEARNERS = [
  ['Trần Minh Khoa', 24, 640, 15, 0, 'cat'],
  ['Lê Thu Hà', 22, 520, 21, 0, 'cat'],
  ['Phạm Gia Bảo', 18, 475, 9, 0, 'hamster'],
  ['Nguyễn Hoàng Anh', 21, 410, 6, 1, 'cat'],
  ['Võ Ngọc Mai', 15, 360, 4, 0, 'hamster'],
  ['Đặng Quốc Huy', 12, 300, 12, 0, 'dog'],
  ['Bùi Khánh Linh', 25, 250, 3, 1, 'cat'],
  ['Huỳnh Đức Tài', 10, 180, 2, 0, 'dog'],
  ['Phan Thanh Trúc', 8, 120, 1, 0, 'hamster'],
  ['Ngô Bảo Ngọc', 6, 75, 1, 0, 'hamster'],
  ['Lý Tuấn Kiệt', 4, 50, 1, 1, 'dog'],
  ['Mai Phương Thảo', 2, 25, 1, 0, 'bunny'],
  ['Đỗ Nhật Nam', 14, 0, 30, 8, 'dog'], // chuỗi 30 ngày đã đứt từ tuần trước: chỉ có trong bảng XP
  ['Trịnh Gia Hân', 3, 0, 2, 12, 'bunny'], // nghỉ học gần hai tuần: chỉ có trong bảng XP
  // Không được xếp hạng dù điểm cao
  ['Tài khoản chưa xác minh', 26, 900, 25, 0, 'cat', 'pending'],
  ['Tài khoản bị khóa', 27, 800, 40, 0, 'cat', 'locked'],
];

// Số ngẫu nhiên có hạt giống để chạy lại seed vẫn ra cùng một bộ số liệu
function seededRandom(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

// Tổng XP mục tiêu: đủ cấp n là 50 n (n-1), cộng thêm phần lẻ dưới khoảng cách tới cấp kế (100 n) để không ai bằng XP
// mà vẫn đúng cấp đã định; làm tròn theo phiên 25 phút cho dễ chia
const targetXp = (level, i) => 50 * level * (level - 1) + STEP * ((i * 7) % Math.max(1, Math.floor((100 * level) / STEP) - 1));

// Lịch học của một người: Map ngày -> số phút. Thứ tự dựng:
//   1. các ngày của chuỗi (kết thúc ở ngày học cuối) mỗi ngày ít nhất 25 phút, ngày ngay trước chuỗi bỏ trống;
//   2. phút học tuần này rải trên các ngày đã qua của tuần (không sau ngày học cuối, không vào ngày trống);
//   3. phần XP còn lại rải lùi về trước ngày trống và trước tuần này, có ngày nghỉ ngẫu nhiên; mỗi ngày không quá trần XP từ phiên.
function studyPlan({ weekMinutes, streak, lastDays }, total, today, rand) {
  const cap = config.xp.dailyCapFromSessions;
  const lastDay = addDays(today, -lastDays);
  const gapDay = addDays(lastDay, -streak);
  const { start: weekStart } = weekRange(today);
  const plan = new Map();
  const add = (day, min) => plan.set(day, (plan.get(day) ?? 0) + min);

  for (let k = 0; k < streak; k++) add(addDays(lastDay, -k), STEP);
  const weekDays = [];
  for (let d = weekStart; d <= today; d = addDays(d, 1)) if (d <= lastDay && d !== gapDay && d > gapDay) weekDays.push(d);
  let weekLeft = weekMinutes - weekDays.reduce((s, d) => s + (plan.get(d) ?? 0), 0);
  for (let i = 0; weekLeft > 0 && weekDays.length; i++) {
    const day = weekDays[i % weekDays.length];
    const len = Math.min(weekLeft, rand() < 0.4 ? 2 * STEP : STEP, cap - (plan.get(day) ?? 0));
    if (len > 0) add(day, len);
    weekLeft -= Math.max(len, 0);
    if (i > 10000) break;
  }
  // Ngày trong chuỗi nằm trước tuần này thì học thêm cho tự nhiên
  for (const [day, min] of plan) if (day < weekStart) plan.set(day, min + STEP * Math.floor(rand() * 5));

  let left = total - [...plan.values()].reduce((s, m) => s + m, 0);
  // Lùi về trước cả ngày trống lẫn đầu tuần này để phút học tuần này giữ đúng số đã định
  let day = addDays(gapDay < weekStart ? gapDay : weekStart, -1);
  while (left > 0) {
    if (rand() > 0.2) {
      const min = Math.min(left, STEP * (2 + Math.floor(rand() * (cap / STEP - 2))));
      add(day, min);
      left -= min;
    }
    day = addDays(day, -1);
  }
  return plan;
}

// Chuỗi dài nhất trong lịch học (số ngày liền nhau có học)
function longestRun(days) {
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((d, i) => {
    run = i && addDays(sorted[i - 1], 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

// Chia số phút của một ngày thành các phiên 25/50 phút (phần lẻ dưới 25 phút gộp vào phiên cuối), kết thúc lùi dần từ 21 giờ;
// hôm nay thì các phiên xong trước giờ hiện tại
function daySessions(day, minutes, now, rand) {
  const lens = [];
  let left = minutes;
  while (left > 0) {
    const len = left >= 2 * STEP && rand() < 0.4 ? 2 * STEP : Math.min(STEP, left);
    if (len < STEP && lens.length) lens[lens.length - 1] += len;
    else lens.push(len);
    left -= len;
  }
  let end = new Date(`${day}T21:00:00`).getTime();
  if (end > now.getTime()) end = now.getTime() - 30 * 60 * 1000;
  return lens.map((len) => {
    const s = { start: new Date(end - len * 60 * 1000), end: new Date(end), minutes: len };
    end -= (len + 30 + Math.floor(rand() * 90)) * 60 * 1000; // nghỉ 30 phút tới 2 giờ giữa hai phiên
    return s;
  });
}

async function seed() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const [[role]] = await pool.query("SELECT id FROM roles WHERE name = 'learner'");
  const [levels] = await pool.query('SELECT id, min_xp FROM levels ORDER BY min_xp');
  const now = new Date();
  const today = dateString(now);
  const rand = seededRandom(20261226);

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM users WHERE email LIKE ?', [`bxh%${DOMAIN}`]);
    for (const [i, [name, lv, weekMinutes, streak, lastDays, species, status = 'active']] of LEARNERS.entries()) {
      const plan = studyPlan({ weekMinutes, streak, lastDays }, targetXp(lv, i), today, rand);
      const days = [...plan.keys()].sort();
      const totalXp = [...plan.values()].reduce((s, m) => s + m, 0) * config.xp.perMinute;
      const level = levels.filter((l) => l.min_xp <= totalXp).at(-1);
      const [u] = await conn.query(
        `INSERT INTO users (role_id, level_id, email, password_hash, display_name, total_xp, coins,
           current_streak, longest_streak, last_study_date, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 200, ?, ?, ?, ?, ?)`,
        [role.id, level.id, `bxh${String(i + 1).padStart(2, '0')}${DOMAIN}`, passwordHash, name, totalXp,
          streak, Math.max(streak, longestRun(days)), days.at(-1), status, new Date(`${addDays(days[0], -1)}T08:00:00`)],
      );
      const userId = u.insertId;
      await conn.query('INSERT INTO pomodoro_settings (user_id) VALUES (?)', [userId]);

      // Phiên học và phần thưởng phiên (gom một câu lệnh mỗi loại; id phiên chèn hàng loạt là dãy liên tiếp)
      const sessions = days.flatMap((d) => daySessions(d, plan.get(d), now, rand));
      const [ins] = await conn.query(
        'INSERT INTO study_sessions (user_id, planned_minutes, actual_minutes, started_at, last_active_at, ended_at, status) VALUES ?',
        [sessions.map((s) => [userId, s.minutes, s.minutes, s.start, s.end, s.end, 'completed'])],
      );
      await conn.query('INSERT INTO rewards (user_id, source_type, source_id, xp, coins, content, created_at) VALUES ?', [
        sessions.map((s, k) => [userId, 'session', ins.insertId + k, s.minutes * config.xp.perMinute, Math.floor(s.minutes / config.coins.minutesPerCoin),
          `Hoàn thành phiên học ${s.minutes} phút`, s.end]),
      ]);

      // Bé mang theo lớn theo số phút học (loài phải mở khóa ở cấp này, không thì bảng hiện bé mặc định)
      const info = config.pet.species.find((s) => s.id === species);
      const growth = Math.round(totalXp / config.xp.perMinute / 2); // bé mới mang theo khoảng nửa thời gian học
      await conn.query(
        `INSERT INTO pets (user_id, name, species, is_carried, stage, satiety, growth_points, last_fed_at)
         VALUES (?, ?, ?, 1, ?, 80, ?, ?)`,
        [userId, info.defaultName, species, petStageForLevel(petLevel(growth).level), growth, now],
      );
      if (level.id !== lv) console.warn(`  ${name}: cấp ${level.id} khác cấp định sẵn ${lv}`);
    }
  });
  console.log(`Đã tạo ${LEARNERS.length} người học mẫu cho bảng xếp hạng: bxh01..bxh${LEARNERS.length}${DOMAIN} / ${PASSWORD}`);
}

try {
  await seed();
} catch (err) {
  console.error('Seed thất bại:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
