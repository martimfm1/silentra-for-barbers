begin;

alter table public.dashboard_notifications
  drop constraint if exists dashboard_notifications_type_check;

alter table public.dashboard_notifications
  add constraint dashboard_notifications_type_check
  check (type in (
    'appointment.created',
    'appointment.cancelled',
    'appointment.rescheduled',
    'review.received',
    'payment.received',
    'payment.refunded',
    'payment.voided',
    'payment.updated',
    'subscription.updated',
    'billing.alert',
    'platform.announcement'
  ));

grant select, insert on public.dashboard_notifications to service_role;

comment on column public.dashboard_notifications.metadata is
  'Event-specific display metadata. billing.alert and platform.announcement may include plain-text title/description and a same-origin dashboard href.';

commit;
