import test from 'node:test';
import assert from 'node:assert/strict';
import { readResult, transIdOf } from '../src/services/zalopay.service.js';

const order = { amount: 10000 };
const ok = { return_code: 1, amount: 10000, zp_trans_id: 261216000090859, sub_return_message: '' };

test('ZaloPay: mã đơn mở đầu bằng ngày tạo yymmdd', () => {
  assert.equal(transIdOf({ code: 'SG1', id: 7, createdAt: '2026-12-16 23:59:59' }), '261216_SG1-7');
});

test('ZaloPay: chỉ coi là đã trả khi đúng số tiền', () => {
  assert.deepEqual(readResult(ok, order), { state: 'paid', transId: '261216000090859', message: '' });
  assert.equal(readResult({ ...ok, amount: 1000 }, order).state, 'unknown');
});

test('ZaloPay: phân biệt đang chờ, thất bại và lỗi không kết luận được', () => {
  assert.equal(readResult({ return_code: 3 }, order).state, 'waiting');
  assert.equal(readResult({ return_code: 2, sub_return_code: -377 }, order).state, 'failed');
  assert.equal(readResult({ return_code: 2, sub_return_code: -402 }, order).state, 'unknown'); // sai chữ ký: không được hủy giao dịch
  assert.equal(readResult({}, order).state, 'unknown');
});
