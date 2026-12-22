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

export type PosRefundPreviewLine = {
  id: string;
  quantity: number;
  total: number;
  returnedQuantity: number;
  returnedAmount: number;
  returnQuantity: number;
  refundCents: number;
};

export type PosRefundPreview = {
  lines: PosRefundPreviewLine[];
  refundTotalCents: number;
};

export type PosRefundResult = {
  paidCents: number;
  alreadyRefundedCents: number;
  refundCents: number;
  remainingCents: number;
};

export type PosPaymentMethod = 'cash' | 'card' | 'transfer' | 'other';

export type PosPaymentAllocationInput = {
  method: PosPaymentMethod;
  amount: number;
};

export type PosPaymentAllocation = {
  method: PosPaymentMethod;
  amount: number;
  amountCents: number;
};

export type PosPaymentSplit = {
  allocations: PosPaymentAllocation[];
  paymentMethod: PosPaymentMethod | 'split';
  totalCents: number;
  cashAmountCents: number;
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
        throw new RangeError(
          'Item quantity must be greater than zero and at most 100000',
        );
      }

      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        throw new RangeError(
          'Item unit price must be a non-negative finite number',
        );
      }

      const lineCents = Math.round(
        (item.quantity * item.unitPrice + Number.EPSILON) * 100,
      );

      return assertSafeCents(sum + lineCents, 'Subtotal');
    }, 0),
    'Subtotal',
  );

  const discountCents = Math.min(
    Math.max(0, toCents(requestedDiscount)),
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
 * Validates a split tender in integer cents. A split must contain two to four
 * distinct payment methods and exactly settle the sale total.
 */
export function calculatePaymentSplit(
  totalAmount: number,
  allocations: readonly PosPaymentAllocationInput[],
): PosPaymentSplit {
  const totalCents = nonNegativeCents(totalAmount, 'Sale total');
  if (totalCents <= 0) {
    throw new RangeError('Split tender requires a positive sale total');
  }

  if (allocations.length < 2 || allocations.length > 4) {
    throw new RangeError(
      'Split tender must contain between two and four payments',
    );
  }

  const allowedMethods = new Set<PosPaymentMethod>([
    'cash',
    'card',
    'transfer',
    'other',
  ]);
  const seenMethods = new Set<PosPaymentMethod>();
  let allocatedCents = 0;
  let cashAmountCents = 0;

  const normalized = allocations.map((allocation) => {
    if (!allowedMethods.has(allocation.method)) {
      throw new TypeError('Payment method is invalid');
    }
    if (seenMethods.has(allocation.method)) {
      throw new RangeError('Each split payment method can only be used once');
    }
    seenMethods.add(allocation.method);

    const amountCents = nonNegativeCents(allocation.amount, 'Payment amount');
    if (amountCents <= 0) {
      throw new RangeError('Each split payment must be greater than zero');
    }

    allocatedCents = assertSafeCents(
      allocatedCents + amountCents,
      'Allocated payment total',
    );
    if (allocation.method === 'cash') {
      cashAmountCents = assertSafeCents(
        cashAmountCents + amountCents,
        'Cash payment total',
      );
    }

    return {
      method: allocation.method,
      amount: fromCents(amountCents),
      amountCents,
    };
  });

  if (allocatedCents !== totalCents) {
    throw new RangeError(
      allocatedCents < totalCents
        ? 'Split payments do not cover the sale total'
        : 'Split payments exceed the sale total',
    );
  }

  return {
    allocations: normalized,
    paymentMethod: 'split',
    totalCents,
    cashAmountCents,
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
    throw new RangeError(
      'Expected cash cannot be negative; check cash movements',
    );
  }

  return {
    expectedCash: fromCents(expectedCashCents),
    expectedCashCents,
  };
}

/**
 * Mirrors the database's item-refund amount allocation. The original discount
 * is distributed proportionally using cumulative rounding ordered by item ID.
 * Cumulative returned quantity is rounded once per line, so repeated returns
 * can never refund more than the line's net original amount.
 */
export function calculateItemRefundPreview(
  subtotal: number,
  discount: number,
  lines: readonly Omit<PosRefundPreviewLine, 'refundCents'>[],
): PosRefundPreview {
  const subtotalCents = nonNegativeCents(subtotal, 'Sale subtotal');
  const discountCents = nonNegativeCents(discount, 'Sale discount');
  if (discountCents > subtotalCents) {
    throw new RangeError('Sale discount cannot exceed the subtotal');
  }

  const sorted = [...lines].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const seen = new Set<string>();
  let grossBeforeCents = 0;
  let refundTotalCents = 0;
  const preview: PosRefundPreviewLine[] = [];

  for (const line of sorted) {
    if (!line.id || seen.has(line.id)) {
      throw new TypeError('Refund preview item identifiers must be unique');
    }
    seen.add(line.id);

    if (
      !Number.isFinite(line.quantity) ||
      line.quantity <= 0 ||
      !Number.isFinite(line.returnedQuantity) ||
      line.returnedQuantity < 0 ||
      line.returnedQuantity > line.quantity ||
      !Number.isFinite(line.returnQuantity) ||
      line.returnQuantity < 0 ||
      line.returnedQuantity + line.returnQuantity > line.quantity + 1e-9
    ) {
      throw new RangeError(
        'Refund quantity exceeds the remaining sold quantity',
      );
    }

    const grossLineCents = nonNegativeCents(line.total, 'Item total');
    const previousAmountCents = nonNegativeCents(
      line.returnedAmount,
      'Previously refunded item amount',
    );
    let lineDiscountCents = 0;
    if (subtotalCents > 0) {
      const discountBefore = Math.round(
        (discountCents * grossBeforeCents) / subtotalCents,
      );
      const discountAfter = Math.round(
        (discountCents * (grossBeforeCents + grossLineCents)) / subtotalCents,
      );
      lineDiscountCents = discountAfter - discountBefore;
    }

    const netLineCents = grossLineCents - lineDiscountCents;
    const targetRefundCents = Math.round(
      (netLineCents * (line.returnedQuantity + line.returnQuantity)) /
        line.quantity,
    );
    const refundCents = targetRefundCents - previousAmountCents;
    if (refundCents < 0) {
      throw new RangeError('Refund calculation cannot be negative');
    }

    preview.push({ ...line, refundCents });
    refundTotalCents = assertSafeCents(
      refundTotalCents + refundCents,
      'Refund total',
    );
    grossBeforeCents = assertSafeCents(
      grossBeforeCents + grossLineCents,
      'Sale subtotal',
    );
  }

  if (grossBeforeCents !== subtotalCents) {
    throw new RangeError(
      'Sale item totals do not match the transaction subtotal',
    );
  }

  return { lines: preview, refundTotalCents };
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
    throw new RangeError(
      'Refund amount exceeds the remaining refundable balance',
    );
  }

  return {
    paidCents,
    alreadyRefundedCents,
    refundCents,
    remainingCents: remainingBeforeRefund - refundCents,
  };
}
