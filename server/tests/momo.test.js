import test from 'node:test';
import assert from 'node:assert/strict';
import { orderIdOf, readResult } from '../src/services/momo.service.js';

const order = { orderId: 'SG1-7', amount: 10000 };
const ok = { resultCode: 0, orderId: 'SG1-7', amount: 10000, transId: 99 };

test('MoMo: chỉ coi là đã trả khi đúng đơn và đúng số tiền', () => {
  assert.equal(orderIdOf({ code: 'SG1', id: 7 }), 'SG1-7');
  assert.deepEqual(readResult(ok, order), { state: 'paid', transId: '99', message: '' });
  assert.equal(readResult({ ...ok, amount: 1000 }, order).state, 'unknown');
  assert.equal(readResult({ ...ok, orderId: 'SG2-8' }, order).state, 'unknown');
});

test('MoMo: phân biệt đang chờ, thất bại và lỗi không kết luận được', () => {
  assert.equal(readResult({ resultCode: 1000 }, order).state, 'waiting');
  assert.equal(readResult({ resultCode: 1006 }, order).state, 'failed'); // người dùng từ chối
  assert.equal(readResult({ resultCode: 11 }, order).state, 'unknown'); // lỗi cấu hình: không được hủy giao dịch
});
