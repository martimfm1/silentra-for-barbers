export type EnterpriseBillingInterval = 'month' | 'year' | 'one_time';
export type EnterprisePricingCategory =
  | 'base'
  | 'locations'
  | 'professionals'
  | 'websites'
  | 'integrations'
  | 'support'
  | 'implementation'
  | 'customizations';
export interface EnterprisePricingComponent {
  id: string;
  component_key: string;
  name: string;
  category: EnterprisePricingCategory;
  interval: EnterpriseBillingInterval;
  unit_amount_cents: number;
  included_quantity: number;
  min_quantity: number;
  max_quantity: number | null;
  tax_rate_bps: number;
  active: boolean;
}
export interface EnterprisePricingDiscount {
  id: string;
  code: string | null;
  name: string;
  discount_type: 'percentage' | 'fixed';
  value: number;
  scope: 'global' | 'component';
  component_id: string | null;
  priority: number;
  combinable: boolean;
  max_discount_cents: number | null;
  minimum_subtotal_cents: number;
  valid_from: string | null;
  valid_until: string | null;
  active: boolean;
}
export interface EnterprisePricingInput {
  locations: number;
  professionals: number;
  interval: 'month' | 'year';
  extras: Array<{ componentId: string; quantity: number }>;
  discountCodes?: string[];
  now?: Date;
}
export interface EnterprisePriceLine {
  componentId: string;
  key: string;
  name: string;
  category: EnterprisePricingCategory;
  interval: EnterpriseBillingInterval;
  quantity: number;
  includedQuantity: number;
  unitAmountCents: number;
  subtotalCents: number;
  discountCents: number;
  taxableAmountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
}
export interface EnterprisePricingResult {
  currency: 'EUR';
  catalogVersionId: string;
  interval: 'month' | 'year';
  lines: EnterprisePriceLine[];
  discounts: Array<{
    id: string;
    code: string | null;
    name: string;
    amountCents: number;
  }>;
  monthlyRecurringCents: number;
  annualRecurringCents: number;
  oneTimeCents: number;
  equivalentMonthlyCents: number;
  billedNowCents: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}
const MAX_QUANTITY = 500;
const MAX_MONEY_CENTS = 100_000_000;
function assertQuantity(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_QUANTITY)
    throw new Error(`INVALID_${label.toUpperCase()}_QUANTITY`);
}
function assertMoney(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_MONEY_CENTS)
    throw new Error(`INVALID_${label.toUpperCase()}_AMOUNT`);
}
function roundBps(amount: number, bps: number): number {
  return Math.round((amount * bps) / 10_000);
}
function isValidNow(discount: EnterprisePricingDiscount, now: Date): boolean {
  const start = discount.valid_from
    ? Date.parse(discount.valid_from)
    : -Infinity;
  const end = discount.valid_until
    ? Date.parse(discount.valid_until)
    : Infinity;
  return discount.active && start <= now.getTime() && now.getTime() < end;
}
export function calculateEnterprisePrice(args: {
  catalogVersionId: string;
  components: EnterprisePricingComponent[];
  discounts: EnterprisePricingDiscount[];
  input: EnterprisePricingInput;
  annualDiscountBps?: number;
  minimumRecurringCents?: number;
}): EnterprisePricingResult {
  const { input } = args;
  assertQuantity(input.locations, 'locations');
  assertQuantity(input.professionals, 'professionals');
  if (input.locations < 1) throw new Error('AT_LEAST_ONE_LOCATION_REQUIRED');
  if (input.professionals < 1)
    throw new Error('AT_LEAST_ONE_PROFESSIONAL_REQUIRED');
  if (!['month', 'year'].includes(input.interval))
    throw new Error('INVALID_INTERVAL');
  const annualDiscountBps = args.annualDiscountBps ?? 0;
  if (
    !Number.isInteger(annualDiscountBps) ||
    annualDiscountBps < 0 ||
    annualDiscountBps > 10_000
  )
    throw new Error('INVALID_ANNUAL_DISCOUNT');
  const active = args.components.filter((c) => c.active);
  const byId = new Map(active.map((c) => [c.id, c]));
  const quantities = new Map<string, number>();
  const add = (id: string, quantity: number) => {
    assertQuantity(quantity, id);
    quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  };
  const base = active.find((c) => c.category === 'base');
  const location = active.find((c) => c.category === 'locations');
  const professional = active.find((c) => c.category === 'professionals');
  if (!base) throw new Error('BASE_COMPONENT_NOT_CONFIGURED');
  if (!location) throw new Error('LOCATION_COMPONENT_NOT_CONFIGURED');
  if (!professional) throw new Error('PROFESSIONAL_COMPONENT_NOT_CONFIGURED');
  add(base.id, Math.max(1, base.min_quantity));
  add(location.id, input.locations);
  add(professional.id, input.professionals);
  const seen = new Set<string>();
  for (const extra of input.extras) {
    if (seen.has(extra.componentId))
      throw new Error('DUPLICATE_EXTRA_COMPONENT');
    seen.add(extra.componentId);
    const component = byId.get(extra.componentId);
    if (
      !component ||
      ['base', 'locations', 'professionals'].includes(component.category)
    )
      throw new Error('INVALID_EXTRA_COMPONENT');
    add(component.id, extra.quantity);
  }
  const lines: EnterprisePriceLine[] = [];
  for (const [id, requested] of quantities) {
    const c = byId.get(id)!;
    assertMoney(c.unit_amount_cents, 'unit');
    if (
      !Number.isInteger(c.tax_rate_bps) ||
      c.tax_rate_bps < 0 ||
      c.tax_rate_bps > 100_000
    )
      throw new Error('INVALID_TAX_RATE');
    const quantity = Math.max(0, requested - c.included_quantity);
    if (
      quantity < c.min_quantity ||
      (c.max_quantity !== null && quantity > c.max_quantity)
    )
      throw new Error('COMPONENT_QUANTITY_OUT_OF_RANGE');
    const unitAmountCents =
      c.interval === 'one_time'
        ? c.unit_amount_cents
        : input.interval === 'year'
          ? c.interval === 'month'
            ? c.unit_amount_cents * 12
            : c.unit_amount_cents
          : c.interval === 'year'
            ? Math.round(c.unit_amount_cents / 12)
            : c.unit_amount_cents;
    const subtotalCents = unitAmountCents * quantity;
    assertMoney(subtotalCents, 'line');
    lines.push({
      componentId: id,
      key: c.component_key,
      name: c.name,
      category: c.category,
      interval: c.interval === 'one_time' ? 'one_time' : input.interval,
      quantity,
      includedQuantity: c.included_quantity,
      unitAmountCents,
      subtotalCents,
      discountCents: 0,
      taxableAmountCents: subtotalCents,
      taxRateBps: c.tax_rate_bps,
      taxCents: 0,
      totalCents: subtotalCents,
    });
  }
  const recurring = lines.filter((l) => l.interval !== 'one_time');
  const requestedCodes = [
    ...new Set((input.discountCodes ?? []).map((c) => c.trim().toUpperCase())),
  ];
  const now = input.now ?? new Date();
  const automatic = args.discounts.filter(
    (item) => item.code === null && isValidNow(item, now),
  );
  const selected = [
    ...automatic,
    ...requestedCodes.map((code) => {
      const d = args.discounts.find(
        (item) => item.code?.toUpperCase() === code,
      );
      if (!d || !isValidNow(d, now))
        throw new Error('INVALID_OR_EXPIRED_DISCOUNT');
      return d;
    }),
  ].sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
  const applied: EnterprisePricingResult['discounts'] = [];
  let previousAllowsCombination = true;
  for (const d of selected) {
    if (
      !Number.isSafeInteger(d.value) ||
      d.value < 0 ||
      (d.discount_type === 'percentage' && d.value > 10_000)
    )
      throw new Error('INVALID_DISCOUNT_VALUE');
    if (applied.length > 0 && (!previousAllowsCombination || !d.combinable))
      throw new Error('DISCOUNTS_NOT_COMPATIBLE');
    const eligible =
      d.scope === 'global'
        ? lines
        : lines.filter((l) => l.componentId === d.component_id);
    const eligibleSubtotal = eligible.reduce(
      (s, l) => s + l.subtotalCents - l.discountCents,
      0,
    );
    if (eligibleSubtotal < d.minimum_subtotal_cents)
      throw new Error('DISCOUNT_MINIMUM_NOT_MET');
    let remaining =
      d.discount_type === 'percentage'
        ? roundBps(eligibleSubtotal, d.value)
        : d.value;
    if (d.max_discount_cents !== null)
      remaining = Math.min(remaining, d.max_discount_cents);
    remaining = Math.min(remaining, eligibleSubtotal);
    const original = remaining;
    // Allocate proportionally using floor shares, then distribute rounding cents
    // only to lines that still have undiscounted value. Never over-discount a line.
    const allocations = eligible.map((line) => {
      const available = line.subtotalCents - line.discountCents;
      return eligibleSubtotal > 0
        ? Math.min(
            available,
            Math.floor((original * available) / eligibleSubtotal),
          )
        : 0;
    });
    remaining -= allocations.reduce((sum, share) => sum + share, 0);
    for (let i = 0; i < eligible.length && remaining > 0; i++) {
      const line = eligible[i];
      const available =
        line.subtotalCents - line.discountCents - allocations[i];
      const extra = Math.min(available, remaining);
      allocations[i] += extra;
      remaining -= extra;
    }
    if (remaining !== 0)
      throw new Error('DISCOUNT_ALLOCATION_INVARIANT_FAILED');
    eligible.forEach((line, index) => {
      line.discountCents += allocations[index];
    });
    applied.push({
      id: d.id,
      code: d.code,
      name: d.name,
      amountCents: original,
    });
    previousAllowsCombination = d.combinable;
  }
  if (input.interval === 'year' && annualDiscountBps > 0) {
    if (applied.length > 0 && !previousAllowsCombination)
      throw new Error('DISCOUNTS_NOT_COMPATIBLE');
    const basis = recurring.reduce(
      (s, l) => s + l.subtotalCents - l.discountCents,
      0,
    );
    const amount = roundBps(basis, annualDiscountBps);
    let remaining = amount;
    for (let i = 0; i < recurring.length && remaining > 0; i++) {
      const l = recurring[i];
      const available = l.subtotalCents - l.discountCents;
      const share =
        i === recurring.length - 1
          ? Math.min(available, remaining)
          : Math.min(available, roundBps(available, annualDiscountBps));
      l.discountCents += share;
      remaining -= share;
    }
    if (amount > 0)
      applied.push({
        id: 'annual-discount',
        code: null,
        name: 'Desconto anual',
        amountCents: amount - Math.max(0, remaining),
      });
  }
  const postDiscountRecurring = recurring.reduce(
    (s, l) => s + l.subtotalCents - l.discountCents,
    0,
  );
  if (postDiscountRecurring < (args.minimumRecurringCents ?? 0))
    throw new Error('MINIMUM_CONTRACT_VALUE_NOT_MET');
  for (const l of lines) {
    l.taxableAmountCents = Math.max(0, l.subtotalCents - l.discountCents);
    l.taxCents = roundBps(l.taxableAmountCents, l.taxRateBps);
    l.totalCents = l.taxableAmountCents + l.taxCents;
  }
  const recurringNet = recurring.reduce((s, l) => s + l.taxableAmountCents, 0);
  const recurringTax = recurring.reduce((s, l) => s + l.taxCents, 0);
  const oneTime = lines.filter((l) => l.interval === 'one_time');
  const oneTimeNet = oneTime.reduce((s, l) => s + l.taxableAmountCents, 0);
  const oneTimeTax = oneTime.reduce((s, l) => s + l.taxCents, 0);
  const recurringWithTax = recurringNet + recurringTax;
  const monthlyRecurringCents =
    input.interval === 'year'
      ? Math.round(recurringWithTax / 12)
      : recurringWithTax;
  const annualRecurringCents =
    input.interval === 'year' ? recurringWithTax : recurringWithTax * 12;
  const subtotalCents = lines.reduce((s, l) => s + l.subtotalCents, 0);
  const discountCents = lines.reduce((s, l) => s + l.discountCents, 0);
  const taxCents = recurringTax + oneTimeTax;
  const totalCents = lines.reduce((s, l) => s + l.totalCents, 0);
  return {
    currency: 'EUR',
    catalogVersionId: args.catalogVersionId,
    interval: input.interval,
    lines,
    discounts: applied,
    monthlyRecurringCents,
    annualRecurringCents,
    oneTimeCents: oneTimeNet + oneTimeTax,
    equivalentMonthlyCents: monthlyRecurringCents,
    billedNowCents: totalCents,
    subtotalCents,
    discountCents,
    taxCents,
    totalCents,
  };
}
