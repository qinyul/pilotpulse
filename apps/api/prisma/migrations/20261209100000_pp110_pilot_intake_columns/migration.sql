BEGIN;

ALTER TABLE "pilot_requests"
  ADD COLUMN IF NOT EXISTS "duration_weeks" INTEGER,
  ADD COLUMN IF NOT EXISTS "budget_usd_cap" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "target_start_date" TIMESTAMPTZ(6);

COMMIT;
