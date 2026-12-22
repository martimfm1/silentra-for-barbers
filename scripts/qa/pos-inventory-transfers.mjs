import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261208230000_inventory_stock_transfers.sql',
  'utf8',
);
const route = readFileSync(
  'app/api/enterprise/inventory/transfers/route.ts',
  'utf8',
);
const page = readFileSync('app/dashboard/pos/transfers/page.tsx', 'utf8');
const layout = readFileSync('app/dashboard/pos/layout.tsx', 'utf8');
const locationAuth = readFileSync(
  'services/modules/location-authorization.ts',
  'utf8',
);

assert.match(
  migration,
  /create table if not exists public\.inventory_stock_transfers/i,
);
assert.match(
  migration,
  /inventory_stock_transfers_source_location_fkey[\s\S]*?references public\.locations\(parent_barbershop_id, id\)/i,
);
assert.match(
  migration,
  /inventory_stock_transfers_destination_location_fkey[\s\S]*?references public\.locations\(parent_barbershop_id, id\)/i,
);
assert.match(
  migration,
  /inventory_stock_transfers_source_product_fkey[\s\S]*?references public\.inventory_products\(barbershop_id, id, location_id\)/i,
);
assert.match(
  migration,
  /inventory_stock_transfers_destination_product_fkey[\s\S]*?references public\.inventory_products\(barbershop_id, id, location_id\)/i,
);
assert.match(migration, /unique \(barbershop_id, idempotency_key\)/i);
assert.match(migration, /request_fingerprint text/i);
assert.match(
  migration,
  /alter table public\.inventory_movements[\s\S]*?'transfer'/i,
);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /revoke all on table public\.inventory_stock_transfers from public, anon, authenticated, service_role/i,
);
assert.match(
  migration,
  /grant select on table public\.inventory_stock_transfers to service_role/i,
);
assert.match(
  migration,
  /inventory_stock_transfers_append_only[\s\S]*?before update or delete/i,
);
assert.match(migration, /Inventory stock transfer records are immutable/i);
assert.match(
  migration,
  /create or replace function public\.transfer_inventory_stock_atomic/i,
);
assert.match(migration, /pg_advisory_xact_lock[\s\S]*?:inventory-transfer:/i);
assert.match(migration, /order by product\.id[\s\S]*?for update/i);
assert.match(
  migration,
  /parent_barbershop_id = p_barbershop_id[\s\S]*?active/i,
);
assert.match(migration, /location_id is distinct from p_source_location_id/i);
assert.match(
  migration,
  /location_id is distinct from p_destination_location_id/i,
);
assert.match(
  migration,
  /lower\(btrim\(v_source_product\.sku\)\) <> lower\(btrim\(v_destination_product\.sku\)\)/i,
);
assert.match(migration, /Insufficient source stock for this transfer/i);
assert.match(migration, /stock_quantity = stock_quantity - p_quantity/i);
assert.match(migration, /stock_quantity = stock_quantity \+ p_quantity/i);
assert.match(migration, /-p_quantity, 'transfer'/i);
assert.match(migration, /p_quantity, 'transfer'/i);
assert.match(migration, /p_quantity <> round\(p_quantity, 3\)/i);
assert.match(
  migration,
  /revoke all on function public\.transfer_inventory_stock_atomic\(uuid, uuid, uuid, uuid, uuid, uuid, numeric, uuid, text\)[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant execute on function public\.transfer_inventory_stock_atomic\(uuid, uuid, uuid, uuid, uuid, uuid, numeric, uuid, text\)[\s\S]*?to service_role/i,
);

assert.match(
  route,
  /requireModuleContext\([\s\S]*?'inventory'[\s\S]*?'inventory'[\s\S]*?request/i,
);
assert.match(route, /resolveLocationAccessScope/);
assert.match(route, /canAccessLocation\(scope, sourceLocationId\)/);
assert.match(route, /canAccessLocation\(scope, destinationLocationId\)/);
assert.match(
  route,
  /allowedKeys:[\s\S]*?'sourceLocationId'[\s\S]*?'destinationLocationId'[\s\S]*?'sourceProductId'[\s\S]*?'destinationProductId'[\s\S]*?'quantity'[\s\S]*?'reason'[\s\S]*?'idempotencyKey'/,
);
assert.match(route, /transfer_inventory_stock_atomic/);
assert.match(route, /private, no-store/);
assert.match(route, /INSUFFICIENT_SOURCE_STOCK/);
assert.match(route, /sourceProducts/);
assert.match(route, /destinationProducts/);
assert.match(route, /inventory_stock_transfers_source_location_fkey/);
assert.match(route, /inventory_stock_transfers_destination_location_fkey/);

assert.match(page, /\/api\/enterprise\/inventory\/transfers/);
assert.match(page, /matchedSourceProducts/);
assert.match(page, /destinationSkus/);
assert.match(page, /crypto\.randomUUID\(\)/);
assert.match(page, /selectedSourceProduct\.stock_quantity/);
assert.match(page, /Math\.round\(parsedQuantity \* 1000\)/);
assert.match(page, /Transfer history|Histórico de transferências/);
assert.match(page, /Motivo da transferência|Transfer reason/);
assert.match(page, /O stock fica reservado|Stock remains reserved/i);
assert.match(page, /Confirmar receção|Confirm receipt/);
assert.match(page, /sourceLocationId/);
assert.match(page, /destinationLocationId/);
assert.match(layout, /\/dashboard\/pos\/transfers/);
assert.match(locationAuth, /export function canAccessLocation/);
assert.match(locationAuth, /scope\.locationIds\.includes\(locationId\)/);

console.log(
  'Inventory transfer contracts passed: tenant/location FKs, SKU pairing, atomic stock movement, idempotency, append-only audit and operator location scope.',
);
