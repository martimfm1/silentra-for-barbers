-- Read-only, tenant-scoped cash-session reconciliation for POS audit history.
-- Includes original tender allocations, item refunds and full transaction reversals.

create index if not exists pos_transactions_cash_session_audit_idx
  on public.pos_transactions (barbershop_id, cash_session_id, created_at desc);

create index if not exists pos_transactions_reversal_cash_session_audit_idx
  on public.pos_transactions (barbershop_id, reversal_cash_session_id)
  where reversal_idempotency_key is not null;

create index if not exists pos_transaction_refunds_cash_session_audit_idx
  on public.pos_transaction_refunds (barbershop_id, cash_session_id, created_at desc);

create or replace function public.get_pos_cash_session_reconciliation(
  p_barbershop_id uuid,
  p_cash_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_session public.pos_cash_sessions;
  v_cash jsonb;
  v_sales_by_method jsonb := '{}'::jsonb;
  v_refunds_by_method jsonb := '{}'::jsonb;
  v_sales_total numeric(12,2) := 0;
  v_sales_allocation_total numeric(12,2) := 0;
  v_refunds_total numeric(12,2) := 0;
  v_full_reversal_total numeric(12,2) := 0;
  v_refunds_payment_total numeric(12,2) := 0;
  v_sales_count bigint := 0;
  v_item_refund_count bigint := 0;
  v_reversal_count bigint := 0;
  v_movements jsonb := '[]'::jsonb;
begin
  if p_barbershop_id is null or p_cash_session_id is null then
    raise exception using errcode = '22023',
      message = 'A barbershop and cash session are required';
  end if;

  select *
  into v_session
  from public.pos_cash_sessions
  where id = p_cash_session_id
    and barbershop_id = p_barbershop_id;

  if not found then
    raise exception using errcode = '42501',
      message = 'Cash session does not belong to this barbershop';
  end if;

  if v_session.status <> 'closed' then
    raise exception using errcode = '55000',
      message = 'Only closed cash sessions can be reconciled';
  end if;

  select to_jsonb(summary)
  into v_cash
  from public.get_pos_cash_session_summary(
    p_barbershop_id,
    p_cash_session_id
  ) summary;

  if v_cash is null then
    raise exception using errcode = '55000',
      message = 'Cash session summary is unavailable';
  end if;

  select
    count(*),
    coalesce(sum(transaction_row.total), 0)::numeric(12,2)
  into v_sales_count, v_sales_total
  from public.pos_transactions transaction_row
  where transaction_row.barbershop_id = p_barbershop_id
    and transaction_row.cash_session_id = p_cash_session_id;

  select coalesce(sum(payment_row.amount), 0)::numeric(12,2)
  into v_sales_allocation_total
  from public.pos_transactions transaction_row
  join public.pos_transaction_payments payment_row
    on payment_row.barbershop_id = transaction_row.barbershop_id
   and payment_row.transaction_id = transaction_row.id
  where transaction_row.barbershop_id = p_barbershop_id
    and transaction_row.cash_session_id = p_cash_session_id;

  select coalesce(jsonb_object_agg(tender.payment_method, tender.amount), '{}'::jsonb)
  into v_sales_by_method
  from (
    select
      payment_row.payment_method,
      round(sum(payment_row.amount), 2)::numeric(12,2) as amount
    from public.pos_transactions transaction_row
    join public.pos_transaction_payments payment_row
      on payment_row.barbershop_id = transaction_row.barbershop_id
     and payment_row.transaction_id = transaction_row.id
    where transaction_row.barbershop_id = p_barbershop_id
      and transaction_row.cash_session_id = p_cash_session_id
    group by payment_row.payment_method
  ) tender;

  select count(*), coalesce(sum(refund_row.refund_total), 0)::numeric(12,2)
  into v_item_refund_count, v_refunds_total
  from public.pos_transaction_refunds refund_row
  where refund_row.barbershop_id = p_barbershop_id
    and refund_row.cash_session_id = p_cash_session_id;

  select
    count(*),
    coalesce(sum(transaction_row.total), 0)::numeric(12,2)
  into v_reversal_count, v_full_reversal_total
  from public.pos_transactions transaction_row
  where transaction_row.barbershop_id = p_barbershop_id
    and transaction_row.reversal_cash_session_id = p_cash_session_id
    and transaction_row.reversal_idempotency_key is not null;

  v_refunds_total := v_refunds_total + v_full_reversal_total;

  select coalesce(jsonb_object_agg(tender.payment_method, tender.amount), '{}'::jsonb)
  into v_refunds_by_method
  from (
    select
      refund_tender.payment_method,
      round(sum(refund_tender.amount), 2)::numeric(12,2) as amount
    from (
      select
        refund_payment.payment_method,
        refund_payment.amount
      from public.pos_transaction_refunds refund_row
      join public.pos_transaction_refund_payments refund_payment
        on refund_payment.barbershop_id = refund_row.barbershop_id
       and refund_payment.refund_id = refund_row.id
       and refund_payment.transaction_id = refund_row.transaction_id
      where refund_row.barbershop_id = p_barbershop_id
        and refund_row.cash_session_id = p_cash_session_id

      union all

      select
        original_payment.payment_method,
        original_payment.amount
      from public.pos_transactions transaction_row
      join public.pos_transaction_payments original_payment
        on original_payment.barbershop_id = transaction_row.barbershop_id
       and original_payment.transaction_id = transaction_row.id
      where transaction_row.barbershop_id = p_barbershop_id
        and transaction_row.reversal_cash_session_id = p_cash_session_id
        and transaction_row.reversal_idempotency_key is not null
    ) refund_tender
    group by refund_tender.payment_method
  ) tender;

  select coalesce(sum(tender_amount.value::numeric), 0)::numeric(12,2)
  into v_refunds_payment_total
  from jsonb_each_text(v_refunds_by_method) tender_amount;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', movement.id,
        'movement_type', movement.movement_type,
        'amount', movement.amount,
        'reason', movement.reason,
        'pos_transaction_id', movement.pos_transaction_id,
        'created_at', movement.created_at
      )
      order by movement.created_at desc, movement.id desc
    ),
    '[]'::jsonb
  )
  into v_movements
  from (
    select
      id,
      movement_type,
      amount,
      reason,
      pos_transaction_id,
      created_at
    from public.pos_cash_movements
    where barbershop_id = p_barbershop_id
      and cash_session_id = p_cash_session_id
    order by created_at desc, id desc
    limit 100
  ) movement;

  return jsonb_build_object(
    'session', jsonb_build_object(
      'id', v_session.id,
      'location_id', v_session.location_id,
      'register_key', v_session.register_key,
      'opening_float', v_session.opening_float,
      'opened_at', v_session.opened_at,
      'closed_at', v_session.closed_at,
      'expected_cash', v_session.expected_cash,
      'counted_cash', v_session.counted_cash,
      'variance', v_session.variance,
      'closing_note', v_session.closing_note
    ),
    'cash', v_cash,
    'sales', jsonb_build_object(
      'total', v_sales_total,
      'allocationTotal', v_sales_allocation_total,
      'allocationVariance', round(v_sales_total - v_sales_allocation_total, 2),
      'cashTenderVariance',
        round(
          coalesce((v_sales_by_method->>'cash')::numeric, 0)
          - coalesce((v_cash->>'cash_sales')::numeric, 0),
          2
        ),
      'count', v_sales_count,
      'byMethod', v_sales_by_method
    ),
    'refunds', jsonb_build_object(
      'total', v_refunds_total,
      'count', v_item_refund_count + v_reversal_count,
      'itemRefundCount', v_item_refund_count,
      'reversalCount', v_reversal_count,
      'byMethod', v_refunds_by_method,
      'paymentAllocationVariance',
        round(v_refunds_total - v_refunds_payment_total, 2),
      'cashTenderVariance',
        round(
          coalesce((v_refunds_by_method->>'cash')::numeric, 0)
          - coalesce((v_cash->>'cash_refunds')::numeric, 0),
          2
        )
    ),
    'movements', v_movements,
    'movementsTruncated',
      coalesce((v_cash->>'movement_count')::bigint, 0) > jsonb_array_length(v_movements)
  );
end;
$function$;

revoke all on function public.get_pos_cash_session_reconciliation(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_pos_cash_session_reconciliation(uuid, uuid)
  to service_role;
