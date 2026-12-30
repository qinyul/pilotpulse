-- Align fresh Prisma init databases with live Supabase `public.pilot_requests` column names.
-- Every block is idempotent (safe no-op on Supabase where target columns already exist).

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'budget_hours'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'hours_cap'
  ) THEN
    ALTER TABLE public.pilot_requests RENAME COLUMN budget_hours TO hours_cap;
    ALTER TABLE public.pilot_requests ALTER COLUMN hours_cap TYPE numeric(8, 2) USING hours_cap::numeric(8, 2);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'created_by_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'created_by'
  ) THEN
    ALTER TABLE public.pilot_requests RENAME COLUMN created_by_id TO created_by;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'description'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'brief'
  ) THEN
    ALTER TABLE public.pilot_requests RENAME COLUMN description TO brief;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'curation_deadline_at'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pilot_requests' AND column_name = 'sla_deadline_at'
  ) THEN
    ALTER TABLE public.pilot_requests RENAME COLUMN curation_deadline_at TO sla_deadline_at;
  END IF;
END $$;

-- Add missing duration_weeks column (nullable for backward compatibility with existing Supabase rows)
ALTER TABLE public.pilot_requests
  ADD COLUMN IF NOT EXISTS duration_weeks integer NULL;
