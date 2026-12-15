import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [page, consoleSource, api, navigation] = await Promise.all([
  read('app/silentra-admin/enterprise-pricing/page.tsx'),
  read('app/silentra-admin/enterprise-pricing/console.tsx'),
  read('app/api/silentra-admin/enterprise-pricing/overview/route.ts'),
  read('app/_silentra-admin/command-center.tsx'),
]);

assert.match(page, /getPlatformAdminContext/);
assert.match(api, /requirePlatformAdmin\(\)/);
assert.match(api, /Cache-Control.*private, no-store/);
assert.match(api, /enterprise_contract_payments/);
assert.match(api, /enterprise_contract_invoices/);
assert.match(api, /enterprise_quote_events/);
assert.match(api, /receivedCents/);
assert.match(api, /invoicedCents/);
assert.match(api, /mrrCents/);
assert.match(api, /arrCents/);
assert.match(consoleSource, /Receita faturada/);
assert.match(consoleSource, /Receita recebida/);
assert.match(consoleSource, /Sem dados demonstrativos/);
assert.match(consoleSource, /aria-label="Gestão comercial Enterprise"/);
assert.match(navigation, /Enterprise Pricing/);
console.log('Silentra Admin Enterprise Pricing access, financial separation and navigation contracts passed.');
