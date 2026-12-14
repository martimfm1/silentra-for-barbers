begin;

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

  update public.users set barbershop_id = null where barbershop_id = p_barbershop_id;

  delete from public.audit_logs
  where metadata ->> 'barbershop_id' = p_barbershop_id::text
     or (entity_type = 'barbershop' and entity_id = p_barbershop_id::text);

  delete from public.barbershops
  where id = p_barbershop_id and created_by = p_actor_user_id;
  if not found then raise exception 'BARBERSHOP_DELETE_FAILED'; end if;

  return 'DELETED';
end;
$function$;

revoke all on function public.delete_barbershop_after_verification(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.delete_barbershop_after_verification(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;
