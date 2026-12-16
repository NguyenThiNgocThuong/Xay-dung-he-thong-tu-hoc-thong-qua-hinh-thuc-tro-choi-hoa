import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainBonusFor, sessionUnits, timeScaleFor, chainBonus, chainLength, chainRestMinutes, foodFits, accessoryFits, accessorySlots, carriedSpecies, slotsClash, deepFocusBonus, goalEarnsReward, sessionMinutes, taskEarnsReward, levelForXp, nextStreak, petStageForLevel, sessionReward } from '../src/utils/rules.js';
import { validate } from '../src/utils/validate.js';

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
  assert.equal(foodFits('hamster', 'food_apple'), true);
});

test('chainLength: phiên bắt đầu ngay sau phiên trước (trong thời gian chờ xác nhận) thì nối chuỗi', () => {
  const prev = [
    { started_at: '2026-11-16 09:30:00', ended_at: '2026-11-16 09:55:10' },
    { started_at: '2026-11-16 09:05:00', ended_at: '2026-11-16 09:29:50' },
    { started_at: '2026-11-16 07:00:00', ended_at: '2026-11-16 07:25:00' }, // cách xa: đứt chuỗi
  ];
  assert.equal(chainLength('2026-11-16 09:55:30', prev), 3);
  assert.equal(chainLength('2026-11-16 10:10:00', prev), 1); // nghỉ 15 phút rồi mới học
  assert.equal(chainLength('2026-11-16 09:55:30', []), 1);
  assert.equal(chainLength('2026-11-16 09:57:00', prev), 1); // không xác nhận trong 60 giây: đứt chuỗi
});

test('chainBonus/chainRestMinutes: thưởng chuyên cần và giờ nghỉ tăng theo chuỗi', () => {
  assert.equal(chainBonus(1), null);
  assert.equal(chainBonus(2).coins, 5);
  assert.equal(chainBonus(3).water, 1);
  assert.equal(chainBonus(9).coins, 25);
  assert.equal(chainRestMinutes(1, 5), 5);
  assert.equal(chainRestMinutes(4, 5), 20);
  assert.equal(chainRestMinutes(10, 5), 30);
});

test('thời gian ảo: tài khoản demo x60, 25 giây thật = 25 phút', () => {
  assert.equal(timeScaleFor('demo-nhanh@studygarden.vn'), 60);
  assert.equal(timeScaleFor('ai@do.vn'), 1);
  const s = { started_at: '2026-11-16 10:00:00', paused_seconds: 0, planned_minutes: 25 };
  assert.equal(sessionMinutes(s, new Date('2026-11-16T10:00:25'), 60), 25);
  assert.equal(sessionMinutes(s, new Date('2026-11-16T10:00:25')), 0);
  // chuỗi: chờ 10 giây thật (tự học tiếp) vẫn nối chuỗi; nghỉ hẳn vài phút thật thì đứt
  const prev = [{ started_at: '2026-11-16 09:59:35', ended_at: '2026-11-16 09:59:58' }];
  assert.equal(chainLength('2026-11-16 10:00:08', prev, 60), 2);
  assert.equal(chainLength('2026-11-16 10:03:00', prev, 60), 1);
});

test('mỗi phiên tính là 1 phiên dù dài bao nhiêu phút', () => {
  assert.equal(sessionUnits(25), 1);
  assert.equal(sessionUnits(90), 1);
  const prev = [{ started_at: '2026-11-16 09:00:00', ended_at: '2026-11-16 09:50:00', actual_minutes: 50 }];
  assert.equal(chainLength('2026-11-16 09:50:20', prev, 1, 1), 2);
  assert.deepEqual(chainBonusFor(2, 1), { coins: 5, water: 0 });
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
