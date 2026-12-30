import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSlot,
  harvestCoins,
  homeSatietyNow,
  petLevel,
  petMood,
  plantStageFor,
  plantStateNow,
  satietyNow,
  sessionWater,
} from '../src/utils/rules.js';

test('petLevel: 1 giờ học là 1 cấp, kèm % tiến độ', () => {
  assert.deepEqual(petLevel(0), { level: 1, percent: 0 });
  assert.deepEqual(petLevel(90), { level: 2, percent: 50 });
  assert.equal(petLevel(360).level, 7);
});

test('satietyNow: giảm 20 mỗi ngày kể từ lần lưu, không âm', () => {
  const now = new Date('2026-11-20T12:00:00');
  assert.equal(satietyNow(80, '2026-11-20 12:00:00', now), 80);
  assert.equal(satietyNow(80, '2026-11-19 12:00:00', now), 60);
  assert.equal(satietyNow(80, '2026-11-20 00:00:00', now), 70);
  assert.equal(satietyNow(30, '2026-11-10 12:00:00', now), 0);
});

test('homeSatietyNow: bé ở nhà giảm 10 mỗi ngày, dừng ở mức sàn 30, đã thấp hơn sàn thì giữ nguyên', () => {
  const now = new Date('2026-11-20T12:00:00');
  assert.equal(homeSatietyNow(80, '2026-11-20 12:00:00', now), 80);
  assert.equal(homeSatietyNow(80, '2026-11-18 12:00:00', now), 60);
  assert.equal(homeSatietyNow(80, '2026-11-01 12:00:00', now), 30);
  assert.equal(homeSatietyNow(20, '2026-11-01 12:00:00', now), 20);
});

test('petMood: buồn khi 2 ngày không học, đói khi < 30, vui khi vừa học', () => {
  const today = '2026-11-20';
  const base = { createdDate: '2026-11-01', today };
  assert.equal(petMood({ ...base, satiety: 80, lastStudyDate: '2026-11-18' }), 'sad');
  assert.equal(petMood({ ...base, satiety: 10, lastStudyDate: '2026-11-18' }), 'sad');
  assert.equal(petMood({ ...base, satiety: 20, lastStudyDate: today }), 'hungry');
  assert.equal(petMood({ ...base, satiety: 80, lastStudyDate: '2026-11-19' }), 'happy');
  // tài khoản mới chưa học: bình thường, quá 2 ngày từ lúc nhận thú cưng thì buồn
  assert.equal(petMood({ satiety: 80, lastStudyDate: null, createdDate: today, today }), 'normal');
  assert.equal(petMood({ satiety: 80, lastStudyDate: null, createdDate: '2026-11-17', today }), 'sad');
});

test('plantStageFor: giai đoạn theo số lần tưới hợp lệ', () => {
  assert.equal(plantStageFor(0), 'seed');
  assert.equal(plantStageFor(1), 'sprout');
  assert.equal(plantStageFor(5), 'young');
  assert.equal(plantStageFor(6), 'mature');
  assert.equal(plantStageFor(25), 'bloom');
});

test('plantStateNow: ẩm 24 giờ, khát sau 2 ngày, héo sau 3 ngày, thụt giai đoạn mỗi 3 ngày héo', () => {
  const now = new Date('2026-11-20T12:00:00');
  const plant = { watered: 7, plantedAt: '2026-10-01 08:00:00' };
  const at = (lastWateredAt) => plantStateNow({ ...plant, lastWateredAt }, now);

  assert.deepEqual(at('2026-11-20 08:00:00'), {
    stage: 'mature', watered: 7, moist: true, thirsty: false, withered: false, dead: false, daysToDeath: 12, idleDays: 0, nextStage: 'bloom', toNext: 3,
  });
  assert.equal(at('2026-11-19 08:00:00').moist, false); // quá 24 giờ: khô, tưới được
  assert.equal(at('2026-11-18 08:00:00').thirsty, true);
  const dry = at('2026-11-17 08:00:00');
  assert.equal(dry.withered, true);
  assert.equal(dry.thirsty, false);
  assert.equal(dry.stage, 'mature'); // mới héo, chưa thụt
  assert.deepEqual(at('2026-11-14 08:00:00'), {
    stage: 'young', watered: 3, moist: false, thirsty: false, withered: true, dead: false, daysToDeath: 6, idleDays: 6, nextStage: 'mature', toNext: 3,
  });
  assert.equal(at('2026-10-01 08:00:00').stage, 'sprout'); // héo lâu cũng không thấp hơn Nảy mầm
  assert.equal(plantStateNow({ watered: 0, lastWateredAt: null, plantedAt: '2026-10-01 08:00:00' }, now).stage, 'seed');
  assert.equal(plantStateNow({ watered: 0, lastWateredAt: null, plantedAt: '2026-11-20 11:00:00' }, now).moist, false); // vừa gieo: tưới được ngay
  assert.equal(plantStateNow({ watered: 12, lastWateredAt: '2026-11-20 08:00:00' }, now).toNext, null);
});

test('plantStateNow: thụt hết giai đoạn mà vẫn không tưới thì cây chết', () => {
  const now = new Date('2026-11-20T12:00:00');
  const after = (watered, days) =>
    plantStateNow({ watered, lastWateredAt: watered ? new Date(now - days * 86400000) : null, plantedAt: new Date(now - days * 86400000) }, now);
  // ngày chết theo giai đoạn lúc bắt đầu bỏ bê: hạt/nảy mầm 6, cây non 9, trưởng thành 12, ra hoa 15
  for (const [watered, day] of [[0, 6], [1, 6], [3, 9], [6, 12], [10, 15]]) {
    const last = after(watered, day - 1);
    assert.equal(last.dead, false);
    assert.equal(last.daysToDeath, 1);
    const gone = after(watered, day);
    assert.equal(gone.dead, true);
    assert.equal(gone.daysToDeath, 0);
    assert.equal(gone.toNext, null);
  }
});

test('sessionWater: 1 giọt mỗi 10 phút, phút lẻ của phiên trước trong chuỗi được dồn sang', () => {
  assert.equal(sessionWater(9), 0);
  assert.equal(sessionWater(25), 2);
  assert.equal(sessionWater(120), 12);
  assert.equal(sessionWater(25, 25), 3);
});

test('harvestCoins: giá hạt x 1.5, tối thiểu 10 xu', () => {
  assert.equal(harvestCoins(20), 30);
  assert.equal(harvestCoins(45), 68);
  assert.equal(harvestCoins(0), 10);
});

test('checkSlot: chỉ trồng trong vùng đã mở theo cấp', () => {
  // cấp 1 mở 7x5 ở giữa vườn 15x9: cột 4..10, hàng 2..6
  assert.equal(checkSlot(1, 'main', 7, 4), null);
  assert.match(checkSlot(1, 'main', 3, 4), /chưa mở khóa/);
  assert.equal(checkSlot(8, 'main', 0, 0), null);
  assert.equal(checkSlot(8, 'main', 7, 1), null); // công trình đã dời sang đảo Làng nhỏ, ô này trồng được
  assert.match(checkSlot(8, 'main', 15, 0), /không nằm/);
  // khu mở rộng: Hồ nước mở ở cấp 10, 5x7 ô
  assert.match(checkSlot(9, 'lake', 0, 0), /cấp 10/);
  assert.equal(checkSlot(10, 'lake', 4, 6), null);
  assert.match(checkSlot(10, 'lake', 5, 0), /không nằm/);
  assert.match(checkSlot(30, 'moon', 0, 0), /không tồn tại/);
});

test('thưởng phiên giảm khi bé mang theo đói (pet.hungerPenalty)', async () => {
  const { hungerRate } = await import('../src/utils/rules.js');
  assert.equal(hungerRate(null).rate, 1); // không có bé
  assert.equal(hungerRate(100).rate, 1);
  assert.equal(hungerRate(50).rate, 1); // đúng mức trung bình thì đủ thưởng
  assert.equal(hungerRate(49).rate, 0.75);
  assert.equal(hungerRate(30).rate, 0.75);
  assert.equal(hungerRate(29).rate, 0.5);
  assert.equal(hungerRate(0).rate, 0.5);
});
