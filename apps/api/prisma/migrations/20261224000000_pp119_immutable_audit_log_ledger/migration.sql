-- PP-119: Immutable Transactional Audit Log Ledger for All Mutations

-- ============================================================================
-- 1. Extend public.audit_logs columns safely (backward-compatible)
-- ============================================================================
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS actor_role text NULL,
  ADD COLUMN IF NOT EXISTS previous_state jsonb NULL,
  ADD COLUMN IF NOT EXISTS new_state jsonb NULL,
  ADD COLUMN IF NOT EXISTS ip_address varchar(45) NULL,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'audit_logs_actor_role_check'
      AND conrelid = 'public.audit_logs'::regclass
  ) THEN
    ALTER TABLE public.audit_logs
      ADD CONSTRAINT audit_logs_actor_role_check
      CHECK (actor_role IS NULL OR actor_role IN ('ADMIN', 'CLIENT', 'TALENT', 'SYSTEM'));
  END IF;
END $$;

-- ============================================================================
-- 2. One-time backfill for actor_role BEFORE attaching immutability trigger
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'audit_logs'
      AND column_name = 'metadata'
  ) THEN
    EXECUTE $sql$
      UPDATE public.audit_logs al
      SET actor_role = COALESCE(
        CASE
          WHEN al.metadata->>'actorRole' IN ('ADMIN', 'CLIENT', 'TALENT', 'SYSTEM')
            THEN al.metadata->>'actorRole'
          WHEN UPPER(COALESCE(al.metadata->>'actor_type', '')) = 'SYSTEM'
            THEN 'SYSTEM'
          ELSE NULL
        END,
        (SELECT u.role::text FROM public.users u WHERE u.id = al.actor_id)
      )
      WHERE al.actor_role IS NULL
    $sql$;
  ELSE
    UPDATE public.audit_logs al
    SET actor_role = (SELECT u.role::text FROM public.users u WHERE u.id = al.actor_id)
    WHERE al.actor_role IS NULL;
  END IF;
END $$;

-- ============================================================================
-- 3. Composite B-tree indexes for audit queries
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created
  ON public.audit_logs USING btree (entity_type, entity_id, created_at DESC) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON public.audit_logs USING btree (actor_id, created_at DESC) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
  ON public.audit_logs USING btree (action, created_at DESC) TABLESPACE pg_default;

-- ============================================================================
-- 4. Helper function private.current_user_id()
-- ============================================================================
CREATE OR REPLACE FUNCTION private.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.supabase_user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION private.current_user_id() TO authenticated;

-- ============================================================================
-- 5. Strict Append-Only Immutability Trigger (Unconditional, SECURITY INVOKER)
-- ============================================================================
CREATE OR REPLACE FUNCTION private.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'public.audit_logs is append-only; % is not allowed', TG_OP
    USING ERRCODE = '42501';
END;
$$;

GRANT EXECUTE ON FUNCTION private.prevent_audit_log_mutation() TO authenticated;

DROP TRIGGER IF EXISTS trg_prevent_audit_log_mutation ON public.audit_logs;
CREATE TRIGGER trg_prevent_audit_log_mutation
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_audit_log_mutation();

-- ============================================================================
-- 6. Defense-in-Depth Table Grants & Row-Level Security (RLS)
-- ============================================================================
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_insert_policy ON public.audit_logs;
CREATE POLICY audit_logs_insert_policy ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = (SELECT private.current_user_id()));

DROP POLICY IF EXISTS audit_logs_select_policy ON public.audit_logs;
CREATE POLICY audit_logs_select_policy ON public.audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));
