-- Permit append-only ledger rows to be removed only as part of the
-- service-role-only, email-verified tenant deletion transaction.
begin;

create or replace function public.prevent_inventory_movement_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000',
    message = 'Inventory movement records are immutable; create a reversing movement instead';
end;
$$;

create or replace function public.prevent_inventory_stock_adjustment_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000',
    message = 'Inventory stock adjustment records are immutable';
end;
$$;

create or replace function public.prevent_inventory_stock_transfer_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000',
    message = 'Inventory stock transfer records are immutable';
end;
$$;

create or replace function public.guard_inventory_stock_transfer_update()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'Inventory stock transfer records cannot be deleted';
  end if;
  if (to_jsonb(new) - array['status','shipped_at','received_at','cancelled_at'])
     is distinct from (to_jsonb(old) - array['status','shipped_at','received_at','cancelled_at']) then
    raise exception using errcode = '55000', message = 'Inventory stock transfer details are immutable';
  end if;
  if not (
    (old.status = 'pending' and new.status in ('shipped','cancelled'))
    or (old.status = 'shipped' and new.status in ('received','cancelled'))
  ) then
    raise exception using errcode = '55000', message = 'Invalid inventory transfer status transition';
  end if;
  if new.status = 'shipped' and new.shipped_at is null then
    raise exception using errcode = '23514', message = 'A shipped transfer requires shipped_at';
  end if;
  if new.status = 'received' and (new.received_at is null or old.shipped_at is null) then
    raise exception using errcode = '23514', message = 'A received transfer must already be shipped';
  end if;
  if new.status = 'cancelled' and new.cancelled_at is null then
    raise exception using errcode = '23514', message = 'A cancelled transfer requires cancelled_at';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_pos_transaction_payment_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000',
    message = 'POS transaction payment allocations are immutable';
end;
$$;

create or replace function public.prevent_pos_transaction_refund_mutation()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
    and current_setting('app.allow_tenant_purge', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '55000', message = 'POS refund records are immutable';
end;
$$;

create or replace function public.delete_barbershop_after_verification(
  p_barbershop_id uuid,
  p_actor_user_id uuid,
  p_code_hash text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_verification public.barbershop_deletion_verifications;
  v_result text;
begin
  v_result := public.verify_barbershop_deletion_code(
    p_barbershop_id, p_actor_user_id, p_code_hash
  );

  if v_result <> 'OK' then
    return v_result;
  end if;

  select * into v_verification
  from public.barbershop_deletion_verifications
  where barbershop_id = p_barbershop_id
    and user_id = p_actor_user_id
    and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if not found then
    return 'CODE_INVALID_OR_EXPIRED';
  end if;

  update public.barbershop_deletion_verifications
  set consumed_at = now()
  where id = v_verification.id;

  -- This transaction-local capability is set only after the owner has
  -- passed password + email-code verification. It permits DELETE (never
  -- UPDATE) through append-only ledger guards during tenant teardown.
  perform set_config('app.allow_tenant_purge', 'on', true);

  delete from public.billing_documents
  where barbershop_id = p_barbershop_id;

  delete from public.client_plan_payments
  where barbershop_id = p_barbershop_id;

  delete from public.notification_queue
  where barbershop_id = p_barbershop_id;

  delete from public.subscriptions
  where barbershop_id = p_barbershop_id;

  update public.users
  set barbershop_id = null
  where barbershop_id = p_barbershop_id;

  delete from public.audit_logs
  where metadata ->> 'barbershop_id' = p_barbershop_id::text
     or (entity_type = 'barbershop' and entity_id = p_barbershop_id::text);

  delete from public.barbershops
  where id = p_barbershop_id
    and created_by = p_actor_user_id;

  if not found then
    raise exception 'BARBERSHOP_DELETE_FAILED';
  end if;

  return 'DELETED';
end;
$$;

revoke all on function public.delete_barbershop_after_verification(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.delete_barbershop_after_verification(uuid, uuid, text)
  to service_role;

commit;
