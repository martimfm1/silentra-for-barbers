-- Keep platform-admin tenant deletion aligned with the verified owner-deletion
-- dependency order. This prevents RESTRICT references in immutable POS and
-- inventory ledgers from aborting the audited high-risk deletion transaction.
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
  delete from public.notification_queue where barbershop_id = p_barbershop_id;
  delete from public.subscriptions where barbershop_id = p_barbershop_id;

  -- Preserve user identities and client history while detaching the tenant.
  update public.users
  set barbershop_id = null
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

  return 'DELETED';
end;
$function$;
