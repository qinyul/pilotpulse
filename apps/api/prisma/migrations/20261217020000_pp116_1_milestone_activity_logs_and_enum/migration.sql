-- PP-116.1: Milestone Activity Logs, deliverable_url & milestone_status enum migration

-- 1. Update public.milestone_status enum (idempotent on fresh and existing DBs)
ALTER TYPE public.milestone_status ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE public.milestone_status ADD VALUE IF NOT EXISTS 'REVISION';
ALTER TYPE public.milestone_status ADD VALUE IF NOT EXISTS 'APPROVED';

-- 2. Add deliverable_url column & URL format check constraint to public.milestones
ALTER TABLE public.milestones
  ADD COLUMN IF NOT EXISTS deliverable_url text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'milestones_deliverable_url_check'
      AND conrelid = 'public.milestones'::regclass
  ) THEN
    ALTER TABLE public.milestones
      ADD CONSTRAINT milestones_deliverable_url_check
      CHECK (deliverable_url IS NULL OR deliverable_url ~ '^https?://');
  END IF;
END $$;

-- 3. Create public.milestone_activity_logs table
CREATE TABLE IF NOT EXISTS public.milestone_activity_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  pilot_id uuid NOT NULL,
  milestone_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  hours_logged numeric(6, 2) NOT NULL DEFAULT 0,
  note text NULL,
  deliverable_url text NULL,
  previous_status public.milestone_status NULL,
  new_status public.milestone_status NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT milestone_activity_logs_pkey PRIMARY KEY (id),
  CONSTRAINT milestone_activity_logs_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations (id) ON DELETE RESTRICT,
  CONSTRAINT milestone_activity_logs_pilot_id_fkey FOREIGN KEY (pilot_id) REFERENCES public.pilot_requests (id) ON DELETE CASCADE,
  CONSTRAINT milestone_activity_logs_milestone_id_fkey FOREIGN KEY (milestone_id) REFERENCES public.milestones (id) ON DELETE CASCADE,
  CONSTRAINT milestone_activity_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users (id) ON DELETE RESTRICT,
  CONSTRAINT milestone_activity_logs_hours_logged_check CHECK (hours_logged >= (0)::numeric),
  CONSTRAINT milestone_activity_logs_deliverable_url_check CHECK (deliverable_url IS NULL OR deliverable_url ~ '^https?://')
) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestone_activity_logs_milestone_created
  ON public.milestone_activity_logs USING btree (milestone_id, created_at DESC) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestone_activity_logs_org_pilot
  ON public.milestone_activity_logs USING btree (org_id, pilot_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestone_activity_logs_actor
  ON public.milestone_activity_logs USING btree (actor_id) TABLESPACE pg_default;

-- 4. Helper function private.is_admin() wrapping private.has_permission('system.admin_all')
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.has_permission('system.admin_all');
$$;

GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- 5. Anti-escalation SECURITY INVOKER trigger on public.milestones
CREATE OR REPLACE FUNCTION private.prevent_milestone_field_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT private.is_admin() THEN
    IF NEW.org_id IS DISTINCT FROM OLD.org_id
      OR NEW.pilot_id IS DISTINCT FROM OLD.pilot_id
      OR NEW.assigned_talent_id IS DISTINCT FROM OLD.assigned_talent_id
      OR NEW.estimated_hours IS DISTINCT FROM OLD.estimated_hours
    THEN
      RAISE EXCEPTION 'Insufficient privileges to modify protected milestone fields'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION private.prevent_milestone_field_escalation() TO authenticated;

DROP TRIGGER IF EXISTS trg_prevent_milestone_field_escalation ON public.milestones;
CREATE TRIGGER trg_prevent_milestone_field_escalation
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_milestone_field_escalation();

-- 6. Grants & Row-Level Security (RLS)
GRANT SELECT, INSERT ON public.milestone_activity_logs TO authenticated;

ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestone_activity_logs ENABLE ROW LEVEL SECURITY;

-- Milestones RLS policies
DROP POLICY IF EXISTS milestones_select_policy ON public.milestones;
CREATE POLICY milestones_select_policy ON public.milestones
  FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR (
      private.has_permission('milestones.read')
      AND (
        EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.supabase_user_id = auth.uid()
            AND u.organization_id = public.milestones.org_id
        )
        OR EXISTS (
          SELECT 1
          FROM public.talent_profiles tp
          JOIN public.users u ON u.id = tp.user_id
          WHERE u.supabase_user_id = auth.uid()
            AND tp.id = public.milestones.assigned_talent_id
        )
      )
    )
  );

DROP POLICY IF EXISTS milestones_insert_policy ON public.milestones;
CREATE POLICY milestones_insert_policy ON public.milestones
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS milestones_update_policy ON public.milestones;
CREATE POLICY milestones_update_policy ON public.milestones
  FOR UPDATE TO authenticated
  USING (
    private.is_admin()
    OR (
      private.has_permission('milestones.update')
      AND EXISTS (
        SELECT 1
        FROM public.talent_profiles tp
        JOIN public.users u ON u.id = tp.user_id
        WHERE u.supabase_user_id = auth.uid()
          AND tp.id = public.milestones.assigned_talent_id
      )
    )
    OR (
      private.has_permission('milestones.read')
      AND EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.supabase_user_id = auth.uid()
          AND u.role = 'CLIENT'
          AND u.organization_id = public.milestones.org_id
      )
    )
  )
  WITH CHECK (
    private.is_admin()
    OR (
      private.has_permission('milestones.update')
      AND EXISTS (
        SELECT 1
        FROM public.talent_profiles tp
        JOIN public.users u ON u.id = tp.user_id
        WHERE u.supabase_user_id = auth.uid()
          AND tp.id = public.milestones.assigned_talent_id
      )
    )
    OR (
      private.has_permission('milestones.read')
      AND EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.supabase_user_id = auth.uid()
          AND u.role = 'CLIENT'
          AND u.organization_id = public.milestones.org_id
      )
    )
  );

DROP POLICY IF EXISTS milestones_delete_policy ON public.milestones;
CREATE POLICY milestones_delete_policy ON public.milestones
  FOR DELETE TO authenticated
  USING (private.is_admin());

-- Milestone Activity Logs RLS policies (append-only for non-admins)
DROP POLICY IF EXISTS milestone_activity_logs_select_policy ON public.milestone_activity_logs;
CREATE POLICY milestone_activity_logs_select_policy ON public.milestone_activity_logs
  FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR (
      private.has_permission('milestones.read')
      AND (
        EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.supabase_user_id = auth.uid()
            AND u.organization_id = public.milestone_activity_logs.org_id
        )
        OR EXISTS (
          SELECT 1
          FROM public.milestones m
          JOIN public.talent_profiles tp ON tp.id = m.assigned_talent_id
          JOIN public.users u ON u.id = tp.user_id
          WHERE m.id = public.milestone_activity_logs.milestone_id
            AND u.supabase_user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS milestone_activity_logs_insert_policy ON public.milestone_activity_logs;
CREATE POLICY milestone_activity_logs_insert_policy ON public.milestone_activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    private.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.supabase_user_id = auth.uid()
          AND u.id = public.milestone_activity_logs.actor_id
      )
      AND (
        EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.supabase_user_id = auth.uid()
            AND u.organization_id = public.milestone_activity_logs.org_id
        )
        OR EXISTS (
          SELECT 1
          FROM public.milestones m
          JOIN public.talent_profiles tp ON tp.id = m.assigned_talent_id
          JOIN public.users u ON u.id = tp.user_id
          WHERE m.id = public.milestone_activity_logs.milestone_id
            AND u.supabase_user_id = auth.uid()
        )
      )
    )
  );
