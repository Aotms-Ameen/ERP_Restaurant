const test = require('node:test');
const assert = require('node:assert/strict');

// orderDiscounts requires config/prisma at load time, but the functions tested
// here are pure and never touch the database.
const {
  computeCouponDiscount,
  computeGiftApplied,
  serializeCoupon,
} = require('../services/orderDiscounts');

test('coupon: flat discount is applied and capped at subtotal', () => {
  assert.equal(computeCouponDiscount({ amount: 200, percent: 0, min_order: 0 }, 500), 200);
  assert.equal(computeCouponDiscount({ amount: 900, percent: 0, min_order: 0 }, 500), 500);
});

test('coupon: percentage discount respects max_discount', () => {
  assert.equal(
    computeCouponDiscount({ amount: 0, percent: 20, min_order: 0, max_discount: 150 }, 1000),
    150,
  );
  assert.equal(
    computeCouponDiscount({ amount: 0, percent: 10, min_order: 0, max_discount: null }, 250),
    25,
  );
});

test('coupon: min_order is enforced', () => {
  assert.throws(
    () => computeCouponDiscount({ amount: 200, min_order: 1000 }, 999),
    (err) => err.code === 'COUPON_MIN_ORDER' && err.statusCode === 400,
  );
});

test('coupon: zero-value or negative subtotal produces an error', () => {
  assert.throws(
    () => computeCouponDiscount({ amount: 100, min_order: 0 }, 0),
    (err) => err.code === 'COUPON_INVALID',
  );
  assert.throws(
    () => computeCouponDiscount({ amount: 100, min_order: 0 }, -50),
    (err) => err.code === 'COUPON_INVALID',
  );
});

test('gift card: never applies more than balance or payable amount', () => {
  assert.equal(computeGiftApplied(500, undefined, 800), 500);
  assert.equal(computeGiftApplied(500, 200, 800), 200);
  assert.equal(computeGiftApplied(500, 500, 300), 300);
  assert.equal(computeGiftApplied(120.55, '50', 800), 50);
});

test('gift card: rejects invalid requested amounts and empty orders', () => {
  assert.throws(() => computeGiftApplied(100, -5, 200), (err) => err.code === 'GIFT_CARD_AMOUNT_INVALID');
  assert.throws(() => computeGiftApplied(100, 'abc', 200), (err) => err.code === 'GIFT_CARD_AMOUNT_INVALID');
  assert.throws(() => computeGiftApplied(100, undefined, 0), (err) => err.code === 'GIFT_CARD_NOTHING_TO_APPLY');
  assert.throws(() => computeGiftApplied(0, undefined, 200), (err) => err.code === 'GIFT_CARD_NOTHING_TO_APPLY');
});

test('serializeCoupon flips an expired active coupon to expired status', () => {
  const past = new Date(Date.now() - 60_000);
  const future = new Date(Date.now() + 60_000);
  const expired = serializeCoupon({ id: 'c1', code: 'BB-RW-AAAA-BBBB', status: 'active', expires_at: past });
  const active = serializeCoupon({ id: 'c2', code: 'BB-RW-CCCC-DDDD', status: 'active', expires_at: future });
  assert.equal(expired.status, 'expired');
  assert.equal(expired.is_used, false);
  assert.equal(active.status, 'active');
  assert.equal(expired._id, 'c1');
});
