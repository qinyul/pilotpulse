BEGIN;

-- Ensure the `authenticated` role exists (pre-created in Supabase, created here for local Postgres)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;

-- Dynamic RBAC permissions table shared by Express (`requirePermission`) and PostgreSQL RLS (`private.has_permission`)
CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role" "UserRole" NOT NULL,
  "permission" TEXT NOT NULL,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role", "permission")
);

INSERT INTO "role_permissions" ("role", "permission") VALUES
  ('ADMIN', 'system.admin_all'),
  ('CLIENT', 'pilots.read'),
  ('CLIENT', 'pilots.create'),
  ('CLIENT', 'pilots.update'),
  ('CLIENT', 'milestones.read'),
  ('TALENT', 'pilots.read'),
  ('TALENT', 'milestones.read'),
  ('TALENT', 'milestones.update'),
  ('TALENT', 'talent_profile.update')
ON CONFLICT ("role", "permission") DO NOTHING;

-- Table-level grants so `SET LOCAL ROLE authenticated` reaches RLS policies instead of failing at table ACLs
GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "organizations",
  "users",
  "talent_profiles",
  "pilot_requests",
  "pilot_assignments",
  "milestones",
  "audit_logs"
TO authenticated;

GRANT SELECT ON TABLE "role_permissions" TO authenticated;

COMMIT;
