import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

if (process.env.INVENTORY_CONCURRENCY_TEST_ISOLATED !== 'true') {
  console.log('Enterprise inventory concurrency test skipped. Use a dedicated test tenant and explicitly set INVENTORY_CONCURRENCY_TEST_ISOLATED=true.');
  process.exit(0);
}

const required = [
  'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
  'INVENTORY_CONCURRENCY_TEST_BARBERSHOP_ID', 'INVENTORY_CONCURRENCY_TEST_USER_ID',
  'INVENTORY_CONCURRENCY_TEST_SOURCE_LOCATION_ID', 'INVENTORY_CONCURRENCY_TEST_DESTINATION_LOCATION_ID',
  'INVENTORY_CONCURRENCY_TEST_SOURCE_PRODUCT_ID', 'INVENTORY_CONCURRENCY_TEST_DESTINATION_PRODUCT_ID',
];
const missing = required.filter((key) => !process.env[key]);
assert.deepEqual(missing, [], 'Missing isolated test configuration: ' + missing.join(', '));

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const tenantId = process.env.INVENTORY_CONCURRENCY_TEST_BARBERSHOP_ID;
const userId = process.env.INVENTORY_CONCURRENCY_TEST_USER_ID;
const sourceLocationId = process.env.INVENTORY_CONCURRENCY_TEST_SOURCE_LOCATION_ID;
const destinationLocationId = process.env.INVENTORY_CONCURRENCY_TEST_DESTINATION_LOCATION_ID;
const sourceProductId = process.env.INVENTORY_CONCURRENCY_TEST_SOURCE_PRODUCT_ID;
const destinationProductId = process.env.INVENTORY_CONCURRENCY_TEST_DESTINATION_PRODUCT_ID;

const { data: source, error: sourceError } = await supabase.from('inventory_products')
  .select('id,location_id,sku,stock_quantity,reserved_stock_quantity,track_stock')
  .eq('id', sourceProductId).eq('barbershop_id', tenantId).single();
if (sourceError) throw sourceError;
const { data: destination, error: destinationError } = await supabase.from('inventory_products')
  .select('id,location_id,sku,track_stock')
  .eq('id', destinationProductId).eq('barbershop_id', tenantId).single();
if (destinationError) throw destinationError;

assert.equal(source.location_id, sourceLocationId);
assert.equal(destination.location_id, destinationLocationId);
assert.equal(source.track_stock, true);
assert.equal(destination.track_stock, true);
assert.ok(source.sku && destination.sku && source.sku.trim().toLowerCase() === destination.sku.trim().toLowerCase());

const onHandBefore = Number(source.stock_quantity);
const reservedBefore = Number(source.reserved_stock_quantity);
const availableBefore = onHandBefore - reservedBefore;
assert.ok(availableBefore > 0, 'The isolated source product must have available stock');
const quantity = process.env.INVENTORY_CONCURRENCY_TEST_QUANTITY
  ? Number(process.env.INVENTORY_CONCURRENCY_TEST_QUANTITY)
  : availableBefore;
assert.ok(Number.isFinite(quantity) && quantity > 0 && quantity <= availableBefore);

const transferArgs = () => ({
  p_barbershop_id: tenantId, p_user_id: userId,
  p_source_location_id: sourceLocationId, p_destination_location_id: destinationLocationId,
  p_source_product_id: sourceProductId, p_destination_product_id: destinationProductId,
  p_quantity: quantity, p_idempotency_key: randomUUID(),
  p_reason: 'Automated concurrent transfer regression test',
});
const results = await Promise.all([
  supabase.rpc('create_inventory_stock_transfer_atomic', transferArgs()),
  supabase.rpc('create_inventory_stock_transfer_atomic', transferArgs()),
]);
const successful = results.filter((result) => !result.error);
const failed = results.filter((result) => Boolean(result.error));
assert.equal(successful.length, 1, 'Exactly one transfer should reserve the available stock');
assert.equal(failed.length, 1, 'The competing transfer must fail instead of overselling');
assert.match(failed[0].error.message, /insufficient available source stock/i);
const transferId = successful[0].data?.transferId;
assert.ok(transferId, 'The winning transfer must return a transfer id');

const { data: reservedState, error: reservedError } = await supabase.from('inventory_products')
  .select('stock_quantity,reserved_stock_quantity')
  .eq('id', sourceProductId).eq('barbershop_id', tenantId).single();
if (reservedError) throw reservedError;
assert.equal(Number(reservedState.stock_quantity), onHandBefore);
assert.equal(Number(reservedState.reserved_stock_quantity), reservedBefore + quantity);

const { data: cancelled, error: cancelError } = await supabase.rpc('update_inventory_stock_transfer_atomic', {
  p_barbershop_id: tenantId, p_user_id: userId, p_transfer_id: transferId, p_action: 'cancel',
});
if (cancelError) throw cancelError;
assert.equal(cancelled.status, 'cancelled');

const { data: finalState, error: finalError } = await supabase.from('inventory_products')
  .select('stock_quantity,reserved_stock_quantity')
  .eq('id', sourceProductId).eq('barbershop_id', tenantId).single();
if (finalError) throw finalError;
assert.equal(Number(finalState.stock_quantity), onHandBefore);
assert.equal(Number(finalState.reserved_stock_quantity), reservedBefore);
console.log('Enterprise inventory concurrency regression passed: one transfer reserved stock, competing request rejected and cancellation released the reserve.');
