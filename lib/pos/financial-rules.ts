export type PosFinancialLine = {
  quantity: number;
  unitPrice: number;
};

export type PosTotals = {
  subtotal: number;
  discount: number;
  total: number;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
};

export type PosCashPositionInput = {
  openingFloat: number;
  cashSales: number;
  cashIn: number;
  cashOut: number;
  cashRefunds: number;
};

export type PosCashPosition = {
  expectedCash: number;
  expectedCashCents: number;
};

export type PosRefundResult = {
  paidCents: number;
  alreadyRefundedCents: number;
  refundCents: number;
  remainingCents: number;
};

function assertSafeCents(value: number, label: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} exceeds the supported monetary range`);
  }
  return value;
}

/**
 * Converts a euro amount to integer cents.
 * POS calculations use integer cents after each monetary rounding boundary.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new TypeError('Money amounts must be finite numbers');
  }

  return assertSafeCents(Math.round((amount + Number.EPSILON) * 100), 'Amount');
}

export function fromCents(cents: number): number {
  return assertSafeCents(cents, 'Cents') / 100;
}

function nonNegativeCents(amount: number, label: string): number {
  const cents = toCents(amount);
  if (cents < 0) {
    throw new RangeError(`${label} cannot be negative`);
  }
  return cents;
}

/**
 * Mirrors the database sale rule: round each line total to two decimal
 * places, then sum the rounded line totals and apply a capped fixed discount.
 */
export function calculatePosTotals(
  items: readonly PosFinancialLine[],
  requestedDiscount: number,
): PosTotals {
  const subtotalCents = assertSafeCents(
    items.reduce((sum, item) => {
      if (
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 100_000
      ) {
        throw new RangeError('Item quantity must be greater than zero and at most 100000');
      }

      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        throw new RangeError('Item unit price must be a non-negative finite number');
      }

      const lineCents = Math.round(
        (item.quantity * item.unitPrice + Number.EPSILON) * 100,
      );

      return assertSafeCents(sum + lineCents, 'Subtotal');
    }, 0),
    'Subtotal',
  );

  const discountCents = Math.min(
    nonNegativeCents(requestedDiscount, 'Discount'),
    subtotalCents,
  );
  const totalCents = subtotalCents - discountCents;

  return {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discountCents),
    total: fromCents(totalCents),
    subtotalCents,
    discountCents,
    totalCents,
  };
}

/**
 * Calculates the physical cash expected in a drawer at close.
 * Only settled cash movements should be passed to this function.
 */
export function calculateExpectedCash(
  input: PosCashPositionInput,
): PosCashPosition {
  const openingFloat = nonNegativeCents(input.openingFloat, 'Opening float');
  const cashSales = nonNegativeCents(input.cashSales, 'Cash sales');
  const cashIn = nonNegativeCents(input.cashIn, 'Cash in');
  const cashOut = nonNegativeCents(input.cashOut, 'Cash out');
  const cashRefunds = nonNegativeCents(input.cashRefunds, 'Cash refunds');

  const expectedCashCents = assertSafeCents(
    openingFloat + cashSales + cashIn - cashOut - cashRefunds,
    'Expected cash',
  );
  if (expectedCashCents < 0) {
    throw new RangeError('Expected cash cannot be negative; check cash movements');
  }

  return {
    expectedCash: fromCents(expectedCashCents),
    expectedCashCents,
  };
}

/**
 * Validates a partial or full refund against the original settled payment.
 * The caller remains responsible for authorization and recording the refund.
 */
export function calculateRefund(
  paidAmount: number,
  alreadyRefundedAmount: number,
  requestedRefundAmount: number,
): PosRefundResult {
  const paidCents = nonNegativeCents(paidAmount, 'Paid amount');
  const alreadyRefundedCents = nonNegativeCents(
    alreadyRefundedAmount,
    'Already refunded amount',
  );
  const refundCents = nonNegativeCents(
    requestedRefundAmount,
    'Requested refund amount',
  );

  if (paidCents <= 0) {
    throw new RangeError('A refund requires a positive settled payment');
  }

  if (alreadyRefundedCents > paidCents) {
    throw new RangeError('Recorded refunds cannot exceed the original payment');
  }

  if (refundCents <= 0) {
    throw new RangeError('Refund amount must be greater than zero');
  }

  const remainingBeforeRefund = paidCents - alreadyRefundedCents;
  if (refundCents > remainingBeforeRefund) {
    throw new RangeError('Refund amount exceeds the remaining refundable balance');
  }

  return {
    paidCents,
    alreadyRefundedCents,
    refundCents,
    remainingCents: remainingBeforeRefund - refundCents,
  };
}
