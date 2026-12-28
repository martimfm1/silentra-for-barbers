import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  consoleSource,
  pageSource,
  commandCenterSource,
  legacyPageSource,
  highRiskPageSource,
  highRiskConsoleSource,
] = await Promise.all([
  readFile('app/_silentra-admin/platform-admin-console.tsx', 'utf8'),
  readFile('app/silentra-admin/page.tsx', 'utf8'),
  readFile('app/_silentra-admin/command-center.tsx', 'utf8'),
  readFile('app/silentra-admin/console/page.tsx', 'utf8'),
  readFile('app/silentra-admin/high-risk/page.tsx', 'utf8'),
  readFile('app/_silentra-admin/high-risk-console.tsx', 'utf8'),
]);

// The internal console must be organized by meaningful SaaS operating areas.
for (const category of [
  "label: 'Visão geral'",
  "label: 'Negócio'",
  "label: 'Financeiro'",
  "label: 'Acompanhamento'",
  "label: 'Sistema'",
]) {
  assert.ok(
    consoleSource.includes(category),
    `Missing navigation category: ${category}`,
  );
}

for (const route of [
  "'overview'",
  "'shops'",
  "'plans'",
  "'subscriptions'",
  "'renewals'",
  "'payments'",
  "'payment_requests'",
  "'support'",
  "'api_health'",
  "'diagnostics'",
]) {
  assert.ok(consoleSource.includes(route), `Missing admin section: ${route}`);
}

assert.match(commandCenterSource, /id: 'finance'/);
assert.match(commandCenterSource, /label: 'Financeiro'/);
assert.match(commandCenterSource, /PlatformAdminConsole initialTab="payments"/);
assert.match(commandCenterSource, /label: 'Finanças'/);
assert.match(commandCenterSource, /id: 'high_risk'/);
assert.match(commandCenterSource, /navGroups\.map\(\(group\)/);
assert.match(commandCenterSource, /label: 'Operação'/);
assert.match(commandCenterSource, /label: 'Comercial'/);
assert.match(commandCenterSource, /label: 'Plataforma'/);
assert.doesNotMatch(commandCenterSource, /\/silentra-admin\/growth|Growth Intelligence|GrowthConsole/);
assert.match(commandCenterSource, /Organizações recentes/);
assert.match(commandCenterSource, /onClick=\{\(\) => setSection\(item\.target\)\}/);
assert.doesNotMatch(commandCenterSource, /const legacy =/);
assert.match(commandCenterSource, /Abrir zona de alto risco/);

for (const destination of [
  '/silentra-admin/reports',
  '/silentra-admin/websites',
  '/silentra-admin/loyalty',
]) {
  assert.ok(
    consoleSource.includes(destination),
    `Missing admin tool: ${destination}`,
  );
}

assert.doesNotMatch(consoleSource, /\/silentra-admin\/growth|Growth Intelligence/);

// Responsive navigation, clear active state and section-specific guidance.
assert.match(consoleSource, /lg:grid-cols-\[248px_minmax\(0,1fr\)\]/);
assert.match(consoleSource, /aria-label="Navegação de administração"/);
assert.match(consoleSource, /aria-current=\{selected \? 'page' : undefined\}/);
assert.match(consoleSource, /tabDescriptions\[tab\]/);
assert.match(consoleSource, /Atualizar dados/);

// The overview must group its metrics so the mobile layout is easy to scan.
for (const heading of [
  'Resumo executivo',
  'Utilização da plataforma',
  'Distribuição de planos',
  'Desempenho financeiro',
]) {
  assert.ok(
    consoleSource.includes(heading),
    `Missing overview group: ${heading}`,
  );
}

// Core business and system signals remain visible in the overview.
for (const metric of [
  'manualRevenue30d',
  'manualConversion30d',
  'openPaymentRequests',
  'activePaidSubscriptions',
  'newShops7d',
  'newUsers7d',
  'appointmentsNext7d',
  'canceledSubscriptions30d',
  'emailFailures',
  'adminIdentityConfigured',
  'stripeConfigured',
]) {
  assert.ok(
    consoleSource.includes(metric),
    `Missing SaaS overview signal: ${metric}`,
  );
}

// The new control plane and every legacy/destructive route must keep the
// platform-admin allowlist check on the server.
assert.match(pageSource, /getPlatformAdminContext/);
assert.match(pageSource, /if \(!context\)/);
assert.match(pageSource, /redirect\('\/login\?redirect=%2Fsilentra-admin'\)/);
assert.match(pageSource, /notFound\(\)/);
assert.match(pageSource, /<SilentraAdminCommandCenter adminEmail=/);
assert.match(legacyPageSource, /redirect\('\/silentra-admin'\)/);
assert.match(highRiskPageSource, /redirect\('\/silentra-admin'\)/);
assert.doesNotMatch(pageSource, /className="fixed bottom-/);

// New command-centre areas must remain discoverable while the previous SaaS
// management tools stay linked from the redesigned navigation.
for (const label of [
  'Visão geral',
  'Organizações',
  'Moderação',
  'Incidentes',
]) {
  assert.ok(
    commandCenterSource.includes(label),
    `Missing command-centre area: ${label}`,
  );
}
for (const destination of [
  '/silentra-admin/reports',
  '/silentra-admin/websites',
  '/silentra-admin/loyalty',
]) {
  assert.ok(
    commandCenterSource.includes(destination),
    `Missing command-centre destination: ${destination}`,
  );
}

// High-risk actions must require explicit, written confirmation and a reason.
assert.match(highRiskConsoleSource, /APAGAR PERMANENTEMENTE/);
assert.match(highRiskConsoleSource, /Motivo obrigatório/);
assert.match(highRiskConsoleSource, /disabled=\{!canDelete\}/);
assert.match(highRiskConsoleSource, /\/api\/silentra-admin\/high-risk/);

console.log('Silentra admin navigation and overview contract passed.');
