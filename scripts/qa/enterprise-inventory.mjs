import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(path, 'utf8');
const migration = read('supabase/migrations/20261212210000_enterprise_multi_location_inventory.sql');
const rollback = read('supabase/rollback/20261212210000_enterprise_multi_location_inventory.down.sql');
const inventoryRoute = read('app/api/enterprise/inventory/route.ts');
const transferRoute = read('app/api/enterprise/inventory/transfers/route.ts');
const movementRoute = read('app/api/enterprise/inventory/movements/route.ts');
const purchaseRoute = read('app/api/enterprise/inventory/purchases/route.ts');
const supplierRoute = read('app/api/enterprise/inventory/suppliers/route.ts');
const reservationRoute = read('app/api/enterprise/inventory/reservations/route.ts');
const variantRoute = read('app/api/enterprise/inventory/variants/route.ts');
const reportsRoute = read('app/api/enterprise/inventory/reports/route.ts');
const inventoryPage = read('app/dashboard/pos/inventario/page.tsx');
const posPage = read('app/dashboard/pos/page.tsx');
const posCatalog = read('app/api/enterprise/pos/catalog/route.ts');
const scanCatalog = read('lib/pos/catalog.ts');
const transferPage = read('app/dashboard/pos/transfers/page.tsx');
const posLayout = read('app/dashboard/pos/layout.tsx');
const auth = read('services/modules/location-authorization.ts');

assert.match(migration, /add column if not exists track_stock boolean not null default true/i);
assert.match(migration, /reserved_stock_quantity numeric\(12,3\) not null default 0/i);
assert.match(migration, /cost_price numeric\(12,2\)/i);
assert.match(migration, /barcode text/i);
assert.match(migration, /parent_product_id uuid/i);
assert.match(migration, /create table if not exists public\.inventory_suppliers/i);
assert.match(migration, /create table if not exists public\.inventory_purchases/i);
assert.match(migration, /create table if not exists public\.inventory_purchase_items/i);
assert.match(migration, /create table if not exists public\.inventory_stock_reservations/i);
assert.match(migration, /add column if not exists location_id uuid/i);
assert.match(migration, /inventory_movements_append_only[\s\S]*?before update or delete/i);
assert.match(migration, /Inventory movement records are immutable/i);
assert.match(migration, /private\.has_location_permission\(location_id/i);
assert.match(migration, /enable row level security/i);

assert.match(migration, /create or replace function public\.create_inventory_stock_transfer_atomic/i);
assert.match(migration, /create or replace function public\.update_inventory_stock_transfer_atomic/i);
assert.match(migration, /status in \('completed','pending','shipped','received','cancelled'\)/i);
assert.match(migration, /reserved_stock_quantity = reserved_stock_quantity \+ p_quantity/i);
assert.match(migration, /stock_quantity = stock_quantity - v_transfer\.quantity/i);
assert.match(migration, /stock_quantity = stock_quantity \+ v_transfer\.quantity/i);
assert.match(migration, /order by product\.id[\s\S]*?for update/i);
assert.match(migration, /pg_advisory_xact_lock[\s\S]*?:inventory-transfer:/i);
assert.match(migration, /unique \(barbershop_id, idempotency_key\)/i);

assert.match(migration, /create or replace function public\.reserve_inventory_stock_atomic/i);
assert.match(migration, /create or replace function public\.update_inventory_stock_reservation_atomic/i);
assert.match(migration, /create or replace function public\.record_inventory_stock_movement_atomic/i);
assert.match(migration, /create or replace function public\.receive_inventory_purchase_atomic/i);
assert.match(migration, /create or replace function public\.create_inventory_product_variant_atomic/i);
assert.match(migration, /create or replace function public\.create_pos_transaction_atomic/i);
assert.match(migration, /v_available := v_product\.stock_quantity-v_product\.reserved_stock_quantity/i);
assert.match(migration, /if v_product\.track_stock then[\s\S]*?stock_quantity = stock_quantity-v_quantity/i);
assert.match(migration, /create or replace function public\.create_marketplace_order_atomic/i);
assert.match(migration, /not track_stock or stock_quantity - reserved_stock_quantity >= v_quantity/i);
assert.match(migration, /create or replace function public\.refund_pos_transaction_atomic/i);
assert.match(migration, /create or replace function public\.refund_pos_transaction_items_atomic/i);

for (const [label, source] of [
  ['inventory', inventoryRoute], ['transfers', transferRoute], ['movements', movementRoute],
  ['purchases', purchaseRoute], ['suppliers', supplierRoute], ['reservations', reservationRoute],
  ['variants', variantRoute], ['reports', reportsRoute],
]) {
  assert.match(source, /requireModuleContext/, label + ' auth/module entitlement');
  assert.match(source, /resolveLocationAccessScope/, label + ' location scope');
  assert.match(source, /withApiObservability/, label + ' API observability');
  assert.match(source, /private, no-store/, label + ' cache protection');
}
assert.match(transferRoute, /canAccessLocation\(scope, sourceLocationId\)/);
assert.match(transferRoute, /canAccessLocation\(scope, destinationLocationId\)/);
assert.match(transferRoute, /update_inventory_stock_transfer_atomic/);
assert.match(inventoryRoute, /track_stock: trackStock/);
assert.match(inventoryRoute, /cost_price: costPrice/);
assert.match(inventoryRoute, /barcode:/);
assert.match(reservationRoute, /reserve_inventory_stock_atomic/);
assert.match(purchaseRoute, /receive_inventory_purchase_atomic/);
assert.match(movementRoute, /record_inventory_stock_movement_atomic/);

assert.match(posCatalog, /reserved_stock_quantity/);
assert.match(posCatalog, /available_stock/);
assert.match(posCatalog, /track_stock/);
assert.match(posPage, /available_stock/);
assert.match(posPage, /Sem controlo de stock|Stock not tracked/);
assert.match(scanCatalog, /barcode/);
assert.match(inventoryPage, /Controlar stock deste produto|Track stock for this product/);
assert.match(inventoryPage, /Stock físico|On-hand stock/);
assert.match(inventoryPage, /Reservado|Reserved/);
assert.match(inventoryPage, /Disponível|Available/);
assert.match(inventoryPage, /Fornecedores|Suppliers/);
assert.match(inventoryPage, /Histórico de compras|Purchase history/);
assert.match(reportsRoute, /lowStockProducts/);
assert.match(reportsRoute, /bestSellers/);
assert.match(reportsRoute, /30 \* 24 \* 60 \* 60 \* 1000/);
assert.match(transferPage, /pending.*shipped.*received.*cancelled/s);
assert.match(transferPage, /updateTransfer\(transfer, 'ship'\)/);
assert.match(transferPage, /updateTransfer\(transfer, 'receive'\)/);
assert.match(transferPage, /updateTransfer\(transfer, 'cancel'\)/);
assert.match(posLayout, /\/dashboard\/pos\/inventario/);
assert.match(auth, /export function canAccessLocation/);
assert.match(rollback, /Rollback blocked/i);
console.log('Enterprise inventory contracts passed: stock availability, untracked POS, supplier receipts, reservations, location-scoped APIs, staged transfers, reports and rollback guards.');
