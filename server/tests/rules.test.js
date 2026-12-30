import { test } from 'node:test';
import assert from 'node:assert/strict';
import config from '../src/config/gamification.config.js';
import { breaksFor, stageCanEat, chainBonus, chainKeepMinutes, chainOf, chainRestMinutes, milestoneReward, sessionGrowth, sessionWater, timeScaleFor, foodFits, accessoryFits, accessorySlots, carriedSpecies, slotsClash, deepFocusBonus, goalEarnsReward, sessionMinutes, taskEarnsReward, levelForXp, nextStreak, streakNow, petStageForLevel, sessionReward } from '../src/utils/rules.js';
import { validate } from '../src/utils/validate.js';

test('streakNow: còn chuỗi khi học hôm nay hoặc hôm qua, nghỉ từ một ngày trọn thì về 0', () => {
  assert.equal(streakNow(6, '2027-01-01', '2027-01-01'), 6);
  assert.equal(streakNow(6, '2026-12-31', '2027-01-01'), 6);
  assert.equal(streakNow(6, '2026-12-30', '2027-01-01'), 0);
  assert.equal(streakNow(0, null, '2027-01-01'), 0);
});

test('nextStreak: học liên tiếp thì tăng, đứt quãng thì về 1, cùng ngày thì giữ', () => {
  const base = { today: '2026-11-16', current: 4, longest: 9 };
  assert.deepEqual(nextStreak({ ...base, lastDate: '2026-11-15' }), { current: 5, longest: 9, changed: true });
  assert.deepEqual(nextStreak({ ...base, lastDate: '2026-11-10' }), { current: 1, longest: 9, changed: true });
  assert.deepEqual(nextStreak({ ...base, lastDate: '2026-11-16' }), { current: 4, longest: 9, changed: false });
  assert.deepEqual(nextStreak({ ...base, lastDate: null, current: 0, longest: 0 }), { current: 1, longest: 1, changed: true });
});

test('nextStreak: chuỗi mới vượt kỷ lục thì cập nhật longest', () => {
  assert.equal(nextStreak({ lastDate: '2026-11-15', today: '2026-11-16', current: 9, longest: 9 }).longest, 10);
});

test('levelForXp: lấy cấp cao nhất đã đạt', () => {
  const levels = [{ id: 1, min_xp: 0 }, { id: 2, min_xp: 100 }, { id: 3, min_xp: 300 }];
  assert.equal(levelForXp(levels, 0).id, 1);
  assert.equal(levelForXp(levels, 299).id, 2);
  assert.equal(levelForXp(levels, 300).id, 3);
  assert.equal(levelForXp(levels, 99999).id, 3);
});

test('sessionReward: 1 XP/phút, 5 phút một xu, XP có trần theo ngày', () => {
  assert.deepEqual(sessionReward(25, 0), { xp: 25, coins: 5, bonusXp: 0, bonusCoins: 0 });
  assert.deepEqual(sessionReward(25, 290), { xp: 10, coins: 5, bonusXp: 0, bonusCoins: 0 });
  assert.deepEqual(sessionReward(25, 300), { xp: 0, coins: 5, bonusXp: 0, bonusCoins: 0 });
});

test('sessionReward: kỹ năng thú cưng cộng % XP (vẫn chịu trần) hoặc % xu', () => {
  assert.deepEqual(sessionReward(25, 0, { type: 'xpBonus', percent: 10 }), { xp: 28, coins: 5, bonusXp: 3, bonusCoins: 0 });
  assert.deepEqual(sessionReward(25, 280, { type: 'xpBonus', percent: 10 }), { xp: 20, coins: 5, bonusXp: 0, bonusCoins: 0 });
  assert.deepEqual(sessionReward(25, 0, { type: 'coinBonus', percent: 50 }), { xp: 25, coins: 8, bonusXp: 0, bonusCoins: 3 });
  assert.deepEqual(sessionReward(25, 0, { type: 'extraWater', times: 1 }), { xp: 25, coins: 5, bonusXp: 0, bonusCoins: 0 });
});

test('accessoryFits: món không hợp dáng bé thì không đeo được', () => {
  assert.equal(accessoryFits('bunny', 'acc_poncho'), true);
  assert.equal(accessoryFits('dog', 'acc_poncho'), false);
  assert.equal(accessoryFits('cat', 'acc_bow'), false);
  assert.equal(accessoryFits('cat', 'acc_scarf'), true);
  assert.equal(accessoryFits('dog', 'acc_backpack'), false);
  assert.equal(accessoryFits('hamster', 'acc_backpack'), true);
  assert.equal(accessoryFits('unknown', 'acc_bow'), true);
});

test('slotsClash: mỗi chỗ đeo một món, poncho chiếm cả cổ', () => {
  assert.equal(slotsClash('acc_beanie', 'acc_scarf'), false);
  assert.equal(slotsClash('acc_beanie', 'acc_crown_gold'), true);
  assert.equal(slotsClash('acc_glasses', 'acc_beanie'), false);
  assert.equal(slotsClash('acc_poncho', 'acc_scarf'), true);
  assert.equal(slotsClash('acc_poncho', 'acc_backpack'), true);
  assert.equal(slotsClash('acc_scarf', 'acc_backpack'), false);
  assert.deepEqual(accessorySlots('acc_moi'), ['other']);
});

test('validate intList: danh sách id dương, bỏ trùng, giới hạn số lượng', () => {
  assert.deepEqual(validate({ ids: [3, 1, 3] }, { ids: { type: 'intList', label: 'Mục tiêu', required: true, max: 5 } }), { ids: [3, 1] });
  assert.throws(() => validate({ ids: [] }, { ids: { type: 'intList', label: 'Mục tiêu', required: true } }));
  assert.throws(() => validate({ ids: [1, 'a'] }, { ids: { type: 'intList', label: 'Mục tiêu' } }));
  assert.throws(() => validate({ ids: [1, 2, 3] }, { ids: { type: 'intList', label: 'Mục tiêu', max: 2 } }));
});

test('foodFits: món riêng chỉ đúng loài ăn, món chung ai cũng ăn', () => {
  assert.equal(foodFits('bunny', 'food_carrot'), true);
  assert.equal(foodFits('cat', 'food_carrot'), false);
  assert.equal(foodFits('dog', 'food_bone'), true);
  assert.equal(foodFits('hamster', 'food_milk'), true);
});

test('stageCanEat: bé còn non chỉ uống sữa, từ thiếu niên ăn được mọi món (kể cả sữa)', () => {
  for (const stage of ['egg', 'baby']) {
    assert.equal(stageCanEat(stage, 'food_milk'), true);
    assert.equal(stageCanEat(stage, 'food_cookie'), false);
    assert.equal(stageCanEat(stage, 'food_carrot'), false);
  }
  for (const stage of ['teen', 'adult']) {
    assert.equal(stageCanEat(stage, 'food_milk'), true);
    assert.equal(stageCanEat(stage, 'food_cookie'), true);
  }
});

test('thời gian ảo: tài khoản demo x60, 25 giây thật = 25 phút', () => {
  assert.equal(timeScaleFor('demo-nhanh@studygarden.vn'), 60);
  assert.equal(timeScaleFor('ai@do.vn'), 1);
  const s = { started_at: '2026-11-16 10:00:00', paused_seconds: 0, planned_minutes: 25 };
  assert.equal(sessionMinutes(s, new Date('2026-11-16T10:00:25'), 60), 25);
  assert.equal(sessionMinutes(s, new Date('2026-11-16T10:00:25')), 0);
});

// Học 100 phút liền, mỗi phiên `length` phút, rồi cộng mọi phần thưởng như finishSession
function studyTogether(length, perk = null, total = 100) {
  const sum = { xp: 0, coins: 0, water: 0, satiety: 0, growth: 0 };
  for (let before = 0; before < total; before += length) {
    const base = sessionReward(length, sum.xp, perk, before);
    const steady = milestoneReward(before, before + length);
    sum.xp += base.xp;
    sum.coins += base.coins + steady.coins;
    sum.water += sessionWater(length, before) + steady.water;
    sum.satiety += steady.milestones * config.pet.satietyPerMilestone;
    sum.growth += sessionGrowth(length, perk, before);
  }
  return sum;
}

test('thưởng theo phút cộng dồn: chia 100 phút kiểu nào cũng được như nhau', () => {
  for (const length of [100, 50, 25, 20, 5]) {
    assert.deepEqual(studyTogether(length), { xp: 100, coins: 50, water: 12, satiety: 40, growth: 100 }, `phiên ${length} phút`);
  }
  for (const { perk } of config.pet.species) {
    for (const length of [50, 25, 20, 5]) assert.deepEqual(studyTogether(length, perk), studyTogether(100, perk), `${perk.type} ${length} phút`);
  }
});

test('breaksFor: giờ nghỉ tự tính theo số phút học, bản sao phía client khớp server', async () => {
  assert.deepEqual(breaksFor(25), { short: 5, long: 15, sessionsBeforeLong: 4 });
  assert.deepEqual(breaksFor(50), { short: 10, long: 20, sessionsBeforeLong: 2 });
  assert.deepEqual(breaksFor(5), { short: 3, long: 15, sessionsBeforeLong: 10 });
  assert.deepEqual(breaksFor(120), { short: 20, long: 30, sessionsBeforeLong: 2 });
  const client = await import('../../client/src/data/pomodoro.js');
  for (let focus = 5; focus <= 120; focus++) assert.deepEqual(client.breaksFor(focus), breaksFor(focus));
});

test('milestoneReward: phút lẻ dồn sang phiên sau, mốc đầu không có xu chuyên cần', () => {
  assert.deepEqual(milestoneReward(0, 24), { milestones: 0, coins: 0, water: 0 });
  assert.deepEqual(milestoneReward(0, 25), { milestones: 1, coins: 0, water: 0 });
  assert.deepEqual(milestoneReward(40, 60), { milestones: 1, coins: 5, water: 0 });
  assert.deepEqual(milestoneReward(0, 150), { milestones: 6, coins: 5 + 10 + 15 + 15 + 25, water: 5 });
  assert.equal(chainBonus(1), null);
  assert.equal(chainBonus(9).coins, 25);
});

// Phiên học từ giờ `from` tới `to` (HH:mm:ss)
const studied = (from, to, minutes) => ({ started_at: `2026-11-16 ${from}`, ended_at: `2026-11-16 ${to}`, actual_minutes: minutes });
const BREAKS = { short: 5, long: 15 };

test('chainOf: học liền thì cộng dồn, nghỉ trong giờ cho phép vẫn giữ chuỗi, nghỉ quá lâu thì chuỗi mới', () => {
  const prev = [studied('09:00:00', '09:25:00', 25), studied('09:25:30', '09:50:30', 25)];
  assert.deepEqual(chainOf(prev, studied('09:51:00', '10:16:00', 25), BREAKS), { sessions: 3, minutes: 75, runSessions: 3, runMinutes: 75 });
  // nghỉ 15 phút (giờ nghỉ dài): giữ chuỗi, phần học liền đếm lại
  assert.deepEqual(chainOf(prev, studied('10:05:30', '10:30:30', 25), BREAKS), { sessions: 3, minutes: 75, runSessions: 1, runMinutes: 25 });
  // nghỉ 20 phút sau 50 phút học: quá giờ cho phép
  assert.deepEqual(chainOf(prev, studied('10:10:30', '10:35:30', 25), BREAKS), { sessions: 1, minutes: 25, runSessions: 1, runMinutes: 25 });
  assert.equal(chainOf([], studied('09:00:00', '09:25:00', 25), BREAKS).sessions, 1);
});

test('chainOf: học liền càng lâu thì được nghỉ càng lâu mà vẫn giữ chuỗi', () => {
  const long = [studied('08:00:00', '09:40:00', 100)];
  assert.equal(chainOf(long, studied('10:00:00', '10:25:00', 25), BREAKS).minutes, 125); // nghỉ 20 phút
  assert.equal(chainOf(long, studied('10:05:00', '10:30:00', 25), BREAKS).minutes, 25); // nghỉ 25 phút
  assert.equal(chainRestMinutes(10, 5), 5);
  assert.equal(chainRestMinutes(100, 5), 20);
  assert.equal(chainRestMinutes(300, 5), 30);
  assert.equal(chainKeepMinutes(25, BREAKS), 15);
  assert.equal(chainKeepMinutes(100, BREAKS), 20);
});

test('chainOf thời gian ảo: giờ nghỉ chạy nhanh, thời gian chờ xác nhận vẫn là giây thật', () => {
  const prev = [studied('10:00:00', '10:00:25', 25)];
  assert.equal(chainOf(prev, studied('10:01:35', '10:02:00', 25), BREAKS, 60).runSessions, 2); // 70 giây thật: vẫn là học liền
  assert.equal(chainOf(prev, studied('10:01:50', '10:02:15', 25), BREAKS, 60).sessions, 2); // thêm 15 giây = 15 phút ảo nghỉ
  assert.equal(chainOf(prev, studied('10:02:05', '10:02:30', 25), BREAKS, 60).sessions, 1);
});

test('carriedSpecies: bé chưa mở khóa thì về bé mặc định', () => {
  assert.equal(carriedSpecies('dog', 3).id, 'dog');
  assert.equal(carriedSpecies('dog', 2).id, 'bunny');
  assert.equal(carriedSpecies('hamster', 6).id, 'hamster');
  assert.equal(carriedSpecies('unicorn', 30).id, 'bunny');
});

test('sessionMinutes: tính từ giờ server, không vượt số phút dự kiến', () => {
  const now = new Date('2026-11-16T10:30:00');
  const s = (startedAt, extra = {}) => ({ started_at: startedAt, planned_minutes: 25, paused_seconds: 0, ...extra });
  assert.equal(sessionMinutes(s('2026-11-16 10:00:00'), now), 25);
  assert.equal(sessionMinutes(s('2026-11-16 10:20:00'), now), 10);
  assert.equal(sessionMinutes(s('2026-11-16 10:40:00'), now), 0);
});

test('sessionMinutes: thời gian tạm dừng không được tính', () => {
  const now = new Date('2026-11-16T11:00:00');
  // bắt đầu 10:00, tạm dừng từ 10:10 tới giờ: chỉ 10 phút
  assert.equal(sessionMinutes({ started_at: '2026-11-16 10:00:00', paused_at: '2026-11-16 10:10:00', paused_seconds: 0, planned_minutes: 25 }, now), 10);
  // đã dừng tổng 15 phút rồi học tiếp
  assert.equal(sessionMinutes({ started_at: '2026-11-16 10:30:00', last_active_at: '2026-11-16 10:50:00', paused_seconds: 900, planned_minutes: 25 }, now), 15);
});

test('sessionMinutes: không hỏi giữa phiên, phiên dài được tính đủ', () => {
  const s = { started_at: '2026-11-16 09:00:00', last_active_at: '2026-11-16 09:00:00', paused_seconds: 0, planned_minutes: 180 };
  assert.equal(sessionMinutes(s, new Date('2026-11-16T12:00:00')), 180);
  assert.equal(sessionMinutes(s, new Date('2026-11-16T10:30:00')), 90);
});

test('deepFocusBonus: đã tắt (phiên dài tính bằng phiên chuẩn), không thưởng thêm', () => {
  assert.equal(deepFocusBonus(25), null);
  assert.equal(deepFocusBonus(120), null);
});

test('taskEarnsReward/goalEarnsReward: tự bấm xong mà chưa học phiên nào thì không thưởng', () => {
  assert.equal(taskEarnsReward({ done_pomodoros: 0 }), false);
  assert.equal(taskEarnsReward({ done_pomodoros: 1 }), true);
  assert.equal(goalEarnsReward([]), false);
  assert.equal(goalEarnsReward([{ done_pomodoros: 2 }, { done_pomodoros: 0 }]), false);
  assert.equal(goalEarnsReward([{ done_pomodoros: 2 }, { done_pomodoros: 1 }]), true);
});

test('petStageForLevel: giai đoạn theo cấp thú cưng', () => {
  assert.equal(petStageForLevel(1), 'egg');
  assert.equal(petStageForLevel(7), 'baby');
  assert.equal(petStageForLevel(8), 'teen');
  assert.equal(petStageForLevel(20), 'adult');
});

test('validate: gom lỗi theo trường và chuẩn hóa dữ liệu', () => {
  const rules = {
    title: { type: 'string', label: 'Tên', required: true, max: 5 },
    minutes: { type: 'int', label: 'Phút', min: 1 },
  };
  assert.deepEqual(validate({ title: '  abc ', minutes: '7' }, rules), { title: 'abc', minutes: 7 });
  assert.throws(() => validate({ title: 'quá dài rồi', minutes: 0 }, rules), (err) => {
    assert.equal(err.status, 400);
    assert.deepEqual(Object.keys(err.details), ['title', 'minutes']);
    return true;
  });
});
