import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(path, 'utf8');
const metrics = read('app/api/silentra-admin/growth/metrics/route.ts');
const webhook = read('app/api/stripe/webhook/route.ts');
const consolePage = read('app/silentra-admin/growth/growth-console.tsx');
const foundation = read(
  'supabase/migrations/20261203100000_growth_intelligence_foundation.sql',
);

assert.ok(
  metrics.includes('requirePlatformAdmin'),
  'Growth metrics must be platform-admin only.',
);
assert.ok(
  metrics.includes("from('growth_events')"),
  'Metrics must use persisted commercial events.',
);
assert.ok(
  metrics.includes("from('growth_attributions')"),
  'Metrics must join acquisition attribution.',
);
assert.ok(
  metrics.includes("from('growth_marketing_costs')"),
  'Metrics must include the marketing cost ledger.',
);
assert.ok(
  metrics.includes('Number.isSafeInteger(amountMinor)'),
  'Revenue must reject malformed minor-unit values.',
);
assert.ok(
  metrics.includes('currencyRevenue.get(currency)'),
  'ROI must only compare revenue and spend in the same currency.',
);
assert.ok(
  metrics.includes('dailySeries') && metrics.includes('payingShops'),
  'Metrics must expose a real daily time series.',
);
assert.ok(
  metrics.includes('dayCount > 366') &&
    metrics.includes('fromDate.toISOString().slice(0, 10) !== from'),
  'Date filters must reject invalid calendar dates and excessive ranges.',
);
assert.ok(
  metrics.includes("event.event_type === 'trial_started'") &&
    metrics.includes("event.event_type === 'subscription_started'"),
  'Funnel must distinguish Stripe-confirmed trials and paid subscriptions.',
);
assert.ok(
  metrics.includes('crmPipeline') &&
    metrics.includes('crmConvertedWithPaidSubscription'),
  'Funnel must separate CRM stages from verified paid subscriptions.',
);
assert.ok(
  metrics.includes('interpretation:'),
  'Funnel response must document the meaning of its metrics.',
);
assert.ok(
  metrics.includes('cacMinor'),
  'CAC must be calculated from channel spend and attributed paying customers.',
);
assert.ok(
  metrics.includes('campaignMetrics') && metrics.includes('campaignKey'),
  'Metrics must calculate campaign-level acquisition and revenue.',
);
assert.ok(
  metrics.includes("roiBasis: 'gross_revenue_minus_marketing_spend'"),
  'ROI basis must be explicit and gross-revenue based.',
);
assert.ok(
  metrics.includes('ltv:') &&
    metrics.includes('unavailable_without_complete_customer_cohorts'),
  'LTV must not be fabricated without complete cohorts.',
);
assert.ok(
  metrics.includes("Cache-Control': 'no-store'"),
  'Metrics must not be cached.',
);
assert.ok(
  webhook.includes("onConflict: 'event_key', ignoreDuplicates: true"),
  'Stripe growth events must be idempotent.',
);
assert.ok(
  webhook.includes("eventType: 'payment_succeeded'"),
  'Paid invoices must feed growth revenue.',
);
assert.ok(
  webhook.includes("eventType: 'payment_failed'"),
  'Failed invoices must feed growth events.',
);
assert.ok(
  webhook.includes("subscription.status === 'active'"),
  'Only active subscriptions may count as new paying customers.',
);
assert.ok(
  consolePage.includes('Resultados atribuídos'),
  'Growth console must display attributed results.',
);
assert.ok(
  consolePage.includes('Funil comercial') &&
    consolePage.includes('Trials iniciados · Stripe') &&
    consolePage.includes('Convertidos no CRM ligados a subscrição paga'),
  'Growth console must distinguish CRM stages from Stripe-confirmed funnel events.',
);
assert.ok(
  consolePage.includes('Evolução diária') &&
    consolePage.includes('metrics.dailySeries'),
  'Growth console must display daily trends.',
);
assert.ok(
  consolePage.includes(
    'day.payments.map(item => money(item.amountMinor, item.currency))',
  ),
  'Daily trend must show revenue by currency, not just payment count.',
);
assert.ok(
  consolePage.includes('Desempenho por campanha'),
  'Growth console must display campaign-level performance.',
);
assert.ok(
  consolePage.includes('metricsFrom') && consolePage.includes('metricsTo'),
  'Growth console must support date range filters.',
);
assert.ok(
  consolePage.includes('Aplicar período'),
  'Date range filters must be explicitly applied.',
);
assert.ok(
  consolePage.includes('URLSearchParams({ from: metricsFrom, to: metricsTo })'),
  'Selected date range must be sent to metrics API.',
);
assert.ok(
  consolePage.includes('ROI'),
  'Growth console must expose channel ROI when comparable data exists.',
);
assert.ok(
  consolePage.includes('LTV ainda não disponível'),
  'Growth console must explain why LTV is not reported.',
);
assert.ok(
  foundation.includes(
    'alter table public.growth_events enable row level security;',
  ),
  'Growth events must keep RLS enabled.',
);
assert.ok(
  foundation.includes(
    'grant select, insert on public.growth_events to service_role;',
  ),
  'Growth events must remain service-role only.',
);

console.log(
  '[GROWTH_INTELLIGENCE_QA] Attribution, currency-safe CAC/ROI, Stripe revenue and LTV data-quality guards are present.',
);
