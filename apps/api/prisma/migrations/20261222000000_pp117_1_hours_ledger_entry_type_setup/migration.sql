-- PP-117.1: Database Setup for Billable vs. Non-Billable Hours Ledger
-- Prerequisite for PP-118

-- ============================================================================
-- A. Enum `public.milestone_activity_entry_type` & Safe Backfill
-- (Matches snake_case PostgreSQL enum convention used by `public.milestone_status`)
-- ============================================================================
DO $$
BEGIN
  CREATE TYPE public.milestone_activity_entry_type AS ENUM (
    'WORKFLOW',
    'BILLABLE',
    'NON_BILLABLE',
    'OVER_CAP_PENDING'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.milestone_activity_logs
  ADD COLUMN IF NOT EXISTS entry_type public.milestone_activity_entry_type
    NOT NULL DEFAULT 'WORKFLOW'::public.milestone_activity_entry_type;

ALTER TABLE public.milestone_activity_logs
  ADD COLUMN IF NOT EXISTS logged_date date NULL;

-- ============================================================================
-- B. `non_billable_hours` Rollup Column on `public.milestones`
-- ============================================================================
ALTER TABLE public.milestones
  ADD COLUMN IF NOT EXISTS non_billable_hours numeric(8, 2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'milestones_non_billable_hours_check'
      AND conrelid = 'public.milestones'::regclass
  ) THEN
    ALTER TABLE public.milestones
      ADD CONSTRAINT milestones_non_billable_hours_check
      CHECK (non_billable_hours >= (0)::numeric);
  END IF;
END $$;

-- ============================================================================
-- C. Declarative CHECK Constraints on `public.milestone_activity_logs`
-- ============================================================================
ALTER TABLE public.milestone_activity_logs
  DROP CONSTRAINT IF EXISTS milestone_activity_logs_hours_logged_check;

ALTER TABLE public.milestone_activity_logs
  DROP CONSTRAINT IF EXISTS milestone_activity_logs_entry_type_hours_check;

ALTER TABLE public.milestone_activity_logs
  ADD CONSTRAINT milestone_activity_logs_entry_type_hours_check
  CHECK (
    (entry_type = 'WORKFLOW'::public.milestone_activity_entry_type AND hours_logged = (0)::numeric)
    OR (
      entry_type IN (
        'BILLABLE'::public.milestone_activity_entry_type,
        'NON_BILLABLE'::public.milestone_activity_entry_type,
        'OVER_CAP_PENDING'::public.milestone_activity_entry_type
      )
      AND hours_logged > (0)::numeric
      AND hours_logged <= (24)::numeric
    )
  );

ALTER TABLE public.milestone_activity_logs
  DROP CONSTRAINT IF EXISTS milestone_activity_logs_over_cap_note_check;

ALTER TABLE public.milestone_activity_logs
  ADD CONSTRAINT milestone_activity_logs_over_cap_note_check
  CHECK (
    entry_type <> 'OVER_CAP_PENDING'::public.milestone_activity_entry_type
    OR (note IS NOT NULL AND length(btrim(note)) >= 5)
  );

ALTER TABLE public.milestone_activity_logs
  DROP CONSTRAINT IF EXISTS milestone_activity_logs_logged_date_check;

ALTER TABLE public.milestone_activity_logs
  ADD CONSTRAINT milestone_activity_logs_logged_date_check
  CHECK (
    entry_type = 'WORKFLOW'::public.milestone_activity_entry_type
    OR logged_date IS NOT NULL
  );

-- ============================================================================
-- D. Composite B-Tree Indexes for Ledger Queries & Cap Calculations
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_milestone_activity_logs_milestone_entry_type
  ON public.milestone_activity_logs USING btree (milestone_id, entry_type) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_milestone_activity_logs_pilot_entry_type
  ON public.milestone_activity_logs USING btree (pilot_id, entry_type) TABLESPACE pg_default;

-- ============================================================================
-- E. RLS Policy & SECURITY INVOKER Guard Updates
-- ============================================================================
-- Ensure append-only grants on public.milestone_activity_logs for `authenticated`
REVOKE UPDATE, DELETE ON public.milestone_activity_logs FROM authenticated;
GRANT SELECT, INSERT ON public.milestone_activity_logs TO authenticated;

-- InitPlan-optimized INSERT policy enforcing role-scoped entry_type rules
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
        (
          (SELECT private.has_permission('milestones.update'))
          AND entry_type IN (
            'WORKFLOW'::public.milestone_activity_entry_type,
            'BILLABLE'::public.milestone_activity_entry_type,
            'NON_BILLABLE'::public.milestone_activity_entry_type,
            'OVER_CAP_PENDING'::public.milestone_activity_entry_type
          )
          AND milestone_id IN (
            SELECT m.id
            FROM public.milestones m
            JOIN public.talent_profiles tp ON tp.id = m.assigned_talent_id
            JOIN public.users u ON u.id = tp.user_id
            WHERE u.supabase_user_id = (SELECT auth.uid())
          )
        )
        OR (
          (SELECT private.has_permission('milestones.review'))
          AND entry_type = 'WORKFLOW'::public.milestone_activity_entry_type
          AND org_id IN (
            SELECT u.organization_id
            FROM public.users u
            WHERE u.supabase_user_id = (SELECT auth.uid())
              AND u.role = 'CLIENT'
              AND u.organization_id IS NOT NULL
          )
        )
      )
    )
  );

-- Anti-escalation trigger (strictly SECURITY INVOKER) on public.milestones
CREATE OR REPLACE FUNCTION private.prevent_milestone_field_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT (SELECT private.is_admin()) THEN
    -- Protected structural fields cannot be modified by any non-admin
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

    -- CLIENT reviewers (without milestones.update) cannot mutate hours or deliverable_url
    IF (SELECT private.has_permission('milestones.review'))
      AND NOT (SELECT private.has_permission('milestones.update'))
    THEN
      IF NEW.logged_hours IS DISTINCT FROM OLD.logged_hours
        OR NEW.non_billable_hours IS DISTINCT FROM OLD.non_billable_hours
        OR NEW.deliverable_url IS DISTINCT FROM OLD.deliverable_url
      THEN
        RAISE EXCEPTION 'Client reviewers cannot modify milestone hours or deliverable URL'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- TALENT cannot mutate hours once milestone is APPROVED
    IF (SELECT private.has_permission('milestones.update'))
      AND OLD.status = 'APPROVED'::public.milestone_status
      AND (
        NEW.logged_hours IS DISTINCT FROM OLD.logged_hours
        OR NEW.non_billable_hours IS DISTINCT FROM OLD.non_billable_hours
      )
    THEN
      RAISE EXCEPTION 'Cannot modify hours on an APPROVED milestone'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
