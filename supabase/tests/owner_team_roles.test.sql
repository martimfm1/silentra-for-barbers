begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Two owners created without any barber profile, as some onboarding paths do.
create temp table ids as select
  gen_random_uuid() owner_id, gen_random_uuid() other_owner_id, gen_random_uuid() barber_id,
  gen_random_uuid() shop_id, gen_random_uuid() other_shop_id;
create temp table people as
select owner_id id, 'owner-role-a@test.invalid' email, 'owner' role, repeat('a', 43) token from ids
union all select other_owner_id, 'owner-role-b@test.invalid', 'owner', repeat('b', 43) from ids
union all select barber_id, 'owner-role-c@test.invalid', 'barber', repeat('c', 43) from ids;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('request.jwt.claim.role', 'service_role', true);
insert into public.auth_account_creation_intents (token_hash, role, expires_at)
select encode(extensions.digest(token, 'sha256'), 'hex'), role, now() + interval '5 minutes' from people;
insert into auth.users (id, email, raw_user_meta_data)
select id, email, jsonb_build_object('_silentra_account_creation_token', token) from people;

insert into public.barbershops (id, name, slug, created_by)
select shop_id, 'Owner Roles A', 'owner-roles-a-test', owner_id from ids
union all select other_shop_id, 'Owner Roles B', 'owner-roles-b-test', other_owner_id from ids;
insert into public.users (id, email, name_complete, role, barbershop_id)
select owner_id, 'owner-role-a@test.invalid', 'Rui Dono', 'owner', shop_id from ids
union all select other_owner_id, 'owner-role-b@test.invalid', 'Ana Dona', 'owner', other_shop_id from ids
on conflict (id) do update set name_complete = excluded.name_complete, role = excluded.role, barbershop_id = excluded.barbershop_id;

-- Ana added herself by hand before the rule, so her profile is not linked.
insert into public.professionals (barbershop_id, name, active)
select other_shop_id, ' ana dona ', true from ids;
set constraints all immediate;
set constraints all deferred;

select is((select count(*)::int from public.professionals p, ids where p.barbershop_id = shop_id and p.user_id = owner_id and p.active), 1, 'A Free owner is a barber without having to add a profile.');
select is((select commission_percentage from public.professionals p, ids where p.user_id = owner_id), 100, 'The owner profile keeps the full amount.');
select is((select count(*)::int from public.professionals p, ids where p.barbershop_id = other_shop_id), 1, 'A hand-made profile with the owner name is linked, not duplicated.');
select is((select user_id from public.professionals p, ids where p.barbershop_id = other_shop_id), (select other_owner_id from ids), 'The hand-made profile now belongs to the owner.');

select is((select count(*)::int from public.enterprise_roles r, ids where r.barbershop_id = shop_id and r.is_system), 5, 'New barbershops get the five Enterprise functions.');
select is((select permissions->>'team' from public.enterprise_roles r, ids where r.barbershop_id = shop_id and role_key = 'admin'), 'true', 'New functions carry the short permission names.');
select is((select permissions->>'team' from public.enterprise_roles r, ids where r.barbershop_id = shop_id and role_key = 'manager'), 'false', 'Short permission names follow the function permissions.');

-- Free
select throws_ok($$select public.set_barbershop_owner_role((select owner_id from ids), 'manager')$$, 'P0001', 'OWNER_ROLE_REQUIRES_PAID_PLAN', 'Free owners cannot take another function.');
select lives_ok($$select public.set_barbershop_owner_role((select owner_id from ids), 'barber')$$, 'Free owners can be set as barber.');
select throws_ok($$update public.professionals set active = false where user_id = (select owner_id from ids)$$, 'P0001', 'OWNER_MUST_BE_BARBER', 'The owner profile cannot be deactivated.');
select throws_ok($$delete from public.professionals where user_id = (select owner_id from ids)$$, 'P0001', 'OWNER_MUST_BE_BARBER', 'The owner profile cannot be deleted.');
select throws_ok($$update public.professionals set user_id = null where user_id = (select owner_id from ids)$$, 'P0001', 'OWNER_MUST_BE_BARBER', 'The owner profile cannot be unlinked.');
select lives_ok($$update public.professionals set name = 'Rui D.', active = true where user_id = (select owner_id from ids)$$, 'The owner profile can still be edited.');
select throws_ok($$insert into public.professionals (barbershop_id, name) select shop_id, 'Segundo' from ids$$, 'P0001', 'PROFESSIONAL_LIMIT_REACHED', 'Free allows one barber.');

-- Pro, assigned by Silentra Admin with no subscription
insert into public.barbershop_plan_assignments (barbershop_id, plan) select shop_id, 'pro' from ids;
select is(public.get_effective_billing_plan_for_barbershop((select shop_id from ids)), 'pro', 'The assigned plan is effective.');
select throws_ok($$update public.professionals set active = false where user_id = (select owner_id from ids)$$, 'P0001', 'OWNER_MUST_BE_BARBER', 'On Pro the profile also only closes through the function change.');
insert into public.professionals (barbershop_id, name, commission_percentage) select shop_id, 'Barbeiro ' || n, 40 from ids, generate_series(2, 5) n;
select is((select min(commission_percentage) from public.professionals p, ids where p.barbershop_id = shop_id), 40, 'An assigned Pro plan accepts its own commissions.');
select throws_ok($$insert into public.professionals (barbershop_id, name) select shop_id, 'Sexto' from ids$$, 'P0001', 'PROFESSIONAL_LIMIT_REACHED', 'Pro allows five active barbers.');
select is(public.set_barbershop_owner_role((select owner_id from ids), 'Manager'), 'manager', 'A Pro owner can be a manager.');
select is((select active from public.professionals p, ids where p.user_id = owner_id), false, 'An owner who is not a barber leaves the bookings.');
select is((select role from public.users u, ids where u.id = owner_id), 'owner', 'The owner keeps the owner access.');
select is((select details->>'role' from public.enterprise_team_audit a, ids where a.barbershop_id = shop_id and operation = 'owner.role.updated'), 'manager', 'The change is audited.');
select lives_ok($$select public.create_professional_with_plan_quota((select owner_id from ids), (select shop_id from ids), 'Novo', 50, true)$$, 'The seat the owner left can be used.');
select throws_ok($$select public.set_barbershop_owner_role((select owner_id from ids), 'barber')$$, 'P0001', 'PROFESSIONAL_LIMIT_REACHED', 'Going back to barber needs a free seat.');
select is((select role from public.barbershop_owner_roles r, ids where r.barbershop_id = shop_id), 'manager', 'A refused change keeps the previous function.');
update public.professionals set active = false where name = 'Novo' and barbershop_id = (select shop_id from ids);
select throws_ok($$update public.professionals set active = true where barbershop_id = (select shop_id from ids) and not active and name = 'Novo'; insert into public.professionals (barbershop_id, name) select shop_id, 'Sexto' from ids$$, 'P0001', 'PROFESSIONAL_LIMIT_REACHED', 'Reactivating uses a seat.');

-- Who can change it
select throws_ok($$select public.set_barbershop_owner_role((select barber_id from ids), 'manager')$$, '42501', 'OWNER_REQUIRED', 'Only the owner can change the function.');
select throws_ok($$select public.set_barbershop_owner_role((select owner_id from ids), 'client')$$, '22023', 'INVALID_OWNER_ROLE', 'Unknown functions are refused.');
select ok(not has_function_privilege('authenticated', 'public.set_barbershop_owner_role(uuid,text)', 'EXECUTE'), 'Browsers cannot call the function directly.');
select ok(not has_table_privilege('authenticated', 'public.barbershop_owner_roles', 'SELECT'), 'Browsers cannot read the table directly.');

-- Back to Free, even with the team full
update public.barbershop_plan_assignments set expires_at = now() - interval '1 minute' where barbershop_id = (select shop_id from ids);
select is((select count(*)::int from public.barbershop_owner_roles r, ids where r.barbershop_id = shop_id), 0, 'Losing the paid plan clears the other function.');
select is((select active from public.professionals p, ids where p.user_id = owner_id), true, 'Losing the paid plan makes the owner a barber again.');

-- Enterprise member functions open and close the barber profile
update public.barbershop_plan_assignments set plan = 'enterprise', expires_at = null where barbershop_id = (select shop_id from ids);
insert into public.users (id, email, name_complete, role, barbershop_id)
select barber_id, 'owner-role-c@test.invalid', 'Zé Membro', 'staff', shop_id from ids
on conflict (id) do update set name_complete = excluded.name_complete, role = excluded.role, barbershop_id = excluded.barbershop_id;
insert into public.enterprise_member_scopes (barbershop_id, user_id, role_id, scope_type)
select shop_id, barber_id, r.id, 'global' from ids join public.enterprise_roles r on r.barbershop_id = shop_id and r.role_key = 'professional';
select is((select active from public.professionals p, ids where p.user_id = barber_id), true, 'The Profissional function opens a barber profile.');
update public.professionals set commission_percentage = null where user_id = (select barber_id from ids);
select is((select commission_percentage from public.professionals p, ids where p.user_id = barber_id), 100, 'A linked profile always has a commission.');
update public.enterprise_member_scopes s set role_id = r.id from ids, public.enterprise_roles r
where s.user_id = ids.barber_id and r.barbershop_id = ids.shop_id and r.role_key = 'reception';
select is((select active from public.professionals p, ids where p.user_id = barber_id), false, 'Changing to reception closes it.');
select is(public.set_barbershop_owner_role((select owner_id from ids), 'admin'), 'admin', 'An Enterprise owner can be an administrator.');

-- Same order as the account deletion path. Leaving ownership or deleting the barbershop is never blocked
select lives_ok($$update public.users set role = 'client', barbershop_id = null where id = (select other_owner_id from ids); delete from public.professionals where barbershop_id = (select other_shop_id from ids)$$, 'A former owner profile can be removed.');
select lives_ok($$update public.users set role = 'client', barbershop_id = null where barbershop_id = (select shop_id from ids); delete from public.barbershops where id = (select shop_id from ids)$$, 'A barbershop can be deleted with its owner function.');

select * from finish();
rollback;
