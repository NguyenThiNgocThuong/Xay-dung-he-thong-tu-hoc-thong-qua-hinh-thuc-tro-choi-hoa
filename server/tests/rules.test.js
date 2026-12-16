import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedMinutes, levelForXp, nextStreak, petStageForLevel, sessionReward } from '../src/utils/rules.js';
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
  assert.deepEqual(sessionReward(25, 0), { xp: 25, coins: 5 });
  assert.deepEqual(sessionReward(25, 290), { xp: 10, coins: 5 });
  assert.deepEqual(sessionReward(25, 300), { xp: 0, coins: 5 });
});

test('elapsedMinutes: tính từ giờ server và không vượt số phút dự kiến', () => {
  const now = new Date('2026-11-16T10:30:00');
  assert.equal(elapsedMinutes('2026-11-16 10:00:00', 25, now), 25);
  assert.equal(elapsedMinutes('2026-11-16 10:20:00', 25, now), 10);
  assert.equal(elapsedMinutes('2026-11-16 10:40:00', 25, now), 0);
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
