begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

-- Account intents, seat limits and booking rules are not what this test covers.
set local session_replication_role = replica;

insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'owner-a@example.test'),
  ('a0000000-0000-4000-8000-000000000002', 'owner-b@example.test'),
  ('a0000000-0000-4000-8000-000000000003', 'account@example.test');

insert into public.barbershops (id, name, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'Purge A', 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000002', 'Purge B', 'a0000000-0000-4000-8000-000000000002');

insert into public.users (id, name_complete, email, role, barbershop_id, style_notes, auth_user_id) values
  ('a0000000-0000-4000-8000-000000000001', 'Owner A', 'owner-a@example.test', 'owner', 'b0000000-0000-4000-8000-000000000001', null, null),
  ('a0000000-0000-4000-8000-000000000002', 'Owner B', 'owner-b@example.test', 'owner', 'b0000000-0000-4000-8000-000000000002', null, null),
  ('c0000000-0000-4000-8000-000000000001', 'Managed A', 'managed-a@example.test', 'client', 'b0000000-0000-4000-8000-000000000001', 'note', null),
  ('c0000000-0000-4000-8000-000000000002', 'Shared A', 'shared-a@example.test', 'client', 'b0000000-0000-4000-8000-000000000001', 'note', null),
  ('c0000000-0000-4000-8000-000000000003', 'Linked A', 'account@example.test', 'client', 'b0000000-0000-4000-8000-000000000001', 'note', 'a0000000-0000-4000-8000-000000000003'),
  ('c0000000-0000-4000-8000-000000000004', 'Managed B', 'managed-b@example.test', 'client', 'b0000000-0000-4000-8000-000000000002', 'note', null);

insert into public.appointments (barbershop_id, client_id, date_hour) values
  ('b0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', now() + interval '2 days'),
  ('b0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', now() + interval '3 days'),
  ('b0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', now() + interval '4 days');

insert into public.client_notes (client_id, barbershop_id, author_id, content) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'private note');

insert into public.barbershop_deletion_verifications (barbershop_id, user_id, email, code_hash, expires_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'owner-a@example.test', repeat('a', 64), now() + interval '10 minutes');

set local session_replication_role = origin;
select set_config('request.jwt.claim.role', 'service_role', true), set_config('request.jwt.claims', '{"role":"service_role"}', true);

select is(
  public.delete_barbershop_after_verification('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', repeat('b', 64)),
  'CODE_INVALID', 'a wrong code deletes nothing');
select is((select count(*)::int from public.users where id = 'c0000000-0000-4000-8000-000000000001'), 1, 'the client survives a refused deletion');

select is(
  public.delete_barbershop_after_verification('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', repeat('a', 64)),
  'DELETED', 'the owner deletes the barbershop');
select is((select count(*)::int from public.users where id = 'c0000000-0000-4000-8000-000000000001'), 0, 'clients created by the barbershop are deleted');
select is((select count(*)::int from public.client_notes where client_id = 'c0000000-0000-4000-8000-000000000001'), 0, 'their notes are deleted');
select is((select count(*)::int from public.users where id = 'c0000000-0000-4000-8000-000000000002'), 1, 'a client with bookings in another barbershop is kept');
select is((select count(*)::int from public.appointments where barbershop_id = 'b0000000-0000-4000-8000-000000000002'), 1, 'another barbershop keeps its booking');
select ok((select barbershop_id is null and style_notes is null from public.users where id = 'c0000000-0000-4000-8000-000000000003'), 'a customer with an account is detached without the barbershop notes');
select is((select count(*)::int from public.users where id = 'a0000000-0000-4000-8000-000000000001'), 1, 'the owner account is kept');
select is((select count(*)::int from public.users where id = 'c0000000-0000-4000-8000-000000000004'), 1, 'clients of other barbershops are untouched');

select is(
  public.admin_delete_barbershop('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Requested by the owner'),
  'DELETED', 'platform admins delete a barbershop');
select is((select count(*)::int from public.users where id in ('c0000000-0000-4000-8000-000000000004')), 0, 'the admin path deletes its clients too');

select * from finish();
rollback;
