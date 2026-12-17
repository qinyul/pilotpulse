-- Ensure milestone_status enum exists
DO $$
BEGIN
  CREATE TYPE public.milestone_status AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Ensure updated_at trigger function exists
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate/align public.milestones table with target schema
DROP TABLE IF EXISTS public.milestones CASCADE;

CREATE TABLE public.milestones (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  pilot_id uuid NOT NULL,
  assigned_talent_id uuid NULL,
  title text NOT NULL,
  description text NULL,
  due_date date NULL,
  estimated_hours numeric(8, 2) NOT NULL DEFAULT 0,
  logged_hours numeric(8, 2) NOT NULL DEFAULT 0,
  status public.milestone_status NOT NULL DEFAULT 'PENDING'::public.milestone_status,
  completed_at timestamp with time zone NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT milestones_pkey PRIMARY KEY (id),
  CONSTRAINT milestones_assigned_talent_id_fkey FOREIGN KEY (assigned_talent_id) REFERENCES public.talent_profiles (id) ON DELETE SET NULL,
  CONSTRAINT milestones_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations (id) ON DELETE RESTRICT,
  CONSTRAINT milestones_pilot_id_fkey FOREIGN KEY (pilot_id) REFERENCES public.pilot_requests (id) ON DELETE CASCADE,
  CONSTRAINT milestones_estimated_hours_check CHECK (estimated_hours >= (0)::numeric),
  CONSTRAINT milestones_logged_hours_check CHECK (logged_hours >= (0)::numeric)
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestones_org_pilot_status
  ON public.milestones USING btree (org_id, pilot_id, status) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestones_pilot_status
  ON public.milestones USING btree (pilot_id, status) TABLESPACE pg_default;

DROP TRIGGER IF EXISTS set_milestones_updated_at ON public.milestones;
CREATE TRIGGER set_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
