import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

if (process.env.INVENTORY_CONCURRENCY_TEST_ISOLATED !== 'true') {
  console.log(
    'Inventory concurrency test skipped; dedicated isolated tenant not enabled.',
  );
  process.exit(0);
}
const required = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'INVENTORY_CONCURRENCY_TEST_BARBERSHOP_ID',
  'INVENTORY_CONCURRENCY_TEST_USER_ID',
  'INVENTORY_CONCURRENCY_TEST_SOURCE_LOCATION_ID',
  'INVENTORY_CONCURRENCY_TEST_DESTINATION_LOCATION_ID',
  'INVENTORY_CONCURRENCY_TEST_SOURCE_PRODUCT_ID',
  'INVENTORY_CONCURRENCY_TEST_DESTINATION_PRODUCT_ID',
];
const missing = required.filter((key) => !process.env[key]);
assert.deepEqual(
  missing,
  [],
  'Missing isolated test configuration: ' + missing.join(', '),
);
const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const tenant = process.env.INVENTORY_CONCURRENCY_TEST_BARBERSHOP_ID;
const user = process.env.INVENTORY_CONCURRENCY_TEST_USER_ID;
const sourceLocation =
  process.env.INVENTORY_CONCURRENCY_TEST_SOURCE_LOCATION_ID;
const destinationLocation =
  process.env.INVENTORY_CONCURRENCY_TEST_DESTINATION_LOCATION_ID;
const sourceProduct = process.env.INVENTORY_CONCURRENCY_TEST_SOURCE_PRODUCT_ID;
const destinationProduct =
  process.env.INVENTORY_CONCURRENCY_TEST_DESTINATION_PRODUCT_ID;
const { data: source, error: sourceError } = await db
  .from('inventory_products')
  .select('location_id,sku,stock_quantity,reserved_stock_quantity,track_stock')
  .eq('id', sourceProduct)
  .eq('barbershop_id', tenant)
  .single();
if (sourceError) throw sourceError;
const { data: destination, error: destinationError } = await db
  .from('inventory_products')
  .select('location_id,sku,track_stock')
  .eq('id', destinationProduct)
  .eq('barbershop_id', tenant)
  .single();
if (destinationError) throw destinationError;
assert.equal(source.location_id, sourceLocation);
assert.equal(destination.location_id, destinationLocation);
assert.equal(source.track_stock, true);
assert.equal(destination.track_stock, true);
assert.ok(
  source.sku &&
    destination.sku &&
    source.sku.trim().toLowerCase() === destination.sku.trim().toLowerCase(),
);

const onHand = Number(source.stock_quantity);
const reserved = Number(source.reserved_stock_quantity);
const available = onHand - reserved;
assert.ok(available > 0);
const quantity = process.env.INVENTORY_CONCURRENCY_TEST_QUANTITY
  ? Number(process.env.INVENTORY_CONCURRENCY_TEST_QUANTITY)
  : available;
assert.ok(Number.isFinite(quantity) && quantity > 0 && quantity <= available);
const args = () => ({
  p_barbershop_id: tenant,
  p_user_id: user,
  p_source_location_id: sourceLocation,
  p_destination_location_id: destinationLocation,
  p_source_product_id: sourceProduct,
  p_destination_product_id: destinationProduct,
  p_quantity: quantity,
  p_idempotency_key: randomUUID(),
  p_reason: 'Automated concurrent transfer regression test',
});
const attempts = await Promise.all([
  db.rpc('create_inventory_stock_transfer_atomic', args()),
  db.rpc('create_inventory_stock_transfer_atomic', args()),
]);
const passed = attempts.filter((r) => !r.error);
const rejected = attempts.filter((r) => r.error);
assert.equal(
  passed.length,
  1,
  'Only one concurrent transfer should reserve stock',
);
assert.equal(rejected.length, 1, 'Second transfer must not oversell');
assert.match(rejected[0].error.message, /insufficient available source stock/i);
const transferId = passed[0].data?.transferId;
assert.ok(transferId);
const { data: interim, error: interimError } = await db
  .from('inventory_products')
  .select('stock_quantity,reserved_stock_quantity')
  .eq('id', sourceProduct)
  .eq('barbershop_id', tenant)
  .single();
if (interimError) throw interimError;
assert.equal(Number(interim.stock_quantity), onHand);
assert.equal(Number(interim.reserved_stock_quantity), reserved + quantity);
const { data: cancel, error: cancelError } = await db.rpc(
  'update_inventory_stock_transfer_atomic',
  {
    p_barbershop_id: tenant,
    p_user_id: user,
    p_transfer_id: transferId,
    p_action: 'cancel',
  },
);
if (cancelError) throw cancelError;
assert.equal(cancel.status, 'cancelled');
const { data: final, error: finalError } = await db
  .from('inventory_products')
  .select('stock_quantity,reserved_stock_quantity')
  .eq('id', sourceProduct)
  .eq('barbershop_id', tenant)
  .single();
if (finalError) throw finalError;
assert.equal(Number(final.stock_quantity), onHand);
assert.equal(Number(final.reserved_stock_quantity), reserved);
console.log(
  'Inventory concurrency regression passed: one reserve won, oversell attempt rejected, cancelled transfer released its reserve.',
);
