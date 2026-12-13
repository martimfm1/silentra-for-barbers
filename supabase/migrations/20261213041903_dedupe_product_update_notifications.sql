begin;

create unique index if not exists dashboard_notifications_product_update_dedupe_idx
  on public.dashboard_notifications (
    recipient_user_id,
    (metadata->>'changelogSlug')
  )
  where type = 'platform.announcement'
    and metadata->>'announcementKind' = 'product_update'
    and nullif(metadata->>'changelogSlug', '') is not null;

comment on index public.dashboard_notifications_product_update_dedupe_idx is
  'Prevents more than one product-update notification per user and Changelog slug.';

commit;
