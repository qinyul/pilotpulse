BEGIN;

-- 1. Link public users to Supabase auth.users without breaking existing FKs
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "supabase_user_id" UUID,
  ALTER COLUMN "password_hash" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_supabase_user_id_key"
  ON "users" ("supabase_user_id");

COMMIT;
