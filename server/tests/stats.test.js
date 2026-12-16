import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, fillDays, percentChange, summarizeDays, weekRange } from '../src/utils/rules.js';

test('addDays: qua tháng, qua năm, lùi ngày', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('weekRange: tuần bắt đầu Thứ Hai, Chủ nhật thuộc tuần trước đó', () => {
  assert.deepEqual(weekRange('2026-11-30'), { start: '2026-11-30', end: '2026-12-06' }); // Thứ Hai
  assert.deepEqual(weekRange('2026-12-03'), { start: '2026-11-30', end: '2026-12-06' }); // Thứ Năm
  assert.deepEqual(weekRange('2026-12-06'), { start: '2026-11-30', end: '2026-12-06' }); // Chủ nhật
  assert.deepEqual(weekRange('2026-12-07'), { start: '2026-12-07', end: '2026-12-13' });
});

test('fillDays: đủ mọi ngày, ngày trống là 0, ghép phiên và thưởng theo ngày', () => {
  const days = fillDays(
    '2026-11-30',
    '2026-12-02',
    [{ day: '2026-12-01', minutes: '50', sessions: 2 }],
    [{ day: '2026-12-01', xp: '60', coins: '10' }, { day: '2026-12-02', xp: 10, coins: 0 }, { day: '2026-12-09', xp: 99, coins: 9 }],
  );
  assert.equal(days.length, 3);
  assert.deepEqual(days[0], { date: '2026-11-30', minutes: 0, sessions: 0, xp: 0, coins: 0 });
  assert.deepEqual(days[1], { date: '2026-12-01', minutes: 50, sessions: 2, xp: 60, coins: 10 });
  assert.deepEqual(days[2], { date: '2026-12-02', minutes: 0, sessions: 0, xp: 10, coins: 0 }); // có thưởng nhưng không học
});

test('summarizeDays: tổng, số ngày có học, ngày nhiều nhất, trung bình', () => {
  const days = fillDays('2026-11-30', '2026-12-06', [
    { day: '2026-11-30', minutes: 25, sessions: 1 },
    { day: '2026-12-02', minutes: 75, sessions: 3 },
    { day: '2026-12-03', minutes: 40, sessions: 2 },
  ]);
  const t = summarizeDays(days);
  assert.equal(t.minutes, 140);
  assert.equal(t.sessions, 6);
  assert.equal(t.studyDays, 3);
  assert.deepEqual(t.bestDay, { date: '2026-12-02', minutes: 75 });
  assert.equal(t.averageMinutes, 20);
  assert.equal(summarizeDays([]).bestDay, null);
});

test('percentChange: kỳ trước bằng 0 thì null', () => {
  assert.equal(percentChange(150, 100), 50);
  assert.equal(percentChange(50, 100), -50);
  assert.equal(percentChange(30, 0), null);
});
