-- Run only after the Enterprise Pricing application deployment is healthy.
-- The preceding migration creates the release entry as a draft so it cannot
-- announce functionality before the application and database are live.
begin;

update public.platform_changelog_entries
set
  status = 'published',
  published_at = coalesce(published_at, now()),
  scheduled_at = null,
  updated_at = now()
where slug = 'gestao-comercial-enterprise'
  and status = 'draft';

commit;
