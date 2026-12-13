begin;

create or replace function public.platform_admin_set_barbershop_moderation(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_action text,
  p_enabled boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.barbershops;
begin
  if p_action not in ('directory_visibility', 'online_bookings') then
    raise exception 'INVALID_MODERATION_ACTION';
  end if;

  if length(trim(coalesce(p_reason, ''))) < 8
    or length(trim(coalesce(p_reason, ''))) > 300 then
    raise exception 'INVALID_MODERATION_REASON';
  end if;

  select * into v_shop
  from public.barbershops
  where id = p_barbershop_id
  for update;

  if not found then
    raise exception 'BARBERSHOP_NOT_FOUND';
  end if;

  if p_action = 'directory_visibility' then
    update public.barbershops
    set is_public_in_directory = p_enabled,
        updated_at = now()
    where id = p_barbershop_id
    returning * into v_shop;
  else
    update public.barbershops
    set allow_online_bookings = p_enabled,
        updated_at = now()
    where id = p_barbershop_id
    returning * into v_shop;
  end if;

  insert into public.audit_logs (
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    'platform.admin.moderation.updated',
    'barbershop',
    p_barbershop_id::text,
    jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'action', p_action,
      'enabled', p_enabled,
      'reason', trim(p_reason),
      'shop_name', v_shop.name
    )
  );

  return jsonb_build_object(
    'allow_online_bookings', v_shop.allow_online_bookings,
    'is_public_in_directory', v_shop.is_public_in_directory
  );
end;
$$;

revoke all on function public.platform_admin_set_barbershop_moderation(uuid, uuid, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.platform_admin_set_barbershop_moderation(uuid, uuid, text, boolean, text)
  to service_role;

comment on function public.platform_admin_set_barbershop_moderation(uuid, uuid, text, boolean, text) is
  'Service-role-only control-plane moderation. Applies reversible tenant restrictions and records the reason and actor in audit_logs.';

create or replace function public.admin_delete_barbershop(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_reason text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.barbershops;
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

  -- Keep this event outside the tenant audit scope so the tenant cleanup
  -- below cannot remove the administrative deletion record.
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

  -- Enable the trigger bypass only for this transaction, after the actor's
  -- explicit, audited authorization has been validated by the server route.
  perform set_config('app.allow_tenant_purge', 'on', true);

  -- Remove append-only POS dependants in the same order as the verified
  -- owner-deletion flow. The transaction-local flag is reset on commit.
  delete from public.commission_adjustments where barbershop_id = p_barbershop_id;
  delete from public.commissions where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_refunds where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_movements where barbershop_id = p_barbershop_id;
  delete from public.pos_transactions where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_sessions where barbershop_id = p_barbershop_id;

  -- Inventory tables contain RESTRICT relationships; remove dependants first.
  delete from public.inventory_purchase_items where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchases where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_adjustments where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_reservations where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_transfers where barbershop_id = p_barbershop_id;
  delete from public.inventory_suppliers where barbershop_id = p_barbershop_id;

  delete from public.billing_documents
  where barbershop_id = p_barbershop_id;

  delete from public.client_plan_payments
  where barbershop_id = p_barbershop_id;

  delete from public.notification_queue
  where barbershop_id = p_barbershop_id;

  delete from public.subscriptions
  where barbershop_id = p_barbershop_id;

  -- Preserve user identities and client history while detaching the tenant.
  update public.users
  set barbershop_id = null
  where barbershop_id = p_barbershop_id;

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

  return 'DELETED';
end;
$$;

revoke all on function public.admin_delete_barbershop(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_delete_barbershop(uuid, uuid, text)
  to service_role;

comment on function public.admin_delete_barbershop(uuid, uuid, text) is
  'Service-role-only platform-admin tenant deletion. Audit first, clean tenant billing/operations data, detach user profiles, then cascade-delete the tenant. Stripe cancellation must be completed by the server route before this RPC.';

notify pgrst, 'reload schema';

commit;
