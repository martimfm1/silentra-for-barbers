-- Professional attribution on POS lines and idempotent commission source assignment.
begin;
alter table public.pos_transaction_items
  add column if not exists professional_id uuid references public.professionals(id) on delete set null;

CREATE OR REPLACE FUNCTION public.create_pos_transaction_atomic(p_barbershop_id uuid, p_location_id uuid, p_client_id uuid, p_appointment_id uuid, p_payment_method text, p_discount numeric, p_created_by uuid, p_items jsonb)
 RETURNS pos_transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_transaction public.pos_transactions;
  v_item jsonb;
  v_product public.inventory_products;
  v_service public.services;
  v_product_id uuid;
  v_service_id uuid;
  v_professional_id uuid;
  v_quantity numeric;
  v_unit_price numeric;
  v_expected_price numeric;
  v_description text;
  v_available numeric;
  v_subtotal numeric := 0;
  v_discount numeric := greatest(coalesce(p_discount,0),0);
  v_total numeric;
begin
  if p_payment_method not in ('cash','card','transfer','other','split') then raise exception using errcode = '22023', message = 'Invalid payment method'; end if;
  if p_created_by is null then raise exception using errcode = '22023', message = 'Created by is required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'At least one POS item is required';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.locations l where l.id = p_location_id and l.parent_barbershop_id = p_barbershop_id and l.active = true
  ) then raise exception using errcode = '42501', message = 'Location does not belong to this barbershop'; end if;
  if p_client_id is not null and not exists (
    select 1 from public.users u where u.id = p_client_id and u.barbershop_id = p_barbershop_id
  ) then raise exception using errcode = '42501', message = 'Client does not belong to this barbershop'; end if;
  if p_appointment_id is not null and not exists (
    select 1 from public.appointments a where a.id = p_appointment_id and a.barbershop_id = p_barbershop_id
  ) then raise exception using errcode = '42501', message = 'Appointment does not belong to this barbershop'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := nullif(v_item->>'productId','')::uuid;
    v_service_id := nullif(v_item->>'serviceId','')::uuid;
    v_professional_id := nullif(v_item->>'professionalId','')::uuid;
    if v_professional_id is not null and not exists (
      select 1 from public.professionals professional
      where professional.id = v_professional_id
        and professional.barbershop_id = p_barbershop_id
        and coalesce(professional.active, true) = true
    ) then
      raise exception using errcode = '42501', message = 'Professional does not belong to this barbershop or is inactive';
    end if;

    if v_professional_id is not null and p_location_id is not null and not exists (
      select 1 from public.professional_locations assignment
      where assignment.barbershop_id = p_barbershop_id
        and assignment.professional_id = v_professional_id
        and assignment.location_id = p_location_id
        and assignment.active = true
    ) then
      raise exception using errcode = '42501', message = 'Professional is not assigned to this sale location';
    end if;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description','')),200);
    if (v_product_id is null and v_service_id is null) or (v_product_id is not null and v_service_id is not null) then
      raise exception using errcode = '22023', message = 'Each POS item must reference exactly one product or service';
    end if;
    if v_quantity is null or v_quantity <= 0 or v_quantity > 100000 then raise exception using errcode = '22023', message = 'Invalid item quantity'; end if;
    if v_unit_price is null or v_unit_price < 0 then raise exception using errcode = '22023', message = 'Invalid item price'; end if;
    if v_description = '' then raise exception using errcode = '22023', message = 'Item description is required'; end if;

    if v_product_id is not null then
      select * into v_product from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id and active = true for update;
      if not found then raise exception using errcode = '42501', message = 'Product does not belong to this barbershop'; end if;
      if v_product.location_id is not null and v_product.location_id is distinct from p_location_id then
        raise exception using errcode = '42501', message = 'Product stock does not match the sale location';
      end if;
      v_expected_price := v_product.unit_price;
      if round(v_unit_price,2) <> round(v_expected_price,2) then raise exception using errcode = '22023', message = 'Product price changed; refresh the POS'; end if;
      if v_product.track_stock then
        select coalesce(sum((line->>'quantity')::numeric),0) into v_quantity
        from jsonb_array_elements(p_items) as submitted(line)
        where nullif(line->>'productId','')::uuid = v_product_id;
        v_available := v_product.stock_quantity-v_product.reserved_stock_quantity;
        if v_available < v_quantity then raise exception using errcode = 'P0001', message = format('Insufficient available stock for product %s',v_product.name); end if;
        v_quantity := (v_item->>'quantity')::numeric;
      end if;
    else
      select s.* into v_service from public.services s where s.id = v_service_id and s.barbershop_id = p_barbershop_id;
      if not found then raise exception using errcode = '42501', message = 'Service does not belong to this barbershop'; end if;
      v_expected_price := v_service.price;
      if round(v_unit_price,2) <> round(v_expected_price,2) then raise exception using errcode = '22023', message = 'Service price changed; refresh the POS'; end if;
    end if;
    v_subtotal := v_subtotal+round(v_quantity*v_expected_price,2);
  end loop;

  v_subtotal := round(v_subtotal,2);
  v_discount := least(v_discount,v_subtotal);
  v_total := round(v_subtotal-v_discount,2);
  insert into public.pos_transactions (
    barbershop_id,location_id,client_id,appointment_id,subtotal,discount,total,payment_method,status,created_by
  ) values (p_barbershop_id,p_location_id,p_client_id,p_appointment_id,v_subtotal,v_discount,v_total,p_payment_method,'completed',p_created_by)
  returning * into v_transaction;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := nullif(v_item->>'productId','')::uuid;
    v_service_id := nullif(v_item->>'serviceId','')::uuid;
    v_professional_id := nullif(v_item->>'professionalId','')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_price := (v_item->>'unitPrice')::numeric;
    v_description := left(trim(coalesce(v_item->>'description','')),200);
    insert into public.pos_transaction_items (transaction_id,product_id,service_id,professional_id,description,quantity,unit_price)
    values (v_transaction.id,v_product_id,v_service_id,v_professional_id,v_description,v_quantity,v_unit_price);
    if v_product_id is not null then
      select * into v_product from public.inventory_products
      where id = v_product_id and barbershop_id = p_barbershop_id for update;
      if v_product.track_stock then
        update public.inventory_products set stock_quantity = stock_quantity-v_quantity, updated_at = now()
        where id = v_product_id and barbershop_id = p_barbershop_id;
        insert into public.inventory_movements (product_id,barbershop_id,location_id,quantity,reason,reference_id,created_by)
        values (v_product_id,p_barbershop_id,v_product.location_id,-v_quantity,'sale',v_transaction.id,p_created_by);
      end if;
    end if;
  end loop;
  return v_transaction;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_pos_transaction_with_cash_session_and_payments_atomic(p_barbershop_id uuid, p_location_id uuid, p_client_id uuid, p_appointment_id uuid, p_payment_method text, p_discount numeric, p_created_by uuid, p_items jsonb, p_cash_session_id uuid, p_idempotency_key uuid, p_payment_allocations jsonb)
 RETURNS pos_transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_session public.pos_cash_sessions;
  v_transaction public.pos_transactions;
  v_allocation jsonb;
  v_method text;
  v_amount numeric;
  v_total_allocated numeric(12,2) := 0;
  v_cash_amount numeric(12,2) := 0;
  v_request_fingerprint text;
  v_canonical_payments jsonb;
  v_seen_methods text[] := array[]::text[];
begin
  if p_cash_session_id is null or p_idempotency_key is null
    or p_barbershop_id is null or p_created_by is null then
    raise exception using errcode = '22023', message = 'An open cash session and idempotency key are required';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception using errcode = '22023', message = 'A sale must contain between 1 and 100 items';
  end if;

  -- Serialize the same tenant/key pair even when concurrent retries target
  -- different cash sessions; the second request then reads the committed row.
  perform pg_advisory_xact_lock(
    hashtextextended(p_barbershop_id::text || ':' || p_idempotency_key::text, 0)
  );

  if p_payment_method = 'split' then
    if jsonb_typeof(p_payment_allocations) is distinct from 'array'
      or jsonb_array_length(p_payment_allocations) < 2
      or jsonb_array_length(p_payment_allocations) > 4 then
      raise exception using errcode = '22023', message = 'Split tender requires between two and four payment allocations';
    end if;
    for v_allocation in select value from jsonb_array_elements(p_payment_allocations) loop
      if jsonb_typeof(v_allocation) is distinct from 'object'
        or exists (
          select 1 from jsonb_object_keys(v_allocation) as allocation_key(key)
          where key not in ('method', 'amount')
        ) then
        raise exception using errcode = '22023', message = 'Split payment allocation contains unsupported fields';
      end if;
      v_method := v_allocation->>'method';
      if v_method is null or v_method not in ('cash', 'card', 'transfer', 'other') then
        raise exception using errcode = '22023', message = 'Split payment method is invalid';
      end if;
      if v_method = any(v_seen_methods) then
        raise exception using errcode = '22023', message = 'Split payment methods must be distinct';
      end if;
      if jsonb_typeof(v_allocation->'amount') is distinct from 'number' then
        raise exception using errcode = '22023', message = 'Split payment amount must be a JSON number';
      end if;
      v_amount := (v_allocation->>'amount')::numeric;
      if v_amount <= 0 or v_amount >= 10000000000 or v_amount <> round(v_amount, 2) then
        raise exception using errcode = '22023', message = 'Split payment amount must be positive and have at most two decimal places';
      end if;
      v_seen_methods := array_append(v_seen_methods, v_method);
      v_total_allocated := v_total_allocated + v_amount;
      if v_method = 'cash' then v_cash_amount := v_cash_amount + v_amount; end if;
    end loop;
    select jsonb_agg(
      jsonb_build_object('method', allocation->>'method', 'amount', (allocation->>'amount')::numeric)
      order by allocation->>'method'
    )
    into v_canonical_payments
    from jsonb_array_elements(p_payment_allocations) as submitted(allocation);
  else
    if p_payment_method not in ('cash', 'card', 'transfer', 'other')
      or p_payment_allocations is not null then
      raise exception using errcode = '22023', message = 'Invalid POS payment details';
    end if;
    v_canonical_payments := jsonb_build_array(jsonb_build_object('method', p_payment_method));
  end if;

  select md5(jsonb_build_object(
    'location_id', p_location_id,
    'client_id', p_client_id,
    'appointment_id', p_appointment_id,
    'payment_method', p_payment_method,
    'payment_allocations', v_canonical_payments,
    'created_by', p_created_by,
    'discount', round(greatest(coalesce(p_discount, 0), 0), 2),
    'items', coalesce((
      select jsonb_agg(
        (
          jsonb_build_object(
            'product_id', nullif(submitted.item->>'productId', '')::uuid,
            'service_id', nullif(submitted.item->>'serviceId', '')::uuid,
            'description', left(trim(coalesce(submitted.item->>'description', '')), 200),
            'quantity', (submitted.item->>'quantity')::numeric,
            'unit_price', (submitted.item->>'unitPrice')::numeric
          )
          || case
            when nullif(submitted.item->>'professionalId', '') is null then '{}'::jsonb
            else jsonb_build_object(
              'professional_id', nullif(submitted.item->>'professionalId', '')::uuid
            )
          end
        )
        order by
          coalesce(nullif(submitted.item->>'productId', '')::uuid::text, ''),
          coalesce(nullif(submitted.item->>'serviceId', '')::uuid::text, ''),
          left(trim(coalesce(submitted.item->>'description', '')), 200),
          (submitted.item->>'quantity')::numeric,
          (submitted.item->>'unitPrice')::numeric,
          coalesce(nullif(submitted.item->>'professionalId', '')::uuid::text, '')
      )
      from jsonb_array_elements(p_items) as submitted(item)
    ), '[]'::jsonb)
  )::text) into v_request_fingerprint;

  select * into v_transaction from public.pos_transactions
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session, sale payload or payment allocation';
    end if;
    return v_transaction;
  end if;

  select * into v_session from public.pos_cash_sessions
  where id = p_cash_session_id and barbershop_id = p_barbershop_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Cash session does not belong to this barbershop';
  end if;
  if v_session.status <> 'open' then
    raise exception using errcode = '55000', message = 'Cash session is already closed';
  end if;
  if v_session.location_id is distinct from p_location_id then
    raise exception using errcode = '42501', message = 'Cash session location does not match the sale location';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) as submitted(item)
    join public.inventory_products product
      on product.id = nullif(submitted.item->>'productId', '')::uuid
    where product.barbershop_id = p_barbershop_id
      and product.location_id is not null
      and product.location_id is distinct from p_location_id
  ) then
    raise exception using errcode = '42501', message = 'Product stock belongs to a different location';
  end if;

  select * into v_transaction from public.pos_transactions
  where barbershop_id = p_barbershop_id and idempotency_key = p_idempotency_key;
  if found then
    if v_transaction.cash_session_id is distinct from p_cash_session_id
      or v_transaction.idempotency_fingerprint is distinct from v_request_fingerprint then
      raise exception using errcode = '22023', message = 'Idempotency key was already used for a different cash session, sale payload or payment allocation';
    end if;
    return v_transaction;
  end if;

  v_transaction := public.create_pos_transaction_atomic(
    p_barbershop_id, p_location_id, p_client_id, p_appointment_id,
    p_payment_method, p_discount, p_created_by, p_items
  );

  if p_payment_method = 'split' then
    if v_transaction.total <= 0 or v_total_allocated <> v_transaction.total then
      raise exception using errcode = '22023', message = 'Split payment allocations must exactly match the sale total';
    end if;
    for v_allocation in select value from jsonb_array_elements(p_payment_allocations) loop
      insert into public.pos_transaction_payments (
        barbershop_id, transaction_id, payment_method, amount, created_by
      ) values (
        p_barbershop_id, v_transaction.id, v_allocation->>'method',
        (v_allocation->>'amount')::numeric, p_created_by
      );
    end loop;
  else
    insert into public.pos_transaction_payments (
      barbershop_id, transaction_id, payment_method, amount, created_by
    ) values (
      p_barbershop_id, v_transaction.id, p_payment_method, v_transaction.total, p_created_by
    );
    if p_payment_method = 'cash' then v_cash_amount := v_transaction.total; end if;
  end if;

  update public.pos_transactions
  set cash_session_id = p_cash_session_id,
      idempotency_key = p_idempotency_key,
      idempotency_fingerprint = v_request_fingerprint
  where id = v_transaction.id returning * into v_transaction;

  if v_cash_amount > 0 then
    insert into public.pos_cash_movements (
      barbershop_id, cash_session_id, movement_type, amount,
      pos_transaction_id, created_by, idempotency_key
    ) values (
      p_barbershop_id, p_cash_session_id, 'cash_sale', v_cash_amount,
      v_transaction.id, p_created_by, p_idempotency_key
    );
  end if;
  return v_transaction;
end;
$function$;

create or replace function public.prevent_commission_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception using errcode = '55000', message = 'COMMISSION_AUDIT_LOG_APPEND_ONLY';
end;
$function$;
drop trigger if exists commission_audit_events_append_only on public.commission_audit_events;
create trigger commission_audit_events_append_only
before update or delete on public.commission_audit_events
for each row execute function public.prevent_commission_audit_mutation();
revoke all on function public.prevent_commission_audit_mutation() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
