import test from 'node:test';
import assert from 'node:assert/strict';
import { createCounter } from '../src/utils/attempts.js';

test('bộ đếm lần thử: đếm trong cửa sổ, hết hạn thì bỏ, reset xóa sạch', () => {
  const c = createCounter(60_000);
  c.add('a', 0);
  c.add('a', 10_000);
  assert.equal(c.count('a', 20_000), 2);
  assert.equal(c.retryAfter('a', 20_000), 40); // lần đầu hết hạn ở giây 60
  assert.equal(c.count('a', 65_000), 1); // lần ở giây 0 đã hết hạn
  assert.equal(c.count('b', 0), 0);
  c.reset('a');
  assert.equal(c.count('a', 65_000), 0);
});
