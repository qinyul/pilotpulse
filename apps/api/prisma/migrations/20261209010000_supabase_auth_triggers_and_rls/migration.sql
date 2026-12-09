BEGIN;

CREATE SCHEMA IF NOT EXISTS private;

-- Helper: check if the current authenticated user has a given permission in public.role_permissions
CREATE OR REPLACE FUNCTION private.has_permission(required_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.role_permissions rp ON rp.role = u.role
    WHERE u.supabase_user_id = NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
      AND (rp.permission = required_permission OR rp.permission = 'system.admin_all')
  );
$$;

-- Anti-escalation trigger on public.users (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION private.prevent_user_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT private.has_permission('system.admin_all') THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.supabase_user_id IS DISTINCT FROM OLD.supabase_user_id THEN
      RAISE EXCEPTION 'Insufficient privilege to modify protected user fields'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_privilege_escalation ON public.users;
CREATE TRIGGER trg_prevent_user_privilege_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_user_privilege_escalation();

-- Enable RLS on public.users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS users_select_policy ON public.users;
CREATE POLICY users_select_policy ON public.users
  FOR SELECT
  TO authenticated
  USING (
    supabase_user_id = NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
    OR private.has_permission('system.admin_all')
  );

DROP POLICY IF EXISTS users_update_policy ON public.users;
CREATE POLICY users_update_policy ON public.users
  FOR UPDATE
  TO authenticated
  USING (
    supabase_user_id = NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
    OR private.has_permission('system.admin_all')
  )
  WITH CHECK (
    supabase_user_id = NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
    OR private.has_permission('system.admin_all')
  );

-- PP-104: Sync auth.users -> public.users on signup (only when Supabase auth.users exists)
-- Strictly allows CLIENT or TALENT from signup metadata; ADMIN is never self-assignable.
CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
  assigned_role "UserRole";
  resolved_name TEXT;
BEGIN
  requested_role := UPPER(COALESCE(NEW.raw_user_meta_data ->> 'role', 'CLIENT'));
  IF requested_role = 'TALENT' THEN
    assigned_role := 'TALENT'::"UserRole";
  ELSE
    assigned_role := 'CLIENT'::"UserRole";
  END IF;

  resolved_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.users (id, supabase_user_id, email, full_name, role)
  VALUES (gen_random_uuid(), NEW.id, LOWER(NEW.email), resolved_name, assigned_role)
  ON CONFLICT (email) DO UPDATE
    SET supabase_user_id = EXCLUDED.supabase_user_id;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION private.handle_new_auth_user();
  END IF;
END $$;

GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_permission(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION private.prevent_user_privilege_escalation() TO authenticated;

COMMIT;
