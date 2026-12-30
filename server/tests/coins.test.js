import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adViewProblem, adViewsLeft, topupProblem } from '../src/utils/rules.js';

const ADS = { maxViewsPerDay: 5, slackSeconds: 2, expireMinutes: 30 };
const start = new Date('2026-12-11T08:00:00');
const after = (s) => new Date(start.getTime() + s * 1000);

test('quảng cáo: chỉ thưởng khi xem đủ thời lượng (có dung sai) và chưa quá hạn', () => {
  assert.equal(adViewProblem(start, after(5), 15, ADS), 'Bạn chưa xem hết quảng cáo');
  assert.equal(adViewProblem(start, after(13), 15, ADS), null); // trễ mạng 2 giây vẫn tính
  assert.equal(adViewProblem(start, after(40), 15, ADS), null);
  assert.match(adViewProblem(start, after(31 * 60), 15, ADS), /quá hạn/);
});

test('quảng cáo: số lượt còn lại trong ngày không âm', () => {
  assert.equal(adViewsLeft(0, ADS), 5);
  assert.equal(adViewsLeft(5, ADS), 0);
  assert.equal(adViewsLeft(7, ADS), 0);
});

test('nạp xu: chỉ xác nhận giao dịch đang chờ và còn hạn', () => {
  const cfg = { expireMinutes: 15 };
  const t = { status: 'pending', createdAt: start };
  assert.equal(topupProblem(t, after(60), cfg), null);
  assert.match(topupProblem(t, after(16 * 60), cfg), /quá hạn/);
  assert.match(topupProblem({ ...t, status: 'paid' }, after(60), cfg), /xử lý xong/);
});

test('quảng cáo: tình trạng chiến dịch trên trang quản trị', async () => {
  const { campaignState } = await import('../src/utils/rules.js');
  const base = { isActive: true, startsOn: null, endsOn: null, maxViews: null, views: 10 };
  const today = '2026-12-26';
  assert.equal(campaignState(base, today), 'running');
  assert.equal(campaignState({ ...base, isActive: false, endsOn: '2026-12-01' }, today), 'paused'); // tắt thì ưu tiên báo tạm dừng
  assert.equal(campaignState({ ...base, startsOn: '2026-12-31' }, today), 'scheduled');
  assert.equal(campaignState({ ...base, startsOn: today, endsOn: today }, today), 'running'); // ngày đầu/cuối vẫn chạy
  assert.equal(campaignState({ ...base, endsOn: '2026-12-25' }, today), 'ended');
  assert.equal(campaignState({ ...base, maxViews: 10 }, today), 'full');
  assert.equal(campaignState({ ...base, maxViews: 11 }, today), 'running');
});
