-- Deleting a barbershop promised to delete its customers, but both deletion
-- functions only detached them: name, email, phone and birth date stayed in
-- public.users without any barbershop. Records created by the barbershop are now
-- deleted. Customers with their own Silentra account keep that account.
begin;

create or replace function private.barbershop_managed_client_ids(p_barbershop_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(array_agg(client.id), '{}'::uuid[])
  from public.users client
  where client.barbershop_id = p_barbershop_id
    and client.role = 'client'
    and client.auth_user_id is null
    and not exists (select 1 from auth.users account where account.id = client.id);
$function$;

create or replace function private.purge_managed_clients(p_client_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_client_id uuid;
begin
  foreach v_client_id in array coalesce(p_client_ids, '{}'::uuid[]) loop
    begin
      delete from public.users
      where id = v_client_id
        and barbershop_id is null
        and role = 'client'
        and auth_user_id is null;
    exception when foreign_key_violation then
      -- Another barbershop still holds records for this person, so the record
      -- is no longer this tenant's to delete.
      null;
    end;
  end loop;
end;
$function$;

revoke all on function private.barbershop_managed_client_ids(uuid) from public, anon, authenticated;
revoke all on function private.purge_managed_clients(uuid[]) from public, anon, authenticated;

create or replace function public.delete_barbershop_after_verification(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_code_hash text
)
returns text language plpgsql security definer set search_path = public
as $function$
declare
  v_verification public.barbershop_deletion_verifications;
  v_result text;
  v_client_ids uuid[];
begin
  v_result := public.verify_barbershop_deletion_code(p_barbershop_id, p_actor_user_id, p_code_hash);
  if v_result <> 'OK' then return v_result; end if;

  select * into v_verification
  from public.barbershop_deletion_verifications
  where barbershop_id = p_barbershop_id and user_id = p_actor_user_id and consumed_at is null
  order by created_at desc limit 1 for update;

  if not found then return 'CODE_INVALID_OR_EXPIRED'; end if;

  update public.barbershop_deletion_verifications
  set consumed_at = now()
  where id = v_verification.id;

  -- Transaction-local permission is enabled only after successful verification.
  perform set_config('app.allow_tenant_purge', 'on', true);

  -- Remove POS dependants before their referenced cash sessions / transactions.
  delete from public.commission_adjustments where barbershop_id = p_barbershop_id;
  delete from public.commissions where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refund_items where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refund_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refunds where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_movements where barbershop_id = p_barbershop_id;
  delete from public.pos_transactions where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_sessions where barbershop_id = p_barbershop_id;

  -- Remove inventory records with RESTRICT relationships in dependency order.
  -- Marketplace line items and immutable stock movements reference products directly.
  delete from public.marketplace_order_items
  where product_id in (
    select id from public.inventory_products where barbershop_id = p_barbershop_id
  );
  delete from public.inventory_movements where barbershop_id = p_barbershop_id;
  delete from public.commission_rules where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchase_items where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchases where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_adjustments where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_reservations where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_transfers where barbershop_id = p_barbershop_id;
  delete from public.inventory_suppliers where barbershop_id = p_barbershop_id;

  -- Break self-referential product variant links before removing the tenant's catalog.
  update public.inventory_products
  set parent_product_id = null
  where barbershop_id = p_barbershop_id and parent_product_id is not null;
  delete from public.inventory_products where barbershop_id = p_barbershop_id;

  delete from public.billing_documents where barbershop_id = p_barbershop_id;
  delete from public.client_plan_payments where barbershop_id = p_barbershop_id;
  if to_regclass('public.notification_queue') is not null then
    execute 'delete from public.notification_queue where barbershop_id = $1'
      using p_barbershop_id;
  end if;
  delete from public.subscriptions where barbershop_id = p_barbershop_id;

  -- Customers' own accounts survive, without the notes this barbershop wrote.
  v_client_ids := private.barbershop_managed_client_ids(p_barbershop_id);
  update public.users
  set barbershop_id = null,
      style_notes = case when role = 'client' then null else style_notes end
  where barbershop_id = p_barbershop_id;

  delete from public.audit_logs
  where metadata ->> 'barbershop_id' = p_barbershop_id::text
     or (entity_type = 'barbershop' and entity_id = p_barbershop_id::text);

  delete from public.barbershops
  where id = p_barbershop_id and created_by = p_actor_user_id;
  if not found then raise exception 'BARBERSHOP_DELETE_FAILED'; end if;

  -- Runs last: the tenant cascade has already removed the rows that referenced them.
  perform private.purge_managed_clients(v_client_ids);

  return 'DELETED';
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_barbershop(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_reason text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_shop public.barbershops;
  v_client_ids uuid[];
begin
  if length(trim(coalesce(p_reason, ''))) < 10
    or length(trim(coalesce(p_reason, ''))) > 1000 then
    raise exception 'INVALID_DELETION_REASON';
  end if;

  select * into v_shop
  from public.barbershops
  where id = p_barbershop_id
  for update;

  if not found then
    return 'NOT_FOUND';
  end if;

  insert into public.audit_logs (
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    'platform.admin.barbershop.deleted',
    'platform_admin_action',
    p_barbershop_id::text,
    jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'target_type', 'barbershop',
      'target_id', p_barbershop_id,
      'target_name', v_shop.name,
      'reason', trim(p_reason)
    )
  );

  -- The bypass remains transaction-local and is only set after the platform
  -- admin route has authenticated, authorized, rate-limited and audited this
  -- destructive action.
  perform set_config('app.allow_tenant_purge', 'on', true);

  -- POS append-only ledger dependants.
  delete from public.commission_adjustments where barbershop_id = p_barbershop_id;
  delete from public.commissions where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refund_items where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refund_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refunds where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_movements where barbershop_id = p_barbershop_id;
  delete from public.pos_transactions where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_sessions where barbershop_id = p_barbershop_id;

  -- Inventory and marketplace references must be removed before products.
  delete from public.marketplace_order_items
  where product_id in (
    select id from public.inventory_products where barbershop_id = p_barbershop_id
  );
  delete from public.inventory_movements where barbershop_id = p_barbershop_id;
  delete from public.commission_rules where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchase_items where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchases where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_adjustments where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_reservations where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_transfers where barbershop_id = p_barbershop_id;
  delete from public.inventory_suppliers where barbershop_id = p_barbershop_id;

  update public.inventory_products
  set parent_product_id = null
  where barbershop_id = p_barbershop_id and parent_product_id is not null;
  delete from public.inventory_products where barbershop_id = p_barbershop_id;

  delete from public.billing_documents where barbershop_id = p_barbershop_id;
  delete from public.client_plan_payments where barbershop_id = p_barbershop_id;
  if to_regclass('public.notification_queue') is not null then
    execute 'delete from public.notification_queue where barbershop_id = $1'
      using p_barbershop_id;
  end if;
  delete from public.subscriptions where barbershop_id = p_barbershop_id;

  -- Customers' own accounts survive, without the notes this barbershop wrote.
  v_client_ids := private.barbershop_managed_client_ids(p_barbershop_id);
  update public.users
  set barbershop_id = null,
      style_notes = case when role = 'client' then null else style_notes end
  where barbershop_id = p_barbershop_id;

  -- Keep this platform audit event while removing tenant-scoped audit history.
  delete from public.audit_logs
  where (
    metadata ->> 'barbershop_id' = p_barbershop_id::text
    or (entity_type = 'barbershop' and entity_id = p_barbershop_id::text)
  )
  and action not like 'platform.admin.%';

  delete from public.barbershops
  where id = p_barbershop_id;

  if not found then
    raise exception 'BARBERSHOP_DELETE_FAILED';
  end if;

  -- Runs last: the tenant cascade has already removed the rows that referenced them.
  perform private.purge_managed_clients(v_client_ids);

  return 'DELETED';
end;
$function$;

revoke all on function public.delete_barbershop_after_verification(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.delete_barbershop_after_verification(uuid, uuid, text) to service_role;
revoke all on function public.admin_delete_barbershop(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_delete_barbershop(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';

commit;
