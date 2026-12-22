export type CommissionItemType = 'service' | 'product';
export type CommissionCalculationType = 'percentage' | 'fixed';

export type CommissionRuleLike = {
  id: string;
  priority: number;
  itemType: 'all' | CommissionItemType;
  locationId: string | null;
  professionalId: string | null;
  serviceId: string | null;
  productId: string | null;
  calculationType: CommissionCalculationType;
  percentage: number | null;
  fixedAmount: number | null;
  effectiveFrom: string;
  effectiveUntil: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CommissionSaleLine = {
  id: string;
  grossAmount: number;
  quantity: number;
};

export type CommissionRuleContext = {
  itemType: CommissionItemType;
  locationId: string | null;
  professionalId: string;
  serviceId: string | null;
  productId: string | null;
  effectiveAt: string;
};

export type CommissionSnapshot = {
  calculationType: CommissionCalculationType;
  percentage: number | null;
  fixedAmount: number | null;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  quantity: number;
  commissionAmount: number;
};

const toCents = (value: number) => Math.round((value + Number.EPSILON) * 100);
const fromCents = (value: number) => Math.round(value) / 100;
const roundMoney = (value: number) => fromCents(toCents(value));

/**
 * Allocate a sale-wide discount to line items in stable UUID order.
 * Cumulative rounding guarantees that the allocated cents add up to the
 * exact transaction discount instead of losing cents across many lines.
 */
export function allocateCommissionDiscount(
  lines: CommissionSaleLine[],
  discount: number,
): Record<string, number> {
  const ordered = [...lines].sort((a, b) => a.id.localeCompare(b.id));
  const grossCents = ordered.map((line) =>
    Math.max(0, toCents(line.grossAmount)),
  );
  const subtotalCents = grossCents.reduce((sum, amount) => sum + amount, 0);
  const discountCents = Math.min(Math.max(0, toCents(discount)), subtotalCents);
  const allocations: Record<string, number> = {};
  let grossBeforeCents = 0;
  let discountBeforeCents = 0;

  ordered.forEach((line, index) => {
    const grossLineCents = grossCents[index];
    const grossAfterCents = grossBeforeCents + grossLineCents;
    const discountAfterCents =
      subtotalCents > 0
        ? Math.round((discountCents * grossAfterCents) / subtotalCents)
        : 0;
    allocations[line.id] = fromCents(discountAfterCents - discountBeforeCents);
    grossBeforeCents = grossAfterCents;
    discountBeforeCents = discountAfterCents;
  });

  return allocations;
}

/** Resolve one immutable rule snapshot for the POS sale timestamp. */
export function resolveCommissionRule(
  rules: CommissionRuleLike[],
  context: CommissionRuleContext,
): CommissionRuleLike | null {
  const effectiveAt = Date.parse(context.effectiveAt);
  if (!Number.isFinite(effectiveAt)) return null;

  const matches = rules.filter((rule) => {
    const startsAt = Date.parse(rule.effectiveFrom);
    const endsAt = rule.effectiveUntil
      ? Date.parse(rule.effectiveUntil)
      : Number.POSITIVE_INFINITY;
    if (
      !rule.active ||
      !Number.isFinite(startsAt) ||
      effectiveAt < startsAt ||
      effectiveAt >= endsAt
    )
      return false;
    if (rule.locationId !== null && rule.locationId !== context.locationId)
      return false;
    if (
      rule.professionalId !== null &&
      rule.professionalId !== context.professionalId
    )
      return false;
    if (rule.itemType !== 'all' && rule.itemType !== context.itemType)
      return false;
    if (rule.serviceId !== null && rule.serviceId !== context.serviceId)
      return false;
    if (rule.productId !== null && rule.productId !== context.productId)
      return false;
    return true;
  });

  const specificity = (rule: CommissionRuleLike) =>
    (rule.professionalId ? 4 : 0) +
    (rule.locationId ? 2 : 0) +
    (rule.itemType !== 'all' ? 1 : 0) +
    (rule.serviceId || rule.productId ? 2 : 0);

  matches.sort(
    (a, b) =>
      b.priority - a.priority ||
      specificity(b) - specificity(a) ||
      Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
  return matches[0] ?? null;
}

/**
 * Calculate a commission against the discounted POS line value.
 * Fixed-per-unit commissions are prorated by the same discount ratio so
 * discounts reduce both percentage and fixed commissions consistently.
 */
export function calculateCommissionSnapshot(input: {
  grossAmount: number;
  discountAmount: number;
  quantity: number;
  calculationType: CommissionCalculationType;
  percentage?: number | null;
  fixedAmount?: number | null;
}): CommissionSnapshot {
  const grossAmount = roundMoney(Math.max(0, input.grossAmount));
  const discountAmount = roundMoney(
    Math.min(grossAmount, Math.max(0, input.discountAmount)),
  );
  const netAmount = roundMoney(grossAmount - discountAmount);
  const quantity = input.quantity;
  if (!Number.isFinite(quantity) || quantity <= 0)
    throw new RangeError('Commission quantity must be positive');

  const percentage =
    input.calculationType === 'percentage'
      ? Number(input.percentage ?? 0)
      : null;
  const fixedAmount =
    input.calculationType === 'fixed' ? Number(input.fixedAmount ?? 0) : null;
  if (
    input.calculationType === 'percentage' &&
    (!Number.isFinite(percentage) || percentage! < 0 || percentage! > 100)
  ) {
    throw new RangeError('Commission percentage must be between 0 and 100');
  }
  if (
    input.calculationType === 'fixed' &&
    (!Number.isFinite(fixedAmount) || fixedAmount! < 0)
  ) {
    throw new RangeError('Fixed commission must be non-negative');
  }

  const commissionAmount =
    input.calculationType === 'fixed'
      ? grossAmount > 0
        ? roundMoney((fixedAmount! * quantity * netAmount) / grossAmount)
        : 0
      : roundMoney((netAmount * percentage!) / 100);

  return {
    calculationType: input.calculationType,
    percentage,
    fixedAmount,
    grossAmount,
    discountAmount,
    netAmount,
    quantity,
    commissionAmount,
  };
}

/**
 * Return the additional negative adjustment required after cumulative refunds.
 * Call with the immutable sale snapshot and all refunded quantity/net value.
 */
export function calculateRefundCommissionAdjustment(input: {
  snapshot: CommissionSnapshot;
  cumulativeRefundQuantity: number;
  cumulativeRefundNetAmount: number;
  previouslyReversedAmount: number;
}): number {
  const { snapshot } = input;
  const targetReversal =
    snapshot.calculationType === 'fixed'
      ? roundMoney(
          input.cumulativeRefundQuantity *
            Number(snapshot.fixedAmount ?? 0) *
            (snapshot.grossAmount > 0
              ? snapshot.netAmount / snapshot.grossAmount
              : 0),
        )
      : roundMoney(
          (input.cumulativeRefundNetAmount * Number(snapshot.percentage ?? 0)) /
            100,
        );
  const alreadyReversed = roundMoney(
    Math.max(0, input.previouslyReversedAmount),
  );
  return -roundMoney(Math.max(0, targetReversal - alreadyReversed));
}

/** Idempotency helper used in tests and background settlement retries. */
export function shouldCreateCommissionForLine(
  transactionItemId: string,
  existingTransactionItemIds: ReadonlySet<string>,
): boolean {
  return !existingTransactionItemIds.has(transactionItemId);
}
