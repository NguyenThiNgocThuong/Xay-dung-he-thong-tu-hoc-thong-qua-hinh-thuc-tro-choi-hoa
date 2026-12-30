import test from 'node:test';
import assert from 'node:assert/strict';
import { saleLock } from '../src/utils/rules.js';

test('Vật phẩm: quà mốc, chậu thu hoạch và món đã bỏ không được bán', () => {
  assert.equal(saleLock('food_milk', 'food'), null);
  assert.equal(saleLock('seed_rose', 'seed'), null);
  assert.equal(saleLock('seed_rainbow', 'seed'), 'gift');
  assert.equal(saleLock('acc_wings', 'accessory'), 'gift');
  assert.equal(saleLock('decor_seed_rose', 'decor'), 'harvest');
  assert.equal(saleLock('decor_garden_lamp', 'decor'), null);
  assert.equal(saleLock('pot_gold', 'pot'), 'retired');
  assert.equal(saleLock('yard_pine', 'pet_theme'), 'retired');
  assert.equal(saleLock('yard_autumn', 'pet_theme'), null);
  assert.equal(saleLock('theme_winter', 'garden_theme'), null);
});
