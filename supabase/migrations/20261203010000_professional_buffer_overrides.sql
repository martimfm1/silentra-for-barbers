ALTER TABLE public.professionals
  ADD COLUMN IF NOT EXISTS buffer_minutes smallint;

ALTER TABLE public.professionals
  DROP CONSTRAINT IF EXISTS professionals_buffer_minutes_range;

ALTER TABLE public.professionals
  ADD CONSTRAINT professionals_buffer_minutes_range
  CHECK (buffer_minutes IS NULL OR buffer_minutes BETWEEN 0 AND 120);

COMMENT ON COLUMN public.professionals.buffer_minutes IS
  'Optional preparation/cleanup buffer override for this professional. NULL inherits the selected service buffer. Existing appointments keep their buffer_minutes snapshot.';
