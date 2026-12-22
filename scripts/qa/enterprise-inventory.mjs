import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(p, 'utf8');
const migration = read(
  'supabase/migrations/20261212210000_enterprise_multi_location_inventory.sql',
);
const rollback = read(
  'supabase/rollback/20261212210000_enterprise_multi_location_inventory.down.sql',
);
const routes = [
  'app/api/enterprise/inventory/route.ts',
  'app/api/enterprise/inventory/transfers/route.ts',
  'app/api/enterprise/inventory/movements/route.ts',
  'app/api/enterprise/inventory/purchases/route.ts',
  'app/api/enterprise/inventory/suppliers/route.ts',
  'app/api/enterprise/inventory/reservations/route.ts',
  'app/api/enterprise/inventory/variants/route.ts',
  'app/api/enterprise/inventory/reports/route.ts',
].map((p) => [p, read(p)]);
const inventoryPage = read('app/dashboard/pos/inventario/page.tsx');
const posPage = read('app/dashboard/pos/page.tsx');
const posCatalog = read('app/api/enterprise/pos/catalog/route.ts');
const scanner = read('lib/pos/catalog.ts');
const transferPage = read('app/dashboard/pos/transfers/page.tsx');
const posLayout = read('app/dashboard/pos/layout.tsx');
const locationAuth = read('services/modules/location-authorization.ts');

assert.match(
  migration,
  /add column if not exists track_stock boolean not null default true/i,
);
assert.match(
  migration,
  /reserved_stock_quantity numeric\(12,3\) not null default 0/i,
);
assert.match(migration, /cost_price numeric\(12,2\)/i);
assert.match(migration, /barcode text/i);
assert.match(migration, /parent_product_id uuid/i);
for (const table of [
  'inventory_suppliers',
  'inventory_purchases',
  'inventory_purchase_items',
  'inventory_stock_reservations',
]) {
  assert.ok(
    migration.includes('create table if not exists public.' + table),
    table + ' table is present in the migration',
  );
}
assert.match(
  migration,
  /inventory_movements_append_only[\s\S]*?before update or delete/i,
);
assert.match(migration, /private\.has_location_permission\(location_id/i);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /create or replace function public\.create_inventory_stock_transfer_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.update_inventory_stock_transfer_atomic/i,
);
assert.match(
  migration,
  /status in \('completed','pending','shipped','received','cancelled'\)/i,
);
assert.match(migration, /pg_advisory_xact_lock[\s\S]*?:inventory-transfer:/i);
assert.match(migration, /order by product\.id[\s\S]*?for update/i);
assert.match(
  migration,
  /create or replace function public\.reserve_inventory_stock_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.record_inventory_stock_movement_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.receive_inventory_purchase_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.create_inventory_product_variant_atomic/i,
);
assert.match(
  migration,
  /v_available := v_product\.stock_quantity-v_product\.reserved_stock_quantity/i,
);
assert.match(
  migration,
  /create or replace function public\.create_pos_transaction_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.create_marketplace_order_atomic/i,
);
assert.match(
  migration,
  /not track_stock or stock_quantity - reserved_stock_quantity >= v_quantity/i,
);
assert.match(
  migration,
  /create or replace function public\.refund_pos_transaction_items_atomic/i,
);

for (const [path, source] of routes) {
  assert.match(source, /requireModuleContext/, path + ' authentication');
  assert.match(source, /resolveLocationAccessScope/, path + ' location scope');
  assert.match(source, /withApiObservability/, path + ' observability');
  assert.match(source, /private, no-store/, path + ' private caching');
}
assert.match(
  read(routes[1][0]),
  /canAccessLocation\(scope, sourceLocationId\)/,
);
assert.match(
  read(routes[1][0]),
  /canAccessLocation\(scope, destinationLocationId\)/,
);
assert.match(read(routes[0][0]), /track_stock: trackStock/);
assert.match(read(routes[3][0]), /receive_inventory_purchase_atomic/);
assert.match(read(routes[2][0]), /record_inventory_stock_movement_atomic/);
assert.match(posCatalog, /available_stock/);
assert.match(posPage, /available_stock/);
assert.match(posPage, /Stock not tracked|Sem controlo de stock/);
assert.match(scanner, /barcode/);
assert.match(
  inventoryPage,
  /Track stock for this product|Controlar stock deste produto/,
);
assert.match(inventoryPage, /Supplier|Fornecedor/);
assert.match(inventoryPage, /Purchase history|Histórico de compras/);
assert.match(read(routes[7][0]), /bestSellers/);
assert.match(read(routes[7][0]), /lowStockProducts/);
assert.match(transferPage, /updateTransfer\(transfer, 'ship'\)/);
assert.match(transferPage, /updateTransfer\(transfer, 'receive'\)/);
assert.match(transferPage, /updateTransfer\(transfer, 'cancel'\)/);
assert.match(posLayout, /\/dashboard\/pos\/inventario/);
assert.match(locationAuth, /export function canAccessLocation/);
assert.match(rollback, /Rollback blocked/i);
console.log('Enterprise inventory contracts passed.');
