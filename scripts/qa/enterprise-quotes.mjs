import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const migration = await readFile(
  'supabase/migrations/20261220125853_enterprise_quotes.sql',
  'utf8',
);
const pricingSimulation = await readFile(
  'app/api/enterprise/pricing/simulate/route.ts',
  'utf8',
);
const api = await readFile('app/api/enterprise/quotes/route.ts', 'utf8');
const revise = await readFile(
  'app/api/enterprise/quotes/[quoteId]/versions/route.ts',
  'utf8',
);
const send = await readFile(
  'app/api/enterprise/quotes/[quoteId]/send/route.ts',
  'utf8',
);
const publicApi = await readFile(
  'app/api/public/enterprise-quotes/[token]/route.ts',
  'utf8',
);
const publicPage = await readFile(
  'app/enterprise/quote/[token]/page.tsx',
  'utf8',
);
const publicExperience = await readFile(
  'app/enterprise/quote/[token]/quote-experience.tsx',
  'utf8',
);
const builder = await readFile(
  'app/dashboard/enterprise/quotes/page.tsx',
  'utf8',
);
const conversion = await readFile(
  'app/api/enterprise/quotes/[quoteId]/conversion/route.ts',
  'utf8',
);
assert.match(
  migration,
  /create table if not exists public\.enterprise_quotes/i,
);
assert.match(
  migration,
  /create table if not exists public\.enterprise_quote_versions/i,
);
assert.match(migration, /before update on public\.enterprise_quote_versions/i);
assert.match(migration, /for update/i);
assert.match(migration, /accept_enterprise_quote_atomic/i);
assert.match(migration, /prepare_enterprise_quote_conversion/i);
assert.match(migration, /unique \(quote_id\)/i);
assert.match(migration, /QUOTE_CONVERSION_SNAPSHOT_IMMUTABLE/i);
assert.match(
  migration,
  /revoke all on function public\.accept_enterprise_quote_atomic[\s\S]*from public, anon, authenticated/i,
);
assert.match(
  migration,
  /alter table public\.enterprise_quotes enable row level security/i,
);
assert.match(api, /calculateEnterprisePrice/);
assert.match(
  pricingSimulation,
  /typeof locations !== 'number' \|\| !Number\.isSafeInteger\(locations\)/,
);
assert.match(
  pricingSimulation,
  /typeof professionals !== 'number' \|\| !Number\.isSafeInteger\(professionals\)/,
);
assert.match(api, /create_enterprise_quote_atomic/);
assert.match(api, /customPrices/);
assert.match(revise, /create_enterprise_quote_version_atomic/);
assert.match(send, /randomBytes\(32\)/);
assert.match(send, /createHash\('sha256'\)/);
assert.match(send, /public_token_expires_at/);
assert.match(send, /sendEmail\(/);
assert.match(send, /emailSent/);
assert.match(publicApi, /accept_enterprise_quote_atomic/);
assert.match(publicApi, /current_version_id/);
assert.match(publicApi, /request_changes/);
assert.match(publicApi, /ipHash/);
assert.match(publicExperience, /Aceitar proposta/);
assert.match(publicExperience, /Solicitar alterações/);
assert.match(publicExperience, /Rejeitar proposta/);
assert.match(
  publicPage,
  /EnterpriseQuoteExperience token=\{token\} locale=\{locale\}/,
);
assert.match(builder, /api\/enterprise\/pricing\/simulate/);
assert.match(builder, /approval thresholds|Regras de aprovação/i);
assert.match(conversion, /prepare_enterprise_quote_conversion/i);
assert.match(builder, /prepareConversion/i);
console.log('Enterprise quote security and workflow contracts passed.');
