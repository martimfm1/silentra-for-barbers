-- New email deliveries are attributed to Resend. Existing rows retain their historical provider.
alter table public.marketing_delivery_events
  alter column provider set default 'resend';
