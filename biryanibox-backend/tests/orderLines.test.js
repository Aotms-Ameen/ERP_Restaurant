const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeOrderItems,
  MAX_LINE_QUANTITY,
  MAX_ORDER_LINES,
} = require('../utils/orderLines');

const menu = new Map([
  ['m1', { id: 'm1', name: 'Hyderabadi Chicken Biryani', price: 320 }],
  ['m2', { id: 'm2', name: 'Gulab Jamun', price: 60.5 }],
  ['m3', { id: 'm3', name: 'Broken Price Item', price: NaN }],
  ['m4', { id: 'm4', name: 'Negative Price Item', price: -10 }],
]);

test('rejects missing or empty items', () => {
  for (const items of [undefined, null, [], 'not-an-array']) {
    const result = normalizeOrderItems(items, menu);
    assert.equal(result.error.code, 'NO_ITEMS');
    assert.equal(result.error.status, 400);
  }
});

test('rejects too many lines', () => {
  const items = Array.from({ length: MAX_ORDER_LINES + 1 }, () => ({ menu_item_id: 'm1', quantity: 1 }));
  const result = normalizeOrderItems(items, menu);
  assert.equal(result.error.code, 'TOO_MANY_ITEMS');
});

test('rejects unknown menu items', () => {
  const result = normalizeOrderItems([{ menu_item_id: 'missing', quantity: 1 }], menu);
  assert.equal(result.error.code, 'MENU_ITEM_NOT_FOUND');
  assert.equal(result.error.status, 404);
});

test('rejects zero, negative, fractional, NaN and oversized quantities', () => {
  for (const quantity of [0, -1, 1.5, '2.5', NaN, Infinity, MAX_LINE_QUANTITY + 1, undefined]) {
    const result = normalizeOrderItems([{ menu_item_id: 'm1', quantity }], menu);
    assert.equal(result.error.code, 'INVALID_QUANTITY', `quantity ${String(quantity)} should be rejected`);
  }
});

test('rejects menu items with an invalid price', () => {
  assert.equal(normalizeOrderItems([{ menu_item_id: 'm3', quantity: 1 }], menu).error.code, 'INVALID_PRICE');
  assert.equal(normalizeOrderItems([{ menu_item_id: 'm4', quantity: 1 }], menu).error.code, 'INVALID_PRICE');
});

test('computes subtotal from database price, ignoring any client-sent price', () => {
  const result = normalizeOrderItems([
    { menu_item_id: 'm1', quantity: 2, price: 1, unit_price: 1 },
    { menu_item_id: 'm2', quantity: 3, price: 0 },
  ], menu);
  assert.equal(result.error, undefined);
  assert.equal(result.subtotal, 2 * 320 + 3 * 60.5);
  assert.deepEqual(result.orderItems, [
    { menu_item_id: 'm1', name: 'Hyderabadi Chicken Biryani', quantity: 2, unit_price: 320 },
    { menu_item_id: 'm2', name: 'Gulab Jamun', quantity: 3, unit_price: 60.5 },
  ]);
});

test('rounds subtotal to paise', () => {
  const result = normalizeOrderItems([{ menu_item_id: 'm2', quantity: 3 }], new Map([
    ['m2', { id: 'm2', name: 'Fractional', price: 0.1 }],
  ]));
  assert.equal(result.subtotal, 0.3);
});
