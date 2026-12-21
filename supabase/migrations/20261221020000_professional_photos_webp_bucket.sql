-- Dedicated public bucket for professional profile photos.
-- The upload API converts and validates every image as WebP before storage.
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'professional-photos',
  'professional-photos',
  true,
  4194304,
  array['image/webp']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
