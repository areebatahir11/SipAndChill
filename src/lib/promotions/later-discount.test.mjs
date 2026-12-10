import test from 'node:test';
import assert from 'node:assert/strict';
import { laterDiscount } from './manual-discount.mjs';
import { settlePayments } from '../payments.mjs';

const order = (totalMinor, paidMinor, extra) => laterDiscount({ totalMinor, paidMinor, ...extra });

test('partially paid: the small remainder can be given as discount', () => {
  assert.deepEqual(order(40000, 38000, { amountMinor: 2000 }), { minor: 2000, error: '' });
  const pay = settlePayments(38000, 38000, []);
  assert.equal(pay.status, 'PAID');
  assert.equal(pay.paidMinor, 38000);
  assert.equal(pay.rows.length, 0);
});
test('percentage is of the whole order total', () => {
  assert.equal(order(40000, 10000, { percentH: 1000 }).minor, 4000);
});
test('never more than outstanding', () => {
  assert.match(order(40000, 38000, { amountMinor: 2100 }).error, /outstanding/);
  assert.match(order(40000, 38000, { percentH: 1000 }).error, /outstanding/);
});
test('never more than 50% of the order', () => {
  assert.match(order(40000, 100, { amountMinor: 20100 }).error, /50%/);
  assert.match(order(40000, 0, { percentH: 5100 }).error, /50%/);
});
test('both kinds at once and negative values are refused', () => {
  assert.ok(order(40000, 0, { percentH: 100, amountMinor: 100 }).error);
  assert.ok(order(40000, 0, { amountMinor: -1 }).error);
});
test('nothing paid yet: at least Rs 1 stays payable', () => {
  assert.match(order(100, 0, { amountMinor: 50 }).error, /Rs 1/);
});
