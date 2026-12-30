/**
 * TẬP TIN: utils/rules.js – các HÀM THUẦN của luật trò chơi hóa (không đụng CSDL, có test ở server/tests/).
 * VAI TRÒ: "bộ não" tính toán của hệ thống; service lấy dữ liệu từ CSDL rồi gọi các hàm này để quyết định.
 * CÁC NHÓM HÀM:
 *   - Chuỗi ngày & cấp: nextStreak, levelForXp.
 *   - Phiên học: sessionSeconds/sessionMinutes (tính phút từ giờ server, trừ tạm dừng, cắt ở lần hỏi chưa trả lời),
 *     activeUntil, sessionReward (XP/xu có trần ngày + kỹ năng thú cưng), chainOf (chuỗi phiên),
 *     milestoneReward (thưởng mốc 25 phút cộng dồn), deepFocusBonus (phiên dài), taskEarnsReward/goalEarnsReward (chống tự bấm xong để lấy thưởng).
 *   - Thú cưng: petLevel, petStageForLevel, satietyNow/homeSatietyNow (độ no giảm theo thời gian), petMood, accessoryFits, foodFits,
 *     slotsClash (hai phụ kiện tranh chỗ đeo), carriedSpecies.
 *   - Khu vườn: plantStateNow (giai đoạn, ẩm/khát/héo tính tại thời điểm đọc), plantStageFor, sessionWater,
 *     harvestCoins, gardenSizeForLevel, checkSlot (ô có trồng được không).
 *   - Thống kê (Đợt 4): addDays, weekRange (tuần bắt đầu Thứ Hai), fillDays (điền ngày trống), summarizeDays, percentChange.
 *   - Chợ nông sản: cropKeyOf.
 * SỬA KHI: đổi CÁCH tính luật (đổi con số thì sửa gamification.config.js). Sửa xong chạy `npm test` trong server/.
 */
import config from '../config/gamification.config.js';

// Các hàm thuần của luật trò chơi hóa, tách khỏi CSDL để kiểm thử được

// Ngày theo giờ máy, dạng YYYY-MM-DD khớp cột DATE
export const dateString = (date = new Date()) => date.toLocaleDateString('sv-SE');

// Ngày liền trước của một ngày YYYY-MM-DD (dùng để biết học có liên tiếp không)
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

// Chuỗi ngày để hiển thị: users.current_streak chỉ ghi lại khi học phiên kế tiếp, nên không học từ hôm qua là đã đứt (0).
// Hôm nay chưa học nhưng hôm qua có học thì chuỗi vẫn còn
export const streakNow = (current, lastDate, today = dateString()) => (lastDate && lastDate >= previousDay(today) ? current : 0);

// Cấp cao nhất có min_xp <= tổng XP. `levels` đã sắp theo min_xp tăng dần
export function levelForXp(levels, xp) {
  let found = levels[0];
  for (const level of levels) if (level.min_xp <= xp) found = level;
  return found;
}

// Phần tăng thêm của một đại lượng cộng dồn khi số phút trong chuỗi đi từ `before` tới `after`. Mọi phần thưởng của phiên
// tính bằng cách này nên chia 100 phút thành mấy phiên cũng được thưởng như nhau, phút lẻ dồn sang phiên sau.
const gained = (total, before, after) => total(after) - total(before);

// Thưởng của một phiên hoàn thành: XP có trần theo ngày, xu theo số phút học.
// perk (kỹ năng của thú cưng mang theo, xem config.pet.species) cộng thêm % XP hoặc % xu; bonusXp/bonusCoins là phần cộng thêm thực nhận.
// before: số phút đã học trong chuỗi trước phiên này
export function sessionReward(actualMinutes, xpEarnedToday, perk = null, before = 0) {
  const after = before + actualMinutes;
  const room = Math.max(0, config.xp.dailyCapFromSessions - xpEarnedToday);
  const percent = (type) => (perk?.type === type ? perk.percent / 100 : 0);
  const xpAt = (m) => m * config.xp.perMinute;
  const coinsAt = (m) => Math.floor(m / config.coins.minutesPerCoin);
  const baseXp = gained(xpAt, before, after);
  const rawXp = baseXp + gained((m) => Math.round(xpAt(m) * percent('xpBonus')), before, after);
  const xp = Math.min(rawXp, room);
  const bonusCoins = gained((m) => Math.round(coinsAt(m) * percent('coinBonus')), before, after);
  return { xp, coins: gained(coinsAt, before, after) + bonusCoins, bonusXp: xp - Math.min(baseXp, room), bonusCoins };
}

// Hệ số thưởng phiên theo độ no của bé mang theo (pet.hungerPenalty): 1 khi no từ mức trung bình trở lên
// hoặc không có bé; trả { rate, below } để giao diện báo lý do
export function hungerRate(satiety) {
  if (satiety == null) return { rate: 1, below: null };
  const tier = [...config.pet.hungerPenalty].sort((a, b) => a.below - b.below).find((t) => satiety < t.below);
  return tier ? { rate: tier.rate, below: tier.below } : { rate: 1, below: null };
}

// Số phút tính cho thú cưng lớn lên sau phiên (kỹ năng petGrowthBonus cộng thêm %)
export function sessionGrowth(actualMinutes, perk = null, before = 0) {
  if (perk?.type !== 'petGrowthBonus') return actualMinutes;
  return actualMinutes + gained((m) => Math.round((m * perk.percent) / 100), before, before + actualMinutes);
}

// Bé thú cưng trong bộ sưu tập (config.pet.species); không tồn tại thì null
export const speciesInfo = (id) => config.pet.species.find((s) => s.id === id) ?? null;

// Phụ kiện có hợp với bé không (pet.species[].unfitAccessories)
export const accessoryFits = (species, modelKey) => !(speciesInfo(species)?.unfitAccessories ?? []).includes(modelKey);

// Thức ăn có hợp với loài không (pet.speciesFood: món riêng chỉ đúng loài ăn được, món chung ai cũng ăn)
export const foodFits = (species, modelKey) => {
  const only = config.pet.speciesFood[modelKey];
  return !only || only === species;
};

// Giai đoạn này ăn được món này không: bé còn non chỉ uống sữa (pet.youngStages, pet.youngFood)
export const stageCanEat = (stage, modelKey) => !config.pet.youngStages.includes(stage) || config.pet.youngFood.includes(modelKey);

// Vì sao một vật phẩm không được bán: 'gift' (quà mốc thú cưng độc quyền), 'harvest' (chậu hoa chỉ có từ thu hoạch),
// 'retired' (tính năng hoặc phong cảnh đã bỏ, không còn mô hình); null = bán được, admin tự bật/tắt
export function saleLock(modelKey, categoryCode) {
  const { pet, gardenDecor, shop } = config;
  if (shop.retiredCategories.includes(categoryCode)) return 'retired';
  if (categoryCode === config.market.category) return 'produce'; // nông sản chỉ có từ thu hoạch, bán ở Chợ
  const themes = { pet_theme: pet.yard, garden_theme: gardenDecor }[categoryCode];
  if (themes && !themes.themes.some((t) => themes.themePrefix + t === modelKey)) return 'retired';
  if (pet.milestones.some((m) => m.reward.item === modelKey)) return 'gift';
  return modelKey.startsWith(pet.decor.harvestPrefix) ? 'harvest' : null;
}

// Chỗ đeo của phụ kiện (pet.accessorySlots) và hai món có tranh chỗ nhau không (không đeo cùng lúc được)
export const accessorySlots = (modelKey) => config.pet.accessorySlots[modelKey] ?? ['other'];
export const slotsClash = (a, b) => accessorySlots(a).some((s) => accessorySlots(b).includes(s));

// Bé đang mang theo có hiệu lực: chưa đủ cấp mở khóa (dữ liệu cũ) thì coi như mang bé mặc định
export function carriedSpecies(id, userLevel) {
  const info = speciesInfo(id);
  return info && userLevel >= info.unlockLevel ? info : speciesInfo(config.pet.defaultSpecies);
}

const toMs = (v) => (v instanceof Date ? v.getTime() : new Date(String(v).replace(' ', 'T')).getTime());

// Thời điểm cuối cùng được tính khi người học chưa xác nhận lại: quá hạn hỏi "còn học không" (checkInEvery)
// cộng thời gian chờ trả lời (checkInGrace) mà chưa xác nhận thì chỉ tính tới lúc hỏi
// scale: tốc độ thời gian ảo của tài khoản demo (1 = thời gian thật); mốc phút trong luật tính theo thời gian ảo
export function activeUntil(lastActiveMs, nowMs, scale = 1) {
  const { checkInEveryMinutes: every, checkInGraceMinutes: grace } = config.session;
  if (!every) return nowMs; // không hỏi giữa phiên: tính tới hiện tại
  return nowMs > lastActiveMs + ((every + grace) * 60000) / scale ? lastActiveMs + (every * 60000) / scale : nowMs;
}

// Số giây học được tính của phiên (s là dòng study_sessions): tính từ giờ server, trừ thời gian tạm dừng,
// dừng ở lần hỏi chưa được trả lời, không vượt số phút dự kiến (planned_minutes; chế độ Dòng chảy nâng lên maxMinutes)
// scale: thời gian ảo của tài khoản demo (paused_seconds đã lưu theo giây ảo)
export function sessionSeconds(s, now = new Date(), scale = 1) {
  const start = toMs(s.started_at);
  const lastActive = s.last_active_at ? toMs(s.last_active_at) : start;
  const end = s.paused_at ? toMs(s.paused_at) : activeUntil(lastActive, now.getTime(), scale);
  const secs = Math.floor(((end - start) * scale) / 1000) - (s.paused_seconds ?? 0);
  return Math.max(0, Math.min(secs, s.planned_minutes * 60));
}
export const sessionMinutes = (s, now = new Date(), scale = 1) => Math.floor(sessionSeconds(s, now, scale) / 60);

// Giờ nghỉ phù hợp với phiên `focus` phút: { short, long } phút và số phiên trước mỗi lần nghỉ dài
export function breaksFor(focus) {
  const b = config.session.breaks;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(v)));
  const short = clamp(focus / b.focusPerRest, b.minShort, b.maxShort);
  return {
    short,
    long: clamp(short * b.longFactor, b.minLong, b.maxLong),
    sessionsBeforeLong: clamp(b.longEveryMinutes / focus, b.minSessions, b.maxSessions),
  };
}

// Số mốc thưởng (session.milestoneMinutes) đạt được với `minutes` phút học cộng dồn
export const milestonesAt = (minutes) => Math.floor(minutes / config.session.milestoneMinutes);

// Số phút nghỉ được gợi ý sau khi học liền `runMinutes` phút: restPerMilestone phút mỗi mốc, không ít hơn giờ nghỉ ngắn,
// tối đa maxRestMinutes
export function chainRestMinutes(runMinutes, shortBreak) {
  const c = config.session.chain;
  return Math.min(c.maxRestMinutes, Math.max(shortBreak, milestonesAt(runMinutes) * c.restPerMilestone));
}
// Nghỉ tối đa bấy nhiêu phút mà vẫn giữ chuỗi: nghỉ theo gợi ý, hoặc tới hết giờ nghỉ dài (breaksFor)
export const chainKeepMinutes = (runMinutes, breaks) => Math.max(breaks.long, chainRestMinutes(runMinutes, breaks.short));

// Chuỗi học sau khi học phiên `session` (các phiên `previous` xếp cũ trước, mới sau). Phiên bắt đầu ngay sau phiên trước
// (trong thời gian chờ xác nhận) là học liền; bắt đầu trong giờ nghỉ cho phép thì vẫn giữ chuỗi nhưng tính lại phần học
// liền; nghỉ lâu hơn thì chuỗi mới.
// Trả về { sessions, minutes } của cả chuỗi và { runSessions, runMinutes } tính từ lần nghỉ gần nhất.
// Thời gian chờ xác nhận là giây thật (người dùng phản ứng); giờ nghỉ chạy theo thời gian ảo `scale`.
export function chainOf(previous, session, breaks, scale = 1) {
  const c = config.session.chain;
  const quick = (c.confirmGraceSeconds + c.gapSlackSeconds) * 1000;
  let chain = null;
  for (const s of [...previous, session]) {
    const minutes = s.actual_minutes;
    const gap = chain ? toMs(s.started_at) - chain.endedAt : Infinity;
    const kept = gap >= -60000 && gap <= quick + (chainKeepMinutes(chain?.runMinutes ?? 0, breaks) * 60000) / scale;
    const straight = kept && gap <= quick;
    chain = {
      sessions: (kept ? chain.sessions : 0) + 1,
      minutes: (kept ? chain.minutes : 0) + minutes,
      runSessions: (straight ? chain.runSessions : 0) + 1,
      runMinutes: (straight ? chain.runMinutes : 0) + minutes,
      endedAt: s.ended_at ? toMs(s.ended_at) : null,
    };
  }
  const { endedAt, ...result } = chain;
  return result;
}

// Thưởng chuyên cần của mốc thứ `n` trong chuỗi (mức cao nhất có from <= n), mốc đầu thì null
export const chainBonus = (n) => config.session.chain.bonus.filter((b) => n >= b.from).at(-1) ?? null;
// Các mốc đạt được khi số phút trong chuỗi đi từ `before` tới `after`: số mốc và tổng thưởng chuyên cần
export function milestoneReward(before, after) {
  const result = { milestones: gained(milestonesAt, before, after), coins: 0, water: 0 };
  for (let n = milestonesAt(before) + 1; n <= milestonesAt(after); n++) {
    const b = chainBonus(n);
    result.coins += b?.coins ?? 0;
    result.water += b?.water ?? 0;
  }
  return result;
}

// Mốc thưởng tập trung sâu cao nhất đạt được (session.deepFocus), chưa đạt mốc nào thì null
export const deepFocusBonus = (minutes) => config.session.deepFocus.filter((t) => minutes >= t.minutes).at(-1) ?? null;

// Tốc độ thời gian của tài khoản (config.demo): tài khoản demo chạy nhanh timeScale lần, còn lại 1
export const timeScaleFor = (email) => (config.demo.emails.includes(String(email).toLowerCase()) ? config.demo.timeScale : 1);

// Chống ăn gian khi tự bấm xong: nhiệm vụ phải có phiên học hợp lệ, mục tiêu phải có nhiệm vụ và mọi nhiệm vụ đều đã học
export const taskEarnsReward = (task) => (task.done_pomodoros ?? 0) >= config.xp.minSessionsPerTask;
export const goalEarnsReward = (tasks) => tasks.length > 0 && tasks.every(taskEarnsReward);

// Giai đoạn thú cưng theo cấp: giai đoạn cao nhất có cấp tối thiểu <= cấp hiện tại
export function petStageForLevel(level) {
  const entries = Object.entries(config.pet.stageMinLevel);
  return entries.filter(([, min]) => level >= min).at(-1)[0];
}

// ---------- Thú cưng và khu vườn (Đợt 3) ----------

const DAY_MS = 24 * 60 * 60 * 1000;

// Chuỗi DATETIME/DATE của MySQL (giờ máy) -> Date
export function parseDateTime(value) {
  if (value instanceof Date) return value;
  const s = String(value);
  return new Date(s.length === 10 ? `${s}T00:00:00` : s.replace(' ', 'T'));
}

// Số ngày lịch giữa hai ngày YYYY-MM-DD (b - a)
export function daysBetween(a, b) {
  return Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / DAY_MS);
}

// Cấp thú cưng và % tiến độ lên cấp kế: cấp = 1 + số giờ học / hoursPerLevel (growthPoints là số phút)
export function petLevel(growthPoints) {
  const perLevel = 60 * config.pet.hoursPerLevel;
  return { level: 1 + Math.floor(growthPoints / perLevel), percent: ((growthPoints % perLevel) / perLevel) * 100 };
}

// Độ no hiện tại: giá trị đã lưu trừ dần theo thời gian kể từ lần lưu (giảm đều lossPerDay mỗi ngày, không dưới floor).
// Mặc định là luật của bé đang mang theo; bé ở nhà dùng homeSatietyNow. Đã thấp hơn floor từ trước thì giữ nguyên,
// không tự tăng lên.
export function satietyNow(satiety, since, now = new Date(), { lossPerDay = config.pet.satietyLossPerDay, floor = 0 } = {}) {
  if (!since) return satiety;
  const lost = Math.floor(((now - parseDateTime(since)) / DAY_MS) * lossPerDay);
  const value = Math.max(Math.min(satiety, floor), satiety - Math.max(0, lost));
  return Math.max(0, Math.min(config.pet.maxSatiety, value));
}

// Độ no của bé ở nhà: đói chậm hơn và dừng ở mức sàn
export const homeSatietyNow = (satiety, since, now = new Date()) =>
  satietyNow(satiety, since, now, { lossPerDay: config.pet.homeSatietyLossPerDay, floor: config.pet.homeSatietyFloor });

// Tâm trạng: lâu không học thì buồn (ưu tiên), đói thì đói, vừa học gần đây thì vui, còn lại bình thường.
// Chưa học lần nào thì tính số ngày từ lúc nhận thú cưng.
export function petMood({ satiety, lastStudyDate, createdDate, today = dateString() }) {
  const idle = daysBetween(lastStudyDate || createdDate, today);
  if (idle >= config.pet.sadAfterIdleDays) return 'sad';
  if (satiety < config.pet.hungryBelow) return 'hungry';
  if (lastStudyDate && idle <= config.pet.happyWithinDays) return 'happy';
  return 'normal';
}

export const PLANT_STAGES = Object.keys(config.plant.stageWaterings); // seed -> bloom, theo thứ tự tăng dần

// Giai đoạn cây theo số lần tưới hợp lệ
export function plantStageFor(watered) {
  return PLANT_STAGES.filter((s) => watered >= config.plant.stageWaterings[s]).at(-1);
}

// Trạng thái cây ở thời điểm `now` (không ghi CSDL; lần tưới kế tiếp mới lưu lại):
//  - moist: vừa tưới trong moistHours giờ (tưới lại lúc này không tốn nước, không lớn thêm)
//  - thirsty: quá thirstyAfterDays ngày chưa tưới; withered: quá witherAfterDays ngày, ngừng lớn
//  - đang héo, cứ thêm regressEveryDays ngày thì thụt một giai đoạn (số lần tưới lùi về mốc giai đoạn đó), không thấp hơn
//    Nảy mầm (cây còn là hạt thì vẫn là hạt)
//  - dead: đã ở giai đoạn thấp nhất mà tới kỳ thụt kế tiếp vẫn không được tưới; không cứu được, chỉ dọn đi (mất hạt)
//  - daysToDeath: số ngày còn lại trước khi chết nếu không tưới (0 khi đã chết)
//  - nextStage / toNext: giai đoạn kế tiếp và số lần tưới còn thiếu (null khi đã ra hoa)
export function plantStateNow({ watered, lastWateredAt, plantedAt }, now = new Date()) {
  const p = config.plant;
  const hours = Math.max(0, (now - parseDateTime(lastWateredAt || plantedAt)) / (60 * 60 * 1000));
  const idleDays = Math.floor(hours / 24);
  const witherDays = p.witherAfterDays;
  const withered = idleDays >= witherDays;
  const steps = withered ? Math.floor((idleDays - witherDays) / p.regressEveryDays) : 0;
  const was = PLANT_STAGES.indexOf(plantStageFor(watered));
  const lowest = Math.min(was, 1);
  const index = Math.max(lowest, was - steps);
  const dead = steps > was - lowest;
  const stage = PLANT_STAGES[index];
  const effective = index < was ? p.stageWaterings[stage] : watered;
  const nextStage = dead ? null : (PLANT_STAGES[index + 1] ?? null);
  return {
    stage,
    watered: effective,
    moist: !!lastWateredAt && !withered && hours < p.moistHours,
    thirsty: !withered && idleDays >= p.thirstyAfterDays,
    withered,
    dead,
    daysToDeath: Math.max(0, witherDays + (was - lowest + 1) * p.regressEveryDays - idleDays),
    idleDays,
    nextStage,
    toNext: nextStage ? p.stageWaterings[nextStage] - effective : null,
  };
}

// Số giọt nước nhận được sau một phiên học `minutes` phút; before: số phút đã học trong chuỗi trước phiên này
export const sessionWater = (minutes, before = 0) =>
  gained((m) => Math.floor(m / config.plant.water.minutesPerDrop), before, before + minutes);

// Xu nhận khi thu hoạch cây có giá hạt `seedPrice`
export function harvestCoins(seedPrice) {
  const h = config.plant.harvest;
  return Math.round(Math.max(h.minCoins, seedPrice * h.coinRate));
}

// Vùng cols x rows đang mở của khu vườn chính theo cấp người dùng
export function gardenSizeForLevel(level) {
  return config.plant.expansion.filter((e) => level >= e.level).at(-1) ?? config.plant.expansion[0];
}

// Ô (x, y) của khu `zone` có trồng được ở cấp `level` không. Lý do lỗi trả về dạng chuỗi để báo cho người dùng.
export function checkSlot(level, zone, x, y) {
  if (zone === config.plant.mainZone) {
    const max = config.plant.expansion.at(-1);
    const { cols, rows } = gardenSizeForLevel(level);
    const cx = (max.cols - 1) / 2;
    const cy = (max.rows - 1) / 2;
    if (x < 0 || y < 0 || x >= max.cols || y >= max.rows) return 'Ô không nằm trong khu vườn';
    if (Math.abs(x - cx) > (cols - 1) / 2 || Math.abs(y - cy) > (rows - 1) / 2) return 'Ô này chưa mở khóa, hãy lên cấp để mở rộng vườn';
    if (config.plant.blockedSlots.some(([bx, by]) => bx === x && by === y)) return 'Ô này sát công trình, không trồng được';
    return null;
  }
  const area = config.plant.zones.find((z) => z.id === zone);
  if (!area) return 'Khu vực không tồn tại';
  if (level < area.level) return `Khu vực này mở ở cấp ${area.level}`;
  if (x < 0 || y < 0 || x >= area.cols || y >= area.rows) return 'Ô không nằm trong khu vực';
  return null;
}

// ---------- Trang trí khu vườn ----------

// Cỡ [rộng, sâu] (số ô) của một công trình theo model_key; chưa khai báo thì 1 x 1
export const decorFootprint = (modelKey) => config.gardenDecor.footprint[modelKey] ?? [1, 1];

// Các ô một công trình chiếm khi đặt góc ở (x, y): [[x, y], ...]
export function decorCells(modelKey, x, y) {
  const [w, d] = decorFootprint(modelKey);
  const cells = [];
  for (let dy = 0; dy < d; dy += 1) for (let dx = 0; dx < w; dx += 1) cells.push([x + dx, y + dy]);
  return cells;
}

// Lý do không đặt được công trình ở (zone, x, y) (ô nào chưa mở khóa/ra ngoài khu hay đã bị chiếm), null nếu đặt được.
// taken: Set khóa `${zone}:${x}-${y}` các ô đang có cây hoặc công trình khác
export function checkDecorPlace(level, zone, modelKey, x, y, taken) {
  for (const [cx, cy] of decorCells(modelKey, x, y)) {
    const reason = checkSlot(level, zone, cx, cy);
    if (reason) return decorFootprint(modelKey).join('') === '11' ? reason : `Không đủ chỗ: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
    if (taken.has(`${zone}:${cx}-${cy}`)) return 'Chỗ này đã có cây hoặc công trình khác';
  }
  return null;
}

// ---------- Thống kê (Đợt 4) ----------

// Ngày YYYY-MM-DD cộng n ngày (n âm thì lùi)
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + n);
  return dateString(d);
}

// Tuần chứa ngày `day`, bắt đầu Thứ Hai (khớp lịch tiếng Việt của client)
export function weekRange(day) {
  const offset = (new Date(`${day}T00:00:00`).getDay() + 6) % 7; // T2 = 0 ... CN = 6
  const start = addDays(day, -offset);
  return { start, end: addDays(start, 6) };
}

// Dòng tổng hợp theo ngày (chỉ có ngày có dữ liệu) -> đủ mọi ngày từ start tới end, ngày trống là 0
export function fillDays(start, end, sessionRows = [], rewardRows = []) {
  const byDay = new Map();
  for (let d = start; d <= end; d = addDays(d, 1)) byDay.set(d, { date: d, minutes: 0, sessions: 0, xp: 0, coins: 0 });
  for (const r of sessionRows) {
    const row = byDay.get(String(r.day));
    if (row) Object.assign(row, { minutes: Number(r.minutes) || 0, sessions: Number(r.sessions) || 0 });
  }
  for (const r of rewardRows) {
    const row = byDay.get(String(r.day));
    if (row) Object.assign(row, { xp: Number(r.xp) || 0, coins: Number(r.coins) || 0 });
  }
  return [...byDay.values()];
}

// Tổng của một dãy ngày: phút, phiên, XP, xu, số ngày có học, ngày học nhiều nhất, trung bình phút/ngày
export function summarizeDays(days) {
  const t = { minutes: 0, sessions: 0, xp: 0, coins: 0, studyDays: 0, bestDay: null, averageMinutes: 0 };
  for (const d of days) {
    t.minutes += d.minutes;
    t.sessions += d.sessions;
    t.xp += d.xp;
    t.coins += d.coins;
    if (d.minutes > 0) t.studyDays += 1;
    if (d.minutes > 0 && (!t.bestDay || d.minutes > t.bestDay.minutes)) t.bestDay = { date: d.date, minutes: d.minutes };
  }
  t.averageMinutes = days.length ? Math.round(t.minutes / days.length) : 0;
  return t;
}

// % thay đổi so với kỳ trước; kỳ trước bằng 0 thì không so được (null)
export const percentChange = (current, previous) => (previous > 0 ? Math.round(((current - previous) / previous) * 100) : null);

// ---- Xem quảng cáo nhận xu, nạp xu (Đợt 4) ----

// Lượt xem quảng cáo bắt đầu lúc startedAt có được thưởng lúc `now` không: phải xem đủ thời lượng (theo giờ server,
// trừ dung sai mạng) và chưa quá hạn. Trả lý do từ chối hoặc null nếu hợp lệ.
export function adViewProblem(startedAt, now, durationSeconds, ads = config.ads) {
  const elapsed = (now - startedAt) / 1000;
  if (elapsed < durationSeconds - ads.slackSeconds) return 'Bạn chưa xem hết quảng cáo';
  if (elapsed > ads.expireMinutes * 60) return 'Lượt xem đã quá hạn, hãy xem lại từ đầu';
  return null;
}

// Còn được thưởng bao nhiêu lượt xem quảng cáo hôm nay
export const adViewsLeft = (viewedToday, ads = config.ads) => Math.max(0, ads.maxViewsPerDay - viewedToday);

// Giao dịch nạp xu có xác nhận thanh toán được không lúc `now`
export function topupProblem(topup, now, cfg = config.topup) {
  if (topup.status !== 'pending') return 'Giao dịch đã xử lý xong';
  if (now - topup.createdAt > cfg.expireMinutes * 60 * 1000) return 'Giao dịch đã quá hạn, hãy tạo giao dịch mới';
  return null;
}

// ---- Chợ nông sản ----

// Khóa nông sản của một loại hạt: seed_rose -> crop_rose (hạt không theo quy ước tên thì null)
export function cropKeyOf(seedKey, market = config.market) {
  return seedKey?.startsWith('seed_') ? market.keyPrefix + seedKey.slice('seed_'.length) : null;
}

// Tình trạng chiến dịch quảng cáo cho trang quản trị, cùng điều kiện với CAMPAIGN_OPEN (coins.service.js):
// paused (admin tắt) | scheduled (chưa tới ngày bắt đầu) | ended (đã qua ngày kết thúc) | full (đủ lượt xem) | running
export function campaignState({ isActive, startsOn, endsOn, maxViews, views }, today = dateString()) {
  if (!isActive) return 'paused';
  if (startsOn && startsOn > today) return 'scheduled';
  if (endsOn && endsOn < today) return 'ended';
  if (maxViews != null && views >= maxViews) return 'full';
  return 'running';
}
