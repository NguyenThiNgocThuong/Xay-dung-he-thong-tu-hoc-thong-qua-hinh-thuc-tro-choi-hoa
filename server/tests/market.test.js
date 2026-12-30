import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropKeyOf, saleLock } from '../src/utils/rules.js';

test('cropKeyOf: hạt -> nông sản cùng tên', () => {
  assert.equal(cropKeyOf('seed_rose'), 'crop_rose');
  assert.equal(cropKeyOf('seed_rose_gold'), 'crop_rose_gold');
  assert.equal(cropKeyOf('food_milk'), null);
  assert.equal(cropKeyOf(undefined), null);
});

test('saleLock: nông sản không mở bán ở cửa hàng', () => {
  assert.equal(saleLock('crop_rose', 'produce'), 'produce');
});
