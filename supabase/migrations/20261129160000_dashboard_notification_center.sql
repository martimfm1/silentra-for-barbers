begin;

create table if not exists public.dashboard_notifications (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in (
    'appointment.created',
    'appointment.cancelled',
    'appointment.rescheduled',
    'review.received',
    'payment.received',
    'payment.refunded',
    'payment.voided',
    'payment.updated',
    'subscription.updated'
  )),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists dashboard_notifications_recipient_created_idx
  on public.dashboard_notifications (recipient_user_id, created_at desc);

create index if not exists dashboard_notifications_unread_idx
  on public.dashboard_notifications (recipient_user_id, created_at desc)
  where read_at is null;

alter table public.dashboard_notifications enable row level security;

drop policy if exists dashboard_notifications_select_own
  on public.dashboard_notifications;
create policy dashboard_notifications_select_own
  on public.dashboard_notifications
  for select
  to authenticated
  using (
    recipient_user_id = (select auth.uid())
    and exists (
      select 1
      from public.users as profile
      where profile.id = (select auth.uid())
        and profile.barbershop_id = dashboard_notifications.barbershop_id
        and profile.role <> 'client'
    )
  );

drop policy if exists dashboard_notifications_update_own
  on public.dashboard_notifications;
create policy dashboard_notifications_update_own
  on public.dashboard_notifications
  for update
  to authenticated
  using (
    recipient_user_id = (select auth.uid())
    and exists (
      select 1
      from public.users as profile
      where profile.id = (select auth.uid())
        and profile.barbershop_id = dashboard_notifications.barbershop_id
        and profile.role <> 'client'
    )
  )
  with check (
    recipient_user_id = (select auth.uid())
    and exists (
      select 1
      from public.users as profile
      where profile.id = (select auth.uid())
        and profile.barbershop_id = dashboard_notifications.barbershop_id
        and profile.role <> 'client'
    )
  );

revoke all on public.dashboard_notifications from public, anon, authenticated, service_role;
grant select on public.dashboard_notifications to authenticated;
grant update (read_at) on public.dashboard_notifications to authenticated;

-- Broadcast only an opaque notification invalidation to the recipient's
-- private user channel. Clients never receive INSERT permission.
drop policy if exists dashboard_notifications_realtime_read
  on realtime.messages;
create policy dashboard_notifications_realtime_read
  on realtime.messages
  for select
  to authenticated
  using (
    case
      when extension = 'broadcast'
        and realtime.topic() ~
          '^user:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:notifications$'
      then split_part(realtime.topic(), ':', 2)::uuid = (select auth.uid())
      else false
    end
  );

create or replace function private.broadcast_dashboard_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object(
        'notificationId', new.id,
        'type', new.type,
        'entityId', new.entity_id,
        'createdAt', new.created_at,
        'readAt', new.read_at
      ),
      event => case when tg_op = 'INSERT' then 'notification.created' else 'notification.read' end,
      topic => 'user:' || new.recipient_user_id::text || ':notifications',
      private => true
    );
  exception
    when others then
      raise warning
        'Dashboard notification Realtime broadcast failed (SQLSTATE %)',
        sqlstate;
  end;

  return null;
end;
$function$;

revoke all on function private.broadcast_dashboard_notification()
  from public, anon, authenticated, service_role;

drop trigger if exists dashboard_notifications_broadcast
  on public.dashboard_notifications;
create trigger dashboard_notifications_broadcast
after insert or update of read_at on public.dashboard_notifications
for each row
execute function private.broadcast_dashboard_notification();

-- Evaluate a target recipient's current tenant permissions. This mirrors
-- private.has_barbershop_permission without relying on auth.uid(), because
-- trusted database triggers fan out notifications to multiple staff users.
create or replace function private.user_has_barbershop_permission(
  p_user_id uuid,
  p_barbershop_id uuid,
  p_permission_keys text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1
      from public.users as actor
      where actor.id = p_user_id
        and actor.barbershop_id = p_barbershop_id
        and pg_catalog.lower(coalesce(actor.role, '')) = 'owner'
    )
    or exists (
      select 1
      from public.users as actor
      join public.barbershop_member_permissions as permissions
        on permissions.user_id = actor.id
       and permissions.barbershop_id = actor.barbershop_id
      where actor.id = p_user_id
        and actor.barbershop_id = p_barbershop_id
        and pg_catalog.lower(coalesce(actor.role, '')) in (
          'admin', 'manager', 'barber', 'receptionist', 'staff'
        )
        and exists (
          select 1
          from pg_catalog.unnest(
            coalesce(p_permission_keys, array[]::text[])
          ) as requested(permission_key)
          where permissions.permissions ->> requested.permission_key = 'true'
        )
    )
    or exists (
      select 1
      from public.users as actor
      where actor.id = p_user_id
        and actor.barbershop_id = p_barbershop_id
        and pg_catalog.lower(coalesce(actor.role, '')) in (
          'admin', 'manager', 'barber', 'receptionist', 'staff'
        )
        and not exists (
          select 1
          from public.barbershop_member_permissions as permissions
          where permissions.user_id = actor.id
            and permissions.barbershop_id = actor.barbershop_id
        )
        and exists (
          select 1
          from public.staff_permissions as legacy
          where legacy.user_id = actor.id
            and legacy.barbershop_id = actor.barbershop_id
            and legacy.permission = any(
              coalesce(p_permission_keys, array[]::text[])
            )
            and legacy.allowed = true
        )
    );
$function$;

revoke all on function private.user_has_barbershop_permission(uuid, uuid, text[])
  from public, anon, authenticated, service_role;

-- RLS re-checks the recipient's current permission when reading history, so
-- revoking a staff permission also revokes access to older notifications.
create or replace function private.can_read_dashboard_notification(
  p_barbershop_id uuid,
  p_type text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when (select auth.uid()) is null or p_barbershop_id is null then false
    when p_type like 'appointment.%' then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['agenda', 'appointments']::text[]
      )
    when p_type = 'review.received' then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['clients']::text[]
      )
    when p_type in ('payment.received', 'payment.refunded', 'payment.voided') then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['pos']::text[]
      )
    when p_type in ('payment.updated', 'subscription.updated') then
      private.user_has_barbershop_permission(
        (select auth.uid()),
        p_barbershop_id,
        array['billing']::text[]
      )
    else false
  end;
$function$;

revoke all on function private.can_read_dashboard_notification(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.can_read_dashboard_notification(uuid, text)
  to authenticated;

drop policy if exists dashboard_notifications_select_own
  on public.dashboard_notifications;
create policy dashboard_notifications_select_own
  on public.dashboard_notifications
  for select
  to authenticated
  using (
    recipient_user_id = (select auth.uid())
    and private.can_read_dashboard_notification(barbershop_id, type)
  );

drop policy if exists dashboard_notifications_update_own
  on public.dashboard_notifications;
create policy dashboard_notifications_update_own
  on public.dashboard_notifications
  for update
  to authenticated
  using (
    recipient_user_id = (select auth.uid())
    and private.can_read_dashboard_notification(barbershop_id, type)
  )
  with check (
    recipient_user_id = (select auth.uid())
    and private.can_read_dashboard_notification(barbershop_id, type)
  );

-- Appointment events are persisted independently of Realtime delivery.
create or replace function private.create_appointment_dashboard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type text;
  v_metadata jsonb;
  v_notify_payment boolean := false;
begin
  if tg_op = 'INSERT' then
    v_notify_payment := new.payment_status = 'awaiting_review';
  elsif tg_op = 'UPDATE' then
    v_notify_payment :=
      old.payment_status is distinct from new.payment_status
      and new.payment_status is not null;
  end if;

  if v_notify_payment then
    insert into public.dashboard_notifications (
      barbershop_id, recipient_user_id, type, entity_id, metadata
    )
    select
      new.barbershop_id,
      profile.id,
      'payment.updated',
      new.id,
      pg_catalog.jsonb_build_object(
        'paymentStatus', new.payment_status,
        'paymentAmount', new.payment_amount
      )
    from public.users as profile
    where profile.barbershop_id = new.barbershop_id
      and private.user_has_barbershop_permission(
        profile.id,
        new.barbershop_id,
        array['billing']::text[]
      );
  end if;

  if tg_op = 'INSERT' then
    v_type := 'appointment.created';
  elsif new.status is distinct from old.status
    and pg_catalog.lower(new.status::text) in ('cancelled', 'canceled') then
    v_type := 'appointment.cancelled';
  elsif new.date_hour is distinct from old.date_hour then
    v_type := 'appointment.rescheduled';
  else
    v_type := null;
  end if;

  if v_type is null then
    return new;
  end if;

  v_metadata := pg_catalog.jsonb_build_object(
    'dateHour', new.date_hour,
    'status', new.status::text
  );

  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    new.barbershop_id,
    profile.id,
    v_type,
    new.id,
    v_metadata
  from public.users as profile
  where profile.barbershop_id = new.barbershop_id
    and private.user_has_barbershop_permission(
      profile.id,
      new.barbershop_id,
      array['agenda', 'appointments']::text[]
    );

  return new;
end;
$function$;

revoke all on function private.create_appointment_dashboard_notifications()
  from public, anon, authenticated, service_role;

drop trigger if exists appointments_dashboard_notifications
  on public.appointments;
create trigger appointments_dashboard_notifications
after insert or update of status, date_hour, payment_status, payment_expires_at
on public.appointments
for each row
execute function private.create_appointment_dashboard_notifications();

-- Reviews are visible to the shop's management and staff with client access.
create or replace function private.create_review_dashboard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    new.barbershop_id,
    profile.id,
    'review.received',
    new.id,
    pg_catalog.jsonb_build_object('rating', new.rating)
  from public.users as profile
  where profile.barbershop_id = new.barbershop_id
    and private.user_has_barbershop_permission(
      profile.id,
      new.barbershop_id,
      array['clients']::text[]
    );

  return new;
end;
$function$;

revoke all on function private.create_review_dashboard_notifications()
  from public, anon, authenticated, service_role;

drop trigger if exists reviews_dashboard_notifications
  on public.reviews;
create trigger reviews_dashboard_notifications
after insert on public.reviews
for each row
execute function private.create_review_dashboard_notifications();


-- POS payment lifecycle notifications use the existing transaction model.
create or replace function private.create_payment_dashboard_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type text;
begin
  if tg_op = 'INSERT' then
    if pg_catalog.lower(new.status) = 'completed' then
      v_type := 'payment.received';
    else
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status
      and pg_catalog.lower(new.status) = 'refunded' then
      v_type := 'payment.refunded';
    elsif new.status is distinct from old.status
      and pg_catalog.lower(new.status) = 'void' then
      v_type := 'payment.voided';
    else
      return new;
    end if;
  else
    return new;
  end if;

  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    new.barbershop_id,
    profile.id,
    v_type,
    new.id,
    pg_catalog.jsonb_build_object('paymentMethod', new.payment_method)
  from public.users as profile
  where profile.barbershop_id = new.barbershop_id
    and private.user_has_barbershop_permission(
      profile.id,
      new.barbershop_id,
      array['pos']::text[]
    );

  return new;
end;
$function$;

revoke all on function private.create_payment_dashboard_notification()
  from public, anon, authenticated, service_role;

drop trigger if exists pos_transactions_dashboard_notifications
  on public.pos_transactions;
create trigger pos_transactions_dashboard_notifications
after insert or update of status
on public.pos_transactions
for each row
execute function private.create_payment_dashboard_notification();

-- Subscription changes are sent only to the owner/admin account that owns
-- the subscription. No Stripe identifiers or payment details are broadcast.
create or replace function private.create_subscription_dashboard_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_barbershop_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.plan is not distinct from old.plan
      and new.status is not distinct from old.status
      and new.current_period_end is not distinct from old.current_period_end
      and new.cancel_at_period_end is not distinct from old.cancel_at_period_end then
      return new;
    end if;
  end if;

  select profile.barbershop_id
    into v_barbershop_id
  from public.users as profile
  where profile.id = new.user_id
    and profile.barbershop_id is not null
    and private.user_has_barbershop_permission(
      profile.id,
      profile.barbershop_id,
      array['billing']::text[]
    );

  if v_barbershop_id is not null then
    insert into public.dashboard_notifications (
      barbershop_id, recipient_user_id, type, entity_id, metadata
    )
    select
      v_barbershop_id,
      profile.id,
      'subscription.updated',
      new.id,
      pg_catalog.jsonb_build_object(
        'plan', new.plan::text,
        'status', new.status::text,
        'cancelAtPeriodEnd', new.cancel_at_period_end
      )
    from public.users as profile
    where profile.barbershop_id = v_barbershop_id
      and private.user_has_barbershop_permission(
        profile.id,
        v_barbershop_id,
        array['billing']::text[]
      );
  end if;

  return new;
end;
$function$;

revoke all on function private.create_subscription_dashboard_notification()
  from public, anon, authenticated, service_role;

drop trigger if exists subscriptions_dashboard_notifications
  on public.subscriptions;
create trigger subscriptions_dashboard_notifications
after update of plan, status, current_period_end, cancel_at_period_end
on public.subscriptions
for each row
execute function private.create_subscription_dashboard_notification();

comment on table public.dashboard_notifications is
  'Persistent, tenant-scoped dashboard inbox. Rows are created by trusted database triggers; recipients may only read and mark their own notifications as read.';

commit;
