import assert from 'node:assert/strict';
import { calculateEnterprisePrice } from '../../lib/billing/enterprise-pricing-engine';
const components = [
  {
    id: 'base',
    component_key: 'base',
    name: 'Base',
    category: 'base' as const,
    interval: 'month' as const,
    unit_amount_cents: 5000,
    included_quantity: 0,
    min_quantity: 1,
    max_quantity: 1,
    tax_rate_bps: 2300,
    active: true,
  },
  {
    id: 'loc',
    component_key: 'location',
    name: 'Location',
    category: 'locations' as const,
    interval: 'month' as const,
    unit_amount_cents: 1500,
    included_quantity: 1,
    min_quantity: 0,
    max_quantity: 20,
    tax_rate_bps: 2300,
    active: true,
  },
  {
    id: 'staff',
    component_key: 'staff',
    name: 'Professional',
    category: 'professionals' as const,
    interval: 'month' as const,
    unit_amount_cents: 700,
    included_quantity: 2,
    min_quantity: 0,
    max_quantity: 100,
    tax_rate_bps: 2300,
    active: true,
  },
  {
    id: 'web',
    component_key: 'website',
    name: 'Website',
    category: 'websites' as const,
    interval: 'one_time' as const,
    unit_amount_cents: 10000,
    included_quantity: 0,
    min_quantity: 0,
    max_quantity: 1,
    tax_rate_bps: 2300,
    active: true,
  },
];
const discounts = [
  {
    id: 'promo',
    code: 'SAVE10',
    name: '10% off',
    discount_type: 'percentage' as const,
    value: 1000,
    scope: 'global' as const,
    component_id: null,
    priority: 1,
    combinable: true,
    max_discount_cents: null,
    minimum_subtotal_cents: 0,
    valid_from: null,
    valid_until: null,
    active: true,
  },
];
const result = calculateEnterprisePrice({
  catalogVersionId: 'v1',
  components,
  discounts,
  input: {
    locations: 2,
    professionals: 4,
    interval: 'month',
    extras: [{ componentId: 'web', quantity: 1 }],
    discountCodes: ['SAVE10'],
    now: new Date('2026-12-15T00:00:00Z'),
  },
});
assert.equal(result.subtotalCents, 17900);
assert.equal(result.discountCents, 1790);
assert.equal(result.taxCents, 3706);
assert.equal(
  result.totalCents,
  result.subtotalCents - result.discountCents + result.taxCents,
);
assert.equal(result.oneTimeCents, 11070);
assert.equal(result.billedNowCents, result.totalCents);
const annual = calculateEnterprisePrice({
  catalogVersionId: 'v1',
  components,
  discounts: [],
  annualDiscountBps: 1000,
  input: {
    locations: 2,
    professionals: 4,
    interval: 'year',
    extras: [{ componentId: 'web', quantity: 1 }],
  },
});
assert.equal(annual.lines[0].unitAmountCents, 60000);
assert.equal(annual.annualRecurringCents, 104944);
assert.equal(annual.equivalentMonthlyCents, 8745);
assert.equal(annual.oneTimeCents, 12300);
assert.throws(
  () =>
    calculateEnterprisePrice({
      catalogVersionId: 'v1',
      components,
      discounts,
      input: { locations: -1, professionals: 2, interval: 'month', extras: [] },
    }),
  /INVALID_LOCATIONS_QUANTITY/,
);
assert.throws(
  () =>
    calculateEnterprisePrice({
      catalogVersionId: 'v1',
      components,
      discounts,
      input: {
        locations: 1,
        professionals: 1,
        interval: 'month',
        extras: [{ componentId: 'web', quantity: 2 }],
      },
    }),
  /COMPONENT_QUANTITY_OUT_OF_RANGE/,
);
assert.throws(
  () =>
    calculateEnterprisePrice({
      catalogVersionId: 'v1',
      components,
      discounts,
      input: {
        locations: 1,
        professionals: 1,
        interval: 'month',
        extras: [],
        discountCodes: ['NOPE'],
      },
    }),
  /INVALID_OR_EXPIRED_DISCOUNT/,
);
// Regression: a global discount across several one-cent lines must never
// allocate more discount to one line than its subtotal.
const tinyComponents = [
  {
    id: 'base',
    component_key: 'base',
    name: 'Base',
    category: 'base' as const,
    interval: 'month' as const,
    unit_amount_cents: 0,
    included_quantity: 0,
    min_quantity: 1,
    max_quantity: 1,
    tax_rate_bps: 0,
    active: true,
  },
  {
    id: 'loc',
    component_key: 'location',
    name: 'Location',
    category: 'locations' as const,
    interval: 'month' as const,
    unit_amount_cents: 0,
    included_quantity: 1,
    min_quantity: 0,
    max_quantity: 20,
    tax_rate_bps: 0,
    active: true,
  },
  {
    id: 'staff',
    component_key: 'staff',
    name: 'Professional',
    category: 'professionals' as const,
    interval: 'month' as const,
    unit_amount_cents: 0,
    included_quantity: 1,
    min_quantity: 0,
    max_quantity: 100,
    tax_rate_bps: 0,
    active: true,
  },
  ...['a', 'b', 'c'].map((id) => ({
    id,
    component_key: id,
    name: id,
    category: 'customizations' as const,
    interval: 'month' as const,
    unit_amount_cents: 1,
    included_quantity: 0,
    min_quantity: 0,
    max_quantity: 1,
    tax_rate_bps: 0,
    active: true,
  })),
];
const tinyDiscount = [
  {
    id: 'tiny-fixed',
    code: 'TINY2',
    name: 'Two cents',
    discount_type: 'fixed' as const,
    value: 2,
    scope: 'global' as const,
    component_id: null,
    priority: 1,
    combinable: true,
    max_discount_cents: null,
    minimum_subtotal_cents: 0,
    valid_from: null,
    valid_until: null,
    active: true,
  },
];
const tiny = calculateEnterprisePrice({
  catalogVersionId: 'tiny',
  components: tinyComponents,
  discounts: tinyDiscount,
  input: {
    locations: 1,
    professionals: 1,
    interval: 'month',
    extras: [
      { componentId: 'a', quantity: 1 },
      { componentId: 'b', quantity: 1 },
      { componentId: 'c', quantity: 1 },
    ],
    discountCodes: ['TINY2'],
  },
});
assert.equal(tiny.subtotalCents, 3);
assert.equal(tiny.discountCents, 2);
assert.equal(
  tiny.lines.reduce((sum, line) => sum + line.discountCents, 0),
  2,
);
assert.ok(tiny.lines.every((line) => line.discountCents <= line.subtotalCents));
assert.equal(tiny.totalCents, 1);
console.log('Enterprise pricing engine: all financial assertions passed.');
