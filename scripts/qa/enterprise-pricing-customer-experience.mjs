import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [
  publicPage,
  landing,
  priceApi,
  leadApi,
  quotePage,
  quoteUi,
  quoteApi,
  portalPage,
  portalUi,
  portalApi,
  sidebar,
  plans,
] = await Promise.all([
  read('app/enterprise/page.tsx'),
  read('app/enterprise/enterprise-landing.tsx'),
  read('app/api/public/enterprise-pricing/route.ts'),
  read('app/api/public/enterprise-quote-requests/route.ts'),
  read('app/enterprise/quote/[token]/page.tsx'),
  read('app/enterprise/quote/[token]/quote-experience.tsx'),
  read('app/api/public/enterprise-quotes/[token]/route.ts'),
  read('app/dashboard/enterprise/commercial/page.tsx'),
  read('app/dashboard/enterprise/commercial/enterprise-commercial-portal.tsx'),
  read('app/api/enterprise/commercial-portal/route.ts'),
  Promise.all([
    read('app/dashboard/_components/DashboardSidebar.tsx'),
    read('app/dashboard/_components/dashboard-plan-navigation.ts'),
  ]).then((files) => files.join('\n')),
  read('app/plans/page.tsx'),
]);

// Public pricing stays quote-only: no catalogue values or amounts are
// exposed until an explicitly approved public-pricing release.
assert.match(priceApi, /available: false, mode: 'quote_only'/);
assert.match(priceApi, /Cache-Control/);
assert.doesNotMatch(
  priceApi,
  /enterprise_pricing_catalogs|calculateEnterprisePrice|fromMonthlyCents/,
);
assert.doesNotMatch(landing, /api\/public\/enterprise-pricing/);
assert.doesNotMatch(landing, /fromMonthlyCents\s*[:=]\s*\d+/);
assert.match(publicPage, /EnterpriseLanding/);
assert.match(landing, /custom|personalizado/i);
assert.match(landing, /multi_location/);

// Lead intake validates all commercial fields, uses the existing CRM lead table,
// rate limits by email and IP, and never creates organizations/contracts.
assert.match(leadApi, /readJsonObject/);
assert.match(leadApi, /organizationName/);
assert.match(leadApi, /contactName/);
assert.match(leadApi, /EMAIL/);
assert.match(leadApi, /locations < 1/);
assert.match(leadApi, /professionals < 1/);
assert.match(leadApi, /needs.length < 10/);
assert.match(leadApi, /enterprise_quote_request_email/);
assert.match(leadApi, /enterprise_quote_request_ip/);
assert.match(leadApi, /website/);
assert.match(leadApi, /from\('growth_leads'\)/);
assert.doesNotMatch(
  leadApi,
  /from\('enterprise_contracts'\)|from\('barbershops'\)/,
);

// Public proposal links are hashed, expire, are revoked, and are rate limited.
// Responses must be bound to the exact version the customer reviewed.
assert.match(quoteApi, /createHash\('sha256'\)/);
assert.match(quoteApi, /public_token_expires_at/);
assert.match(quoteApi, /public_token_revoked_at/);
assert.match(quoteApi, /enterprise_quote_view/);
assert.match(quoteApi, /enterprise_quote_action/);
assert.match(quoteApi, /publicPricing/);
assert.match(quoteApi, /Desconto comercial/);
assert.doesNotMatch(quoteApi, /internal_notes/);
assert.doesNotMatch(quoteApi, /discount\.code/);
assert.match(quoteApi, /submittedVersionId/);
assert.match(quoteApi, /current_version_id !== submittedVersionId/);
assert.match(quoteApi, /accept_enterprise_quote_atomic/);
assert.match(quoteApi, /public_token_hash: null/);
assert.match(quoteApi, /event_type: 'counterproposal_requested'/);
assert.match(quoteUi, /versionId: quote.version.id/);
assert.match(quoteUi, /request_changes/);
assert.match(quoteUi, /accept/);
assert.match(quoteUi, /reject/);
assert.match(quoteUi, /Component comparison|Comparação de componentes/);
assert.match(quoteUi, /Applied discounts|Descontos aplicados/);
assert.match(quoteUi, /Commercial terms|Condições comerciais/);
assert.match(quotePage, /robots: \{ index: false, follow: false \}/);

// Organization portal must authorize owner/global admin and scope every
// commercial query to the authenticated tenant; confidential discounts/notes
// are intentionally omitted from the customer response.
assert.match(
  portalApi,
  /requireTenantAuthorization\(request, \['owner', 'admin'\]\)/,
);
assert.match(portalApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(portalApi, /enterprise_contract_resources/);
assert.match(portalApi, /enterprise_contract_invoices/);
assert.match(portalApi, /enterprise_contract_payments/);
assert.match(portalApi, /enterprise_contract_events/);
assert.match(portalApi, /professionalsContracted/);
assert.match(portalApi, /monthlyEquivalentCents/);
assert.match(portalApi, /renewsAt/);
assert.match(portalApi, /extras/);
assert.doesNotMatch(
  portalApi,
  /internal_notes|discounts_snapshot|discount_amount_cents/,
);
assert.match(portalApi, /private, no-store/);
assert.match(portalUi, /Commercial overview|Área comercial/);
assert.match(portalUi, /Faturação|Invoices/);
assert.match(portalUi, /Pagamentos|Payments/);
assert.match(portalUi, /Profissionais faturáveis|Billable professionals/);
assert.match(portalUi, /Extras contratados|Contracted extras/);
assert.match(portalPage, /EnterpriseCommercialPortal/);
assert.match(sidebar, /dashboard\/enterprise\/commercial/);
assert.match(plans, /\/enterprise/);

// Explicit regression markers for the requested abuse and race scenarios.
assert.match(quoteApi, /const TOKEN = \/\^\[A-Za-z0-9_\-\]\{40,64\}\$\//);
assert.match(quoteApi, /Date\.parse\(quote\.valid_until\) <= now\.getTime\(\)/);
assert.match(quoteApi, /quote\.public_token_revoked_at/);
assert.match(quoteApi, /email !== quote\.recipient_email\.toLowerCase\(\)/);
assert.match(quoteApi, /Proposal has already changed/);
assert.match(quoteApi, /status: 'rejected', public_token_hash: null/);
assert.match(quoteApi, /status: 'negotiating'/);
assert.match(leadApi, /Number\.isSafeInteger\(locations\)/);
assert.match(leadApi, /Number\.isSafeInteger\(professionals\)/);
assert.match(leadApi, /needs\.length > 1500/);
assert.match(leadApi, /status: 429/);
assert.match(portalApi, /tenant\.barbershopId/);
assert.ok(
  (portalApi.match(/\.eq\('barbershop_id', tenant\.barbershopId\)/g) ?? [])
    .length >= 6,
  'every financial/contract query must remain tenant-scoped',
);
assert.match(portalApi, /summarizeBillable/);
assert.match(portalApi, /billableProfessionals/);
assert.match(portalApi, /billableLocations/);
assert.match(quoteApi, /Date\.parse\(quote\.valid_until\)/);
assert.match(quoteApi, /Date\.parse\(quote\.public_token_expires_at\)/);
assert.match(quoteApi, /locale === 'en'/);
assert.match(quoteUi, /line\.interval === 'one_time'/);
assert.match(portalApi, /Cache-Control/);
console.log(
  'Enterprise public pricing, lead intake, proposal security and organization portal contracts passed.',
);
