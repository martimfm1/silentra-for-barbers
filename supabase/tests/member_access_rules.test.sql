begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- One Pro barbershop with an owner, a barber without extra permissions, a
-- second barbershop and people who will use invite codes.
create temp table ids as select
  gen_random_uuid() owner_id, gen_random_uuid() barber_id, gen_random_uuid() joiner_id,
  gen_random_uuid() late_id, gen_random_uuid() full_id, gen_random_uuid() other_owner_id,
  gen_random_uuid() shop_id, gen_random_uuid() other_shop_id, gen_random_uuid() campaign_id;
grant select on ids to authenticated;
create temp table people as
select owner_id id, 'access-a@test.invalid' email, 'owner' role, repeat('a', 43) token from ids
union all select barber_id, 'access-b@test.invalid', 'barber', repeat('b', 43) from ids
union all select joiner_id, 'access-c@test.invalid', 'barber', repeat('c', 43) from ids
union all select late_id, 'access-d@test.invalid', 'barber', repeat('d', 43) from ids
union all select full_id, 'access-f@test.invalid', 'barber', repeat('f', 43) from ids
union all select other_owner_id, 'access-e@test.invalid', 'owner', repeat('e', 43) from ids;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('request.jwt.claim.role', 'service_role', true);
insert into public.auth_account_creation_intents (token_hash, role, expires_at)
select encode(extensions.digest(token, 'sha256'), 'hex'), role, now() + interval '5 minutes' from people;
insert into auth.users (id, email, raw_user_meta_data)
select id, email, jsonb_build_object('_silentra_account_creation_token', token) from people;

insert into public.barbershops (id, name, slug, created_by, address)
select shop_id, 'Access A', 'access-a-test', owner_id, 'Rua A' from ids
union all select other_shop_id, 'Access B', 'access-b-test', other_owner_id, 'Rua B' from ids;
insert into public.barbershop_plan_assignments (barbershop_id, plan) select shop_id, 'pro' from ids;
insert into public.users (id, email, name_complete, role, barbershop_id)
select owner_id, 'access-a@test.invalid', 'Rui Dono', 'owner', shop_id from ids
union all select barber_id, 'access-b@test.invalid', 'Bruno Barbeiro', 'barber', shop_id from ids
union all select other_owner_id, 'access-e@test.invalid', 'Ana Dona', 'owner', other_shop_id from ids
union all select joiner_id, 'access-c@test.invalid', 'Nuno Novo', 'barber', null from ids
union all select late_id, 'access-d@test.invalid', 'Luís Lento', 'barber', null from ids
union all select full_id, 'access-f@test.invalid', 'Filipe Fim', 'barber', null from ids
on conflict (id) do update set name_complete = excluded.name_complete, role = excluded.role, barbershop_id = excluded.barbershop_id;
insert into public.barbershop_member_permissions (user_id, barbershop_id, permissions)
select barber_id, shop_id, '{"agenda": true, "clients": false, "marketing": false}'::jsonb from ids
on conflict (user_id) do update set permissions = excluded.permissions, barbershop_id = excluded.barbershop_id;
insert into public.shops (barbershop_id, name, slug, city)
select shop_id, 'Access A', 'access-a-test', 'Porto' from ids
on conflict do nothing;
insert into public.locations (parent_barbershop_id, name, slug, active, is_default)
select shop_id, 'Principal', 'access-a-principal', true, true from ids
where not exists (select 1 from public.locations l, ids i where l.parent_barbershop_id = i.shop_id);
insert into public.marketing_campaigns (id, barbershop_id, created_by, name, channel, subject, body)
select campaign_id, shop_id, owner_id, 'Campanha', 'email', 'Olá', 'Olá' from ids;

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
create function pg_temp.add_invite(p_code text, p_revoked boolean default false, p_expired boolean default false)
returns void language sql as $$
  insert into public.barbershop_invite_codes (barbershop_id, created_by, code_hash, role, invite_method, expires_at, revoked_at)
  select shop_id, owner_id, encode(extensions.digest(p_code, 'sha256'), 'hex'), 'barber', 'code',
         case when p_expired then now() - interval '1 hour' else now() + interval '1 day' end,
         case when p_revoked then now() end
  from ids;
$$;
select pg_temp.add_invite('BARB-AAAA-BBBB-CCCC');
select pg_temp.add_invite('BARB-AAAA-BBBB-DDDD', p_revoked => true);
select pg_temp.add_invite('BARB-AAAA-BBBB-EEEE', p_expired => true);
select pg_temp.add_invite('BARB-AAAA-FFFF');
select pg_temp.add_invite('BARB-AAAA-BBBB-GGGG');

-- Invite codes
select pg_temp.act_as(joiner_id) from ids;
select throws_ok($$select * from public.join_barbershop_with_invite('nope')$$, '22023', 'invalid_code', 'Malformed codes are refused.');
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-BBBB-DDDD')$$, '22023', 'invalid_or_expired_code', 'A cancelled code is refused.');
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-BBBB-EEEE')$$, '22023', 'invalid_or_expired_code', 'An expired code is refused.');
select is((select barbershop_id from public.join_barbershop_with_invite('barb-aaaa-bbbb-cccc')), (select shop_id from ids), 'The current code format is accepted.');
select is((select barbershop_id from public.users where id = (select joiner_id from ids)), (select shop_id from ids), 'The new member belongs to the barbershop.');
select is((select count(*)::int from public.location_members m, ids where m.user_id = joiner_id and m.active), 1, 'The new member joins the default location.');
select is((select used_by from public.barbershop_invite_codes where code_hash = encode(extensions.digest('BARB-AAAA-BBBB-CCCC', 'sha256'), 'hex')), (select joiner_id from ids), 'The code is marked as used.');
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-FFFF')$$, '22023', 'already_team_member', 'A member cannot move to a team with another code.');
select pg_temp.act_as(other_owner_id) from ids;
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-FFFF')$$, '42501', 'owner_already_has_barbershop', 'An owner keeps their own barbershop.');
select pg_temp.act_as(late_id) from ids;
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-BBBB-CCCC')$$, '22023', 'invalid_or_expired_code', 'A used code is refused.');
select lives_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-FFFF')$$, 'The older short format still works.');
delete from public.barbershop_plan_assignments where barbershop_id = (select shop_id from ids);
select pg_temp.act_as(full_id) from ids;
select throws_ok($$select * from public.join_barbershop_with_invite('BARB-AAAA-BBBB-GGGG')$$, 'P0001', 'PROFESSIONAL_LIMIT_REACHED', 'The plan seats are respected.');
select ok(not has_function_privilege('anon', 'private._impl_join_barbershop_with_invite(text)', 'EXECUTE'), 'Visitors cannot run the accept function.');

-- Public profile. Production has this trigger; a rebuilt database may not.
create or replace trigger trigger_sync_barbershop_details
  after insert or update on public.barbershops
  for each row execute function public.sync_barbershop_details_to_shops();
select ok(not has_table_privilege('authenticated', 'public.shops', 'INSERT'), 'Members do not create public profiles directly.');
select ok(not has_table_privilege('authenticated', 'public.shops', 'DELETE'), 'Members do not delete public profiles directly.');
select ok(not has_column_privilege('authenticated', 'public.shops', 'rating', 'UPDATE'), 'The rating only comes from reviews.');
select ok(not has_column_privilege('authenticated', 'public.shops', 'custom_slug', 'UPDATE'), 'The custom address goes through the plan check.');
select ok(has_column_privilege('authenticated', 'public.shops', 'lat', 'UPDATE') and has_column_privilege('authenticated', 'public.shops', 'lng', 'UPDATE') and has_column_privilege('authenticated', 'public.shops', 'popular_service_id', 'UPDATE'), 'The dashboard keeps the columns it edits.');
select pg_temp.act_as(owner_id) from ids;
set local role authenticated;
select lives_ok($$update public.shops set lat = 41.1, lng = -8.6 where barbershop_id = (select shop_id from ids)$$, 'The owner saves the coordinates.');
select lives_ok($$update public.barbershops set address = 'Rua Nova' where id = (select shop_id from ids)$$, 'The owner saves the address.');
select throws_ok($$update public.shops set rating = 5 where barbershop_id = (select shop_id from ids)$$, '42501', null, 'The owner cannot set the rating.');
reset role;
select is((select address from public.shops where barbershop_id = (select shop_id from ids)), 'Rua Nova', 'The address still reaches the public profile.');

-- Campaigns, client plans and reads by permission
select ok(not has_table_privilege('authenticated', 'public.marketing_campaigns', 'INSERT, UPDATE, DELETE'), 'Campaigns are written through the API.');
select ok(not has_table_privilege('authenticated', 'public.client_plans', 'INSERT, UPDATE, DELETE'), 'Client plans are written through the API.');
select ok(not has_table_privilege('authenticated', 'public.client_plan_payments', 'INSERT, UPDATE, DELETE'), 'Client plan payments are written through the API.');
-- A rebuilt database may not grant these reads; production does. The tests below
-- are about the policies, so start from the same grants. Rolled back at the end.
grant select on public.marketing_campaigns, public.customer_tags, public.service_bundles to authenticated;
insert into public.customer_tags (barbershop_id, name) select shop_id, 'VIP' from ids;
select pg_temp.act_as(barber_id) from ids;
set local role authenticated;
select is((select count(*)::int from public.marketing_campaigns), 0, 'Without the marketing permission there are no campaigns.');
select is((select count(*)::int from public.customer_tags), 0, 'Without the clients permission there are no client tags.');
reset role;
update public.barbershop_member_permissions set permissions = '{"clients": true, "marketing": true}' where user_id = (select barber_id from ids);
set local role authenticated;
select is((select count(*)::int from public.marketing_campaigns), 1, 'With the marketing permission the campaign is visible.');
select is((select count(*)::int from public.customer_tags), 1, 'With the clients permission the tag is visible.');
reset role;
select pg_temp.act_as(other_owner_id) from ids;
set local role authenticated;
select is((select count(*)::int from public.customer_tags), 0, 'Another barbershop sees nothing.');
reset role;

-- Two-step verification
insert into public.services (barbershop_id, name, duration, price) select shop_id, 'Corte ' || n, 30, 10 from ids, generate_series(1, 2) n;
insert into public.service_bundles (barbershop_id, name, service_ids, price)
select shop_id, 'Pack', (select array_agg(s.id) from public.services s where s.barbershop_id = shop_id), 15 from ids;
select pg_temp.act_as(owner_id) from ids;
set local role authenticated;
select is((select count(*)::int from public.service_bundles), 1, 'Accounts without two-step verification work as before.');
reset role;
insert into auth.mfa_factors (id, user_id, status, factor_type, created_at, updated_at)
select gen_random_uuid(), owner_id, 'verified', 'totp', now(), now() from ids;
set local role authenticated;
select is((select count(*)::int from public.service_bundles), 0, 'A session that skipped the second step reads no bundles.');
reset role;
select pg_temp.act_as(owner_id, 'aal2') from ids;
set local role authenticated;
select is((select count(*)::int from public.service_bundles), 1, 'After the second step everything is back.');
reset role;
select is((select count(*)::int from pg_policies where policyname = 'mfa_assurance_required' and permissive = 'RESTRICTIVE' and tablename in ('appointment_groups', 'appointment_group_members', 'appointment_service_items', 'inventory_purchases', 'inventory_purchase_items', 'inventory_suppliers', 'location_services', 'professional_locations', 'service_bundles')), 9, 'The rule covers the newer tables.');

-- Special-hour worker
select is((select schedule from cron.job where jobname = 'silentra-special-hour-expiry'), '*/15 * * * *', 'The special-hour worker is scheduled.');
select ok((select command not like '%Bearer%' from cron.job where jobname = 'silentra-special-hour-expiry'), 'The shared secret is never sent.');

select * from finish();
rollback;
