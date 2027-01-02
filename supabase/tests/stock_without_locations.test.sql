begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table ids as select
  gen_random_uuid() owner_id, gen_random_uuid() shop_id, gen_random_uuid() supplier_id,
  gen_random_uuid() product_id, gen_random_uuid() parent_id, gen_random_uuid() movement_key,
  gen_random_uuid() purchase_key;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('request.jwt.claim.role', 'service_role', true);
insert into public.auth_account_creation_intents (token_hash, role, expires_at)
values (encode(extensions.digest(repeat('s', 43), 'sha256'), 'hex'), 'owner', now() + interval '5 minutes');
insert into auth.users (id, email, raw_user_meta_data)
select owner_id, 'stock-owner@test.invalid', jsonb_build_object('_silentra_account_creation_token', repeat('s', 43)) from ids;
insert into public.barbershops (id, name, slug, created_by)
select shop_id, 'Stock Equipa', 'stock-equipa-test', owner_id from ids;
insert into public.users (id, email, name_complete, role, barbershop_id)
select owner_id, 'stock-owner@test.invalid', 'Rui Stock', 'owner', shop_id from ids
on conflict (id) do update set role = excluded.role, barbershop_id = excluded.barbershop_id;
insert into public.barbershop_plan_assignments (barbershop_id, plan) select shop_id, 'team' from ids;
insert into public.inventory_suppliers (id, barbershop_id, name, created_by) select supplier_id, shop_id, 'Fornecedor', owner_id from ids;
insert into public.inventory_products (id, barbershop_id, name, unit_price)
select product_id, shop_id, 'Cera', 12 from ids
union all select parent_id, shop_id, 'Champô', 9 from ids;

-- No locations: the stock belongs to the barbershop
select is((select count(*)::int from public.locations l, ids where l.parent_barbershop_id = shop_id), 0, 'The barbershop has no locations.');
select lives_ok($$select public.receive_inventory_purchase_atomic((select shop_id from ids), (select owner_id from ids), null, (select supplier_id from ids), 'FT 1', (select purchase_key from ids), jsonb_build_array(jsonb_build_object('productId', (select product_id from ids), 'quantity', 10, 'unitCost', 5)))$$, 'A purchase is received without a location.');
select is((select stock_quantity from public.inventory_products p, ids where p.id = product_id), 10::numeric, 'The purchase adds stock.');
select is((select quantity from public.inventory_purchase_items i, ids where i.barbershop_id = shop_id), 10::numeric, 'The purchase line is stored.');
select lives_ok($$select public.record_inventory_stock_movement_atomic((select shop_id from ids), (select owner_id from ids), null, (select product_id from ids), 3, 'damaged', (select movement_key from ids))$$, 'A movement is recorded without a location.');
select is((select stock_quantity from public.inventory_products p, ids where p.id = product_id), 7::numeric, 'The movement takes stock out.');
select is((public.record_inventory_stock_movement_atomic((select shop_id from ids), (select owner_id from ids), null, (select product_id from ids), 3, 'damaged', (select movement_key from ids)))->>'idempotentReplay', 'true', 'Repeating the same request does not take stock twice.');
select throws_ok($$select public.record_inventory_stock_movement_atomic((select shop_id from ids), (select owner_id from ids), null, (select product_id from ids), 8, 'manual_out', gen_random_uuid())$$, 'P0001', 'Insufficient available stock for this movement', 'Stock cannot go below zero.');
select is((public.create_inventory_product_variant_atomic((select shop_id from ids), (select owner_id from ids), null, (select parent_id from ids), 'Champô', '250 ml', null, null, 9, null, 1, true)).parent_product_id, (select parent_id from ids), 'A variant is created without a location.');

-- With locations, the location stays required
insert into public.locations (parent_barbershop_id, name, slug) select shop_id, 'Centro', 'stock-equipa-centro' from ids;
select throws_ok($$select public.record_inventory_stock_movement_atomic((select shop_id from ids), (select owner_id from ids), null, (select product_id from ids), 1, 'damaged', gen_random_uuid())$$, '42501', null, 'Movements need a location once there is one.');
select throws_ok($$select public.receive_inventory_purchase_atomic((select shop_id from ids), (select owner_id from ids), null, (select supplier_id from ids), null, gen_random_uuid(), jsonb_build_array(jsonb_build_object('productId', (select product_id from ids), 'quantity', 1, 'unitCost', 5)))$$, '42501', null, 'Purchases need a location once there is one.');
select throws_ok($$select public.create_inventory_product_variant_atomic((select shop_id from ids), (select owner_id from ids), null, (select parent_id from ids), 'Champô', '500 ml', null, null, 9, null, 1, true)$$, '42501', null, 'Variants need a location once there is one.');
select is((select stock_quantity from public.inventory_products p, ids where p.id = product_id), 7::numeric, 'Refused requests change nothing.');

select * from finish();
rollback;
