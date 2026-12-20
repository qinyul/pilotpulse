-- PP-116.1 Final Hardening: Composite Tenant FKs, Declarative CHECK Constraints,
-- Missing Talent RLS Index, InitPlan-Optimized RLS Policies & Client Review Permission

-- ============================================================================
-- 0. Seed CLIENT 'milestones.review' permission (idempotent)
-- ============================================================================
INSERT INTO public.role_permissions (role, permission)
VALUES ('CLIENT', 'milestones.review')
ON CONFLICT (role, permission) DO NOTHING;

-- ============================================================================
-- A. Composite Tenant Foreign Keys (Prevent Cross-Tenant Corruption)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_pilot_requests_id_org'
      AND conrelid = 'public.pilot_requests'::regclass
  ) THEN
    ALTER TABLE public.pilot_requests
      ADD CONSTRAINT uq_pilot_requests_id_org UNIQUE (id, organization_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_milestones_id_pilot_org'
      AND conrelid = 'public.milestones'::regclass
  ) THEN
    ALTER TABLE public.milestones
      ADD CONSTRAINT uq_milestones_id_pilot_org UNIQUE (id, pilot_id, org_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'milestones_pilot_org_fkey'
      AND conrelid = 'public.milestones'::regclass
  ) THEN
    ALTER TABLE public.milestones
      ADD CONSTRAINT milestones_pilot_org_fkey
      FOREIGN KEY (pilot_id, org_id)
      REFERENCES public.pilot_requests (id, organization_id)
      ON DELETE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'milestone_activity_logs_milestone_pilot_org_fkey'
      AND conrelid = 'public.milestone_activity_logs'::regclass
  ) THEN
    ALTER TABLE public.milestone_activity_logs
      ADD CONSTRAINT milestone_activity_logs_milestone_pilot_org_fkey
      FOREIGN KEY (milestone_id, pilot_id, org_id)
      REFERENCES public.milestones (id, pilot_id, org_id)
      ON DELETE CASCADE;
  END IF;
END $$;

-- ============================================================================
-- B. Declarative CHECK Constraints
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pilot_requests_budget_hours_check'
      AND conrelid = 'public.pilot_requests'::regclass
  ) THEN
    ALTER TABLE public.pilot_requests
      ADD CONSTRAINT pilot_requests_budget_hours_check CHECK (budget_hours > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pilot_requests_duration_weeks_check'
      AND conrelid = 'public.pilot_requests'::regclass
  ) THEN
    ALTER TABLE public.pilot_requests
      ADD CONSTRAINT pilot_requests_duration_weeks_check
      CHECK (duration_weeks IS NULL OR duration_weeks > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pilot_requests_budget_usd_cap_check'
      AND conrelid = 'public.pilot_requests'::regclass
  ) THEN
    ALTER TABLE public.pilot_requests
      ADD CONSTRAINT pilot_requests_budget_usd_cap_check
      CHECK (budget_usd_cap IS NULL OR budget_usd_cap > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'talent_profiles_hourly_rate_check'
      AND conrelid = 'public.talent_profiles'::regclass
  ) THEN
    ALTER TABLE public.talent_profiles
      ADD CONSTRAINT talent_profiles_hourly_rate_check CHECK (hourly_rate > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pilot_assignments_match_score_check'
      AND conrelid = 'public.pilot_assignments'::regclass
  ) THEN
    ALTER TABLE public.pilot_assignments
      ADD CONSTRAINT pilot_assignments_match_score_check
      CHECK (match_score >= 0 AND match_score <= 1);
  END IF;
END $$;

-- Tighten hours_logged on public.milestone_activity_logs to [0, 24]
ALTER TABLE public.milestone_activity_logs
  DROP CONSTRAINT IF EXISTS milestone_activity_logs_hours_logged_check;

ALTER TABLE public.milestone_activity_logs
  ADD CONSTRAINT milestone_activity_logs_hours_logged_check
  CHECK (hours_logged >= (0)::numeric AND hours_logged <= (24)::numeric);

-- ============================================================================
-- C. Missing RLS Filter Index
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_milestones_assigned_talent
  ON public.milestones (assigned_talent_id);

-- ============================================================================
-- D. Align Anti-Escalation Trigger & Optimize RLS Policies for InitPlan Caching
-- ============================================================================
CREATE OR REPLACE FUNCTION private.prevent_milestone_field_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT (SELECT private.is_admin()) THEN
    IF NEW.org_id IS DISTINCT FROM OLD.org_id
      OR NEW.pilot_id IS DISTINCT FROM OLD.pilot_id
      OR NEW.assigned_talent_id IS DISTINCT FROM OLD.assigned_talent_id
      OR NEW.estimated_hours IS DISTINCT FROM OLD.estimated_hours
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.due_date IS DISTINCT FROM OLD.due_date
    THEN
      RAISE EXCEPTION 'Insufficient privileges to modify protected milestone fields'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Milestones RLS policies (InitPlan-optimized scalar subqueries + IN subqueries)
DROP POLICY IF EXISTS milestones_select_policy ON public.milestones;
CREATE POLICY milestones_select_policy ON public.milestones
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_permission('milestones.read'))
      AND (
        org_id IN (
          SELECT u.organization_id
          FROM public.users u
          WHERE u.supabase_user_id = (SELECT auth.uid())
            AND u.organization_id IS NOT NULL
        )
        OR assigned_talent_id IN (
          SELECT tp.id
          FROM public.talent_profiles tp
          JOIN public.users u ON u.id = tp.user_id
          WHERE u.supabase_user_id = (SELECT auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS milestones_insert_policy ON public.milestones;
CREATE POLICY milestones_insert_policy ON public.milestones
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS milestones_update_policy ON public.milestones;
CREATE POLICY milestones_update_policy ON public.milestones
  FOR UPDATE TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_permission('milestones.update'))
      AND assigned_talent_id IN (
        SELECT tp.id
        FROM public.talent_profiles tp
        JOIN public.users u ON u.id = tp.user_id
        WHERE u.supabase_user_id = (SELECT auth.uid())
      )
    )
    OR (
      (SELECT private.has_permission('milestones.review'))
      AND org_id IN (
        SELECT u.organization_id
        FROM public.users u
        WHERE u.supabase_user_id = (SELECT auth.uid())
          AND u.role = 'CLIENT'
          AND u.organization_id IS NOT NULL
      )
    )
  )
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_permission('milestones.update'))
      AND assigned_talent_id IN (
        SELECT tp.id
        FROM public.talent_profiles tp
        JOIN public.users u ON u.id = tp.user_id
        WHERE u.supabase_user_id = (SELECT auth.uid())
      )
    )
    OR (
      (SELECT private.has_permission('milestones.review'))
      AND org_id IN (
        SELECT u.organization_id
        FROM public.users u
        WHERE u.supabase_user_id = (SELECT auth.uid())
          AND u.role = 'CLIENT'
          AND u.organization_id IS NOT NULL
      )
    )
  );

DROP POLICY IF EXISTS milestones_delete_policy ON public.milestones;
CREATE POLICY milestones_delete_policy ON public.milestones
  FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- Milestone Activity Logs RLS policies (InitPlan-optimized, append-only for non-admins)
DROP POLICY IF EXISTS milestone_activity_logs_select_policy ON public.milestone_activity_logs;
CREATE POLICY milestone_activity_logs_select_policy ON public.milestone_activity_logs
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      (SELECT private.has_permission('milestones.read'))
      AND (
        org_id IN (
          SELECT u.organization_id
          FROM public.users u
          WHERE u.supabase_user_id = (SELECT auth.uid())
            AND u.organization_id IS NOT NULL
        )
        OR milestone_id IN (
          SELECT m.id
          FROM public.milestones m
          JOIN public.talent_profiles tp ON tp.id = m.assigned_talent_id
          JOIN public.users u ON u.id = tp.user_id
          WHERE u.supabase_user_id = (SELECT auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS milestone_activity_logs_insert_policy ON public.milestone_activity_logs;
CREATE POLICY milestone_activity_logs_insert_policy ON public.milestone_activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR (
      actor_id IN (
        SELECT u.id
        FROM public.users u
        WHERE u.supabase_user_id = (SELECT auth.uid())
      )
      AND (
        org_id IN (
          SELECT u.organization_id
          FROM public.users u
          WHERE u.supabase_user_id = (SELECT auth.uid())
            AND u.organization_id IS NOT NULL
        )
        OR milestone_id IN (
          SELECT m.id
          FROM public.milestones m
          JOIN public.talent_profiles tp ON tp.id = m.assigned_talent_id
          JOIN public.users u ON u.id = tp.user_id
          WHERE u.supabase_user_id = (SELECT auth.uid())
        )
      )
    )
  );
