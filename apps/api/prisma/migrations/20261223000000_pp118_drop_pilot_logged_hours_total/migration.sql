-- PP-118: Enforce Option 2 (Derived Billable-Only Pilot Totals)
-- Drop unused stored `logged_hours_total` column & dependent CHECK constraints
-- on `public.pilot_requests` so `public.milestones.logged_hours` is the sole
-- source of truth for billable hours.

ALTER TABLE public.pilot_requests
  DROP CONSTRAINT IF EXISTS chk_logged_within_cap;

ALTER TABLE public.pilot_requests
  DROP CONSTRAINT IF EXISTS pilot_requests_logged_hours_total_check;

ALTER TABLE public.pilot_requests
  DROP COLUMN IF EXISTS logged_hours_total;
