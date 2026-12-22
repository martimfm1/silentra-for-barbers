import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const [migration, api, page] = await Promise.all([
  read('../../supabase/migrations/20261206201200_pos_checkout_idempotency.sql'),
  read('../../app/api/enterprise/pos/route.ts'),
  read('../../app/dashboard/pos/page.tsx'),
]);

assert.match(migration, /add column if not exists idempotency_key uuid/i);
assert.match(migration, /add column if not exists request_hash text/i);
assert.match(
  migration,
  /create unique index if not exists pos_transactions_tenant_idempotency_key_uidx[\s\S]*?\(barbershop_id, idempotency_key\)/i,
);
assert.match(migration, /pg_advisory_xact_lock/i);
assert.match(migration, /IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST/);
assert.match(migration, /'replayed', true/i);
assert.match(migration, /'replayed', false/i);
assert.match(
  migration,
  /to_jsonb\(v_transaction\) - 'idempotency_key' - 'request_hash'/i,
);
assert.match(
  migration,
  /revoke all on function public\.create_pos_transaction_idempotent_atomic[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant execute on function public\.create_pos_transaction_idempotent_atomic[\s\S]*?to service_role/i,
);
assert.match(
  migration,
  /p_items is null[\s\S]*?jsonb_typeof\(p_items\) is distinct from 'array'/i,
);
assert.match(migration, /for update/i);
assert.match(migration, /inventory_movements/i);

assert.match(api, /createHash\('sha256'\)/);
assert.match(api, /idempotency-key/i);
assert.match(api, /create_pos_transaction_idempotent_atomic/);
assert.match(api, /IDEMPOTENCY_KEY_CONFLICT/);
assert.match(api, /replayed \? 200 : 201/);
assert.match(api, /!UUID_PATTERN\.test\(item\.productId\)/);
assert.match(api, /!UUID_PATTERN\.test\(item\.serviceId\)/);

assert.match(page, /checkoutIntentRef/);
assert.match(page, /fingerprint: serializedPayload/);
assert.match(page, /key: crypto\.randomUUID\(\)/);
assert.match(page, /'Idempotency-Key': checkoutIntent\.key/);
assert.match(page, /checkoutIntentRef\.current = null/);

console.log(
  '[POS_IDEMPOTENCY_QA] SQL, API and checkout retry contracts passed.',
);
