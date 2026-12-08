import assert from 'node:assert/strict';
import {
  calculateExpectedCash,
  calculatePaymentSplit,
  calculatePosTotals,
  calculateRefund,
  fromCents,
  toCents,
} from '../../lib/pos/financial-rules';

const totals = calculatePosTotals(
  [
    { quantity: 2, unitPrice: 12.5 },
    { quantity: 1, unitPrice: 3.25 },
  ],
  2.5,
);
assert.deepEqual(totals, {
  subtotal: 28.25,
  discount: 2.5,
  total: 25.75,
  subtotalCents: 2_825,
  discountCents: 250,
  totalCents: 2_575,
});

const cappedDiscount = calculatePosTotals(
  [{ quantity: 1, unitPrice: 9.99 }],
  20,
);
assert.equal(cappedDiscount.discountCents, 999);
assert.equal(cappedDiscount.totalCents, 0);
assert.equal(
  calculatePosTotals([{ quantity: 1, unitPrice: 9.99 }], -5).discountCents,
  0,
);

// Each line follows the database's two-decimal rounding boundary.
assert.equal(
  calculatePosTotals(
    [
      { quantity: 1, unitPrice: 0.335 },
      { quantity: 1, unitPrice: 0.335 },
    ],
    0,
  ).subtotalCents,
  68,
);
assert.equal(toCents(10.005), 1_001);
assert.equal(fromCents(1_001), 10.01);

assert.throws(
  () => calculatePosTotals([{ quantity: 0, unitPrice: 5 }], 0),
  /quantity/,
);
assert.throws(
  () => calculatePosTotals([{ quantity: 1, unitPrice: Number.NaN }], 0),
  /unit price/,
);
assert.throws(() => calculatePosTotals([], Number.POSITIVE_INFINITY), /finite/);

const cashPosition = calculateExpectedCash({
  openingFloat: 100,
  cashSales: 82.4,
  cashIn: 20,
  cashOut: 15.5,
  cashRefunds: 12.4,
});
assert.equal(cashPosition.expectedCashCents, 17_450);
assert.equal(cashPosition.expectedCash, 174.5);
assert.throws(
  () =>
    calculateExpectedCash({
      openingFloat: 5,
      cashSales: 0,
      cashIn: 0,
      cashOut: 2,
      cashRefunds: 4,
    }),
  /cannot be negative/,
);

const fullRefund = calculateRefund(50, 12.5, 37.5);
assert.deepEqual(fullRefund, {
  paidCents: 5_000,
  alreadyRefundedCents: 1_250,
  refundCents: 3_750,
  remainingCents: 0,
});
assert.throws(() => calculateRefund(50, 30, 20.01), /remaining refundable/);
assert.throws(() => calculateRefund(50, 50, 0), /greater than zero/);
assert.throws(() => calculateRefund(50, 51, 1), /cannot exceed/);

const splitTender = calculatePaymentSplit(37.5, [
  { method: 'cash', amount: 10 },
  { method: 'card', amount: 27.5 },
]);
assert.deepEqual(splitTender, {
  allocations: [
    { method: 'cash', amount: 10, amountCents: 1_000 },
    { method: 'card', amount: 27.5, amountCents: 2_750 },
  ],
  paymentMethod: 'split',
  totalCents: 3_750,
  cashAmountCents: 1_000,
});
assert.throws(
  () =>
    calculatePaymentSplit(37.5, [
      { method: 'cash', amount: 10 },
      { method: 'card', amount: 27.49 },
    ]),
  /do not cover/,
);
assert.throws(
  () =>
    calculatePaymentSplit(37.5, [
      { method: 'cash', amount: 10 },
      { method: 'card', amount: 27.51 },
    ]),
  /exceed/,
);
assert.throws(
  () =>
    calculatePaymentSplit(10, [
      { method: 'cash', amount: 5 },
      { method: 'cash', amount: 5 },
    ]),
  /only be used once/,
);
assert.throws(
  () =>
    calculatePaymentSplit(10, [
      { method: 'cash', amount: 0 },
      { method: 'card', amount: 10 },
    ]),
  /greater than zero/,
);
assert.throws(
  () =>
    calculatePaymentSplit(10, [
      { method: 'bitcoin' as never, amount: 5 },
      { method: 'card', amount: 5 },
    ]),
  /method is invalid/,
);
assert.throws(
  () => calculatePaymentSplit(0, [
    { method: 'cash', amount: 1 },
    { method: 'card', amount: 0 },
  ]),
  /positive sale total/,
);

console.log('POS financial rules QA passed: line rounding, discount caps, split tender, cash close and refund limits.');
