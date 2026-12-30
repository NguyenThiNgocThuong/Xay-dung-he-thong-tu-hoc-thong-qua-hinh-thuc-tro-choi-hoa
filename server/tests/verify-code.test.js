import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVerifyCode, verifyCode } from '../src/utils/tokens.js';

const user = { id: 7, email: 'Ban@Example.com' };
const MIN = 10;
const t0 = Date.UTC(2026, 11, 18, 8, 0, 0);

test('mã xác minh: 6 chữ số, nhận trong khung hiện tại và khung trước, hết hạn sau đó', () => {
  const code = verifyCode(user, MIN, t0);
  assert.match(code, /^\d{6}$/);
  assert.equal(checkVerifyCode(user, code, MIN, t0), true);
  assert.equal(checkVerifyCode(user, code, MIN, t0 + MIN * 60_000), true); // vẫn dùng được ít nhất MIN phút
  assert.equal(checkVerifyCode(user, code, MIN, t0 + 2 * MIN * 60_000), false); // quá hai khung thì hết hạn
});

test('mã xác minh: gắn với người dùng và email, sai định dạng thì từ chối', () => {
  const code = verifyCode(user, MIN, t0);
  assert.equal(checkVerifyCode({ ...user, email: 'ban@example.com' }, code, MIN, t0), true); // không phân biệt hoa thường
  assert.equal(checkVerifyCode({ ...user, id: 8 }, code, MIN, t0), false);
  assert.equal(checkVerifyCode({ ...user, email: 'khac@example.com' }, code, MIN, t0), false);
  assert.equal(checkVerifyCode(user, '12345', MIN, t0), false);
  assert.equal(checkVerifyCode(user, 'abcdef', MIN, t0), false);
});
