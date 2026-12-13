begin;

-- Keep append-only guarantees for ordinary requests, but permit DELETE only
-- inside the verified, transaction-local tenant purge.
create or replace function public.guard_pos_cash_session_mutation()
returns trigger language plpgsql
set search_path = public
as $function$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.allow_tenant_purge', true) = 'on' then return old; end if;
    raise exception using errcode = '55000', message = 'POS cash sessions cannot be deleted';
  end if;

  if current_user <> 'postgres'
    or old.status <> 'open'
    or new.status <> 'closed'
    or new.id is distinct from old.id
    or new.barbershop_id is distinct from old.barbershop_id
    or new.location_id is distinct from old.location_id
    or new.register_key is distinct from old.register_key
    or new.opening_float is distinct from old.opening_float
    or new.opened_by is distinct from old.opened_by
    or new.opened_at is distinct from old.opened_at
    or new.idempotency_key is distinct from old.idempotency_key
    or new.created_at is distinct from old.created_at
  then
    raise exception using errcode = '55000', message = 'POS cash session can only be closed once through the cash close operation';
  end if;

  return new;
end;
$function$;

create or replace function public.prevent_pos_cash_movement_mutation()
returns trigger language plpgsql
set search_path = public
as $function$
begin
  if tg_op = 'DELETE' and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000', message = 'POS cash movements are immutable';
end;
$function$;

create or replace function public.prevent_commission_adjustment_mutation()
returns trigger language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'COMMISSION_ADJUSTMENTS_APPEND_ONLY';
  end if;
  if row(
    new.barbershop_id, new.commission_id, new.transaction_id, new.professional_id,
    new.location_id, new.source_refund_item_id, new.adjustment_type, new.amount,
    new.reason, new.created_by
  ) is distinct from row(
    old.barbershop_id, old.commission_id, old.transaction_id, old.professional_id,
    old.location_id, old.source_refund_item_id, old.adjustment_type, old.amount,
    old.reason, old.created_by
  ) then
    raise exception using errcode = '55000', message = 'COMMISSION_ADJUSTMENT_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

create or replace function public.prevent_commission_snapshot_mutation()
returns trigger language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'COMMISSION_LEDGER_APPEND_ONLY';
  end if;
  if row(
    new.barbershop_id, new.professional_id, new.appointment_id, new.gross_amount,
    new.commission_percentage, new.commission_amount, new.transaction_id,
    new.transaction_item_id, new.location_id, new.service_id, new.product_id,
    new.gross_discount, new.net_amount, new.fixed_amount, new.rule_id,
    new.rule_snapshot, new.created_by, new.source_type
  ) is distinct from row(
    old.barbershop_id, old.professional_id, old.appointment_id, old.gross_amount,
    old.commission_percentage, old.commission_amount, old.transaction_id,
    old.transaction_item_id, old.location_id, old.service_id, old.product_id,
    old.gross_discount, old.net_amount, old.fixed_amount, old.rule_id,
    old.rule_snapshot, old.created_by, old.source_type
  ) then
    raise exception using errcode = '55000', message = 'COMMISSION_SNAPSHOT_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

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
  delete from public.pos_transaction_refunds where barbershop_id = p_barbershop_id;
  delete from public.pos_transaction_payments where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_movements where barbershop_id = p_barbershop_id;
  delete from public.pos_transactions where barbershop_id = p_barbershop_id;
  delete from public.pos_cash_sessions where barbershop_id = p_barbershop_id;

  -- Remove inventory records with RESTRICT relationships in dependency order.
  delete from public.inventory_purchase_items where barbershop_id = p_barbershop_id;
  delete from public.inventory_purchases where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_adjustments where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_reservations where barbershop_id = p_barbershop_id;
  delete from public.inventory_stock_transfers where barbershop_id = p_barbershop_id;
  delete from public.inventory_suppliers where barbershop_id = p_barbershop_id;

  delete from public.billing_documents where barbershop_id = p_barbershop_id;
  delete from public.client_plan_payments where barbershop_id = p_barbershop_id;
  delete from public.notification_queue where barbershop_id = p_barbershop_id;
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

commit;
