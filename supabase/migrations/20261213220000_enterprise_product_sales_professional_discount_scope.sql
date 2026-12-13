begin;

-- Correct the professional-scoped overload so discounts are allocated across all sale lines before filtering to a professional.
-- Keep the four-argument signature for existing internal callers; Enterprise dashboards use the scoped overload.
create index if not exists pos_transactions_enterprise_product_sales_idx
  on public.pos_transactions (barbershop_id, status, created_at)
  include (location_id, subtotal, discount);

create index if not exists pos_transaction_items_transaction_product_idx
  on public.pos_transaction_items (transaction_id, product_id)
  include (quantity, total, description);

create or replace function public.get_enterprise_product_sales_metrics(
  p_barbershop_id uuid,
  p_location_ids uuid[],
  p_from date,
  p_to date,
  p_professional_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_location_count integer;
  v_invalid_location_count integer;
  v_invalid_professional boolean;
  v_result jsonb;
begin
  if p_barbershop_id is null or p_from is null or p_to is null
    or p_to < p_from or p_to - p_from > 365 then
    raise exception using errcode = '22023', message = 'ENTERPRISE_PRODUCT_REPORT_INVALID_RANGE';
  end if;

  if p_professional_id is not null then
    select not exists (
      select 1 from public.professionals professional
      where professional.id = p_professional_id
        and professional.barbershop_id = p_barbershop_id
    ) into v_invalid_professional;
    if v_invalid_professional then
      raise exception using errcode = '42501', message = 'ENTERPRISE_PRODUCT_REPORT_INVALID_PROFESSIONAL_SCOPE';
    end if;
  end if;

  select count(*)::integer into v_location_count
  from public.locations location
  where location.parent_barbershop_id = p_barbershop_id and location.active = true;

  if coalesce(cardinality(p_location_ids), 0) = 0 then
    if v_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_PRODUCT_REPORT_LOCATION_SCOPE_REQUIRED';
    end if;
  else
    select count(*)::integer into v_invalid_location_count
    from unnest(p_location_ids) requested(location_id)
    left join public.locations location
      on location.id = requested.location_id
      and location.parent_barbershop_id = p_barbershop_id
      and location.active = true
    where location.id is null;

    if v_invalid_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_PRODUCT_REPORT_INVALID_LOCATION_SCOPE';
    end if;
  end if;

  with scoped_transactions as (
    select
      transaction.id,
      transaction.location_id,
      coalesce(location.name, 'Sem localização atribuída') as location_name,
      coalesce(location.timezone, 'Europe/Lisbon') as timezone,
      round(coalesce(transaction.subtotal, 0) * 100)::bigint as subtotal_cents,
      round(coalesce(transaction.discount, 0) * 100)::bigint as discount_cents
    from public.pos_transactions transaction
    left join public.locations location
      on location.id = transaction.location_id
      and location.parent_barbershop_id = p_barbershop_id
    where transaction.barbershop_id = p_barbershop_id
      and transaction.status in ('completed', 'refunded')
      and transaction.created_at >= ((p_from::timestamp at time zone 'UTC') - interval '1 day')
      and transaction.created_at < (((p_to + 1)::timestamp at time zone 'UTC') + interval '1 day')
      and (
        (coalesce(cardinality(p_location_ids), 0) > 0
          and transaction.location_id = any(p_location_ids))
        or (coalesce(cardinality(p_location_ids), 0) = 0
          and transaction.location_id is null)
      )
      and (transaction.created_at at time zone coalesce(location.timezone, 'Europe/Lisbon'))::date
        between p_from and p_to
  ),
  sale_lines as (
    select
      item.id as item_id,
      item.transaction_id,
      transaction.location_id,
      transaction.location_name,
      item.product_id,
      item.professional_id,
      coalesce(product.name, item.description, 'Produto removido') as product_name,
      item.quantity::numeric as quantity_sold,
      round(item.total * 100)::bigint as gross_line_cents,
      coalesce(
        sum(round(item.total * 100)::bigint) over (
          partition by item.transaction_id
          order by item.id
          rows between unbounded preceding and 1 preceding
        ),
        0
      )::bigint as gross_before_cents,
      transaction.subtotal_cents,
      transaction.discount_cents
    from scoped_transactions transaction
    join public.pos_transaction_items item
      on item.transaction_id = transaction.id
    left join public.inventory_products product
      on product.id = item.product_id
      and product.barbershop_id = p_barbershop_id
  ),
  discounted_lines as (
    select
      line.*,
      case when line.subtotal_cents > 0 then
        round(line.discount_cents::numeric * line.gross_before_cents / line.subtotal_cents, 0)::bigint
      else 0 end as discount_before_cents,
      case when line.subtotal_cents > 0 then
        round(line.discount_cents::numeric * (line.gross_before_cents + line.gross_line_cents) / line.subtotal_cents, 0)::bigint
      else 0 end as discount_after_cents
    from sale_lines line
  ),
  returned_lines as (
    select
      refund_item.transaction_item_id,
      sum(refund_item.quantity)::numeric as quantity_returned,
      round(sum(refund_item.amount) * 100)::bigint as refund_cents
    from public.pos_transaction_refund_items refund_item
    join public.pos_transaction_refunds refund
      on refund.id = refund_item.refund_id
      and refund.barbershop_id = refund_item.barbershop_id
    join sale_lines line
      on line.item_id = refund_item.transaction_item_id
    where refund.barbershop_id = p_barbershop_id
      and refund.status = 'completed'
    group by refund_item.transaction_item_id
  ),
  product_lines as (
    select
      line.location_id,
      line.location_name,
      line.product_id,
      line.product_name,
      line.quantity_sold,
      coalesce(returned.quantity_returned, 0)::numeric as quantity_returned,
      line.gross_line_cents,
      (line.discount_after_cents - line.discount_before_cents)::bigint as discount_cents,
      greatest(0, line.gross_line_cents - (line.discount_after_cents - line.discount_before_cents)
        - coalesce(returned.refund_cents, 0))::bigint as net_revenue_cents,
      coalesce(returned.refund_cents, 0)::bigint as refund_cents
    from discounted_lines line
    join public.inventory_products product
      on product.id = line.product_id
      and product.barbershop_id = p_barbershop_id
    left join returned_lines returned on returned.transaction_item_id = line.item_id
    where line.product_id is not null
      and (p_professional_id is null or line.professional_id = p_professional_id)
  ),
  products as (
    select
      location_id,
      location_name,
      product_id,
      product_name as name,
      sum(quantity_sold)::numeric as quantity_sold,
      sum(quantity_returned)::numeric as quantity_returned,
      sum(gross_line_cents)::bigint as gross_revenue_cents,
      sum(discount_cents)::bigint as discount_cents,
      sum(refund_cents)::bigint as refund_cents,
      sum(net_revenue_cents)::bigint as net_revenue_cents
    from product_lines
    group by location_id, location_name, product_id, product_name
  ),
  totals as (
    select
      coalesce(sum(gross_revenue_cents), 0)::bigint as gross_revenue_cents,
      coalesce(sum(discount_cents), 0)::bigint as discount_cents,
      coalesce(sum(refund_cents), 0)::bigint as refund_cents,
      coalesce(sum(net_revenue_cents), 0)::bigint as net_revenue_cents,
      coalesce(sum(quantity_sold), 0)::numeric as quantity_sold,
      coalesce(sum(quantity_returned), 0)::numeric as quantity_returned
    from products
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'totals', jsonb_build_object(
      'quantitySold', totals.quantity_sold,
      'quantityReturned', totals.quantity_returned,
      'netQuantitySold', totals.quantity_sold - totals.quantity_returned,
      'grossRevenue', totals.gross_revenue_cents / 100.0,
      'discounts', totals.discount_cents / 100.0,
      'refunds', totals.refund_cents / 100.0,
      'netRevenue', totals.net_revenue_cents / 100.0
    ),
    'products', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'locationId', products.location_id,
          'locationName', products.location_name,
          'productId', products.product_id,
          'name', products.name,
          'quantitySold', products.quantity_sold,
          'quantityReturned', products.quantity_returned,
          'netQuantitySold', products.quantity_sold - products.quantity_returned,
          'grossRevenue', products.gross_revenue_cents / 100.0,
          'discounts', products.discount_cents / 100.0,
          'refunds', products.refund_cents / 100.0,
          'netRevenue', products.net_revenue_cents / 100.0
        )
        order by products.net_revenue_cents desc
      )
      from products
    ), '[]'::jsonb)
  )
  into v_result
  from totals;

  return coalesce(v_result, '{}'::jsonb);
end;
$function$;

revoke all on function public.get_enterprise_product_sales_metrics(uuid, uuid[], date, date, uuid)
  from public, anon, authenticated;
grant execute on function public.get_enterprise_product_sales_metrics(uuid, uuid[], date, date, uuid)
  to service_role;

comment on function public.get_enterprise_product_sales_metrics(uuid, uuid[], date, date, uuid) is
  'Tenant- and location-scoped POS product sales, net of allocated transaction discounts and audited item refunds. Optional professional scope is validated against the tenant. Service-role execution only.';

notify pgrst, 'reload schema';
commit;
