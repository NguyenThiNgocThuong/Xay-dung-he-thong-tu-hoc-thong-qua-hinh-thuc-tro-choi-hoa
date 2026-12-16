import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDecorPlace, decorCells, decorFootprint } from '../src/utils/rules.js';

test('công trình chưa khai báo chiếm 1 ô; nhà gỗ 2 x 2', () => {
  assert.deepEqual(decorFootprint('decor_unknown'), [1, 1]);
  assert.deepEqual(decorCells('garden_cottage', 5, 3), [[5, 3], [6, 3], [5, 4], [6, 4]]);
});

test('đặt công trình: ô trống đã mở thì được, ô bị chiếm hoặc chưa mở thì không', () => {
  // cấp 8 mở cả khu chính 15 x 9
  assert.equal(checkDecorPlace(8, 'main', 'garden_cottage', 0, 0, new Set()), null);
  assert.match(checkDecorPlace(8, 'main', 'garden_cottage', 0, 0, new Set(['main:1-1'])), /đã có cây/);
  // nhà 2 x 2 đặt ở mép phải: ô thứ hai ra ngoài khu vườn
  assert.match(checkDecorPlace(8, 'main', 'garden_cottage', 14, 0, new Set()), /Không đủ chỗ/);
  // cấp 1 chỉ mở 7 x 5 ô giữa: góc (0, 0) còn khóa
  assert.match(checkDecorPlace(1, 'main', 'garden_bench', 0, 0, new Set()), /chưa mở khóa/);
});
