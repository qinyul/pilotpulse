-- Patch 2.1: Harden Pilot Billable Hours Cap Triggers (`public.milestones` & `public.pilot_requests`)

-- 1. Harden milestone billable hours cap trigger function
CREATE OR REPLACE FUNCTION private.enforce_pilot_billable_hours_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cap numeric(8, 2);
  v_other_hours numeric(10, 2);
BEGIN
  -- Always allow creating new milestones with 0 logged hours (e.g., Admin adding scope at/over cap)
  IF TG_OP = 'INSERT' AND COALESCE(NEW.logged_hours, 0) = 0 THEN
    RETURN NEW;
  END IF;

  -- Allow non-increasing updates (e.g., lowering logged_hours during cleanup) without locking parent
  IF TG_OP = 'UPDATE' AND COALESCE(NEW.logged_hours, 0) <= COALESCE(OLD.logged_hours, 0) THEN
    RETURN NEW;
  END IF;

  -- Lock parent pilot row to serialize concurrent billable hour increases
  SELECT pr.hours_cap
  INTO v_cap
  FROM public.pilot_requests pr
  WHERE pr.id = NEW.pilot_id
  FOR UPDATE;

  SELECT COALESCE(SUM(m.logged_hours), 0)
  INTO v_other_hours
  FROM public.milestones m
  WHERE m.pilot_id = NEW.pilot_id
    AND m.id <> NEW.id;

  IF v_cap IS NOT NULL AND (v_other_hours + COALESCE(NEW.logged_hours, 0)) > v_cap THEN
    RAISE EXCEPTION 'Total billable logged hours (%) would exceed pilot hours_cap (%)',
      (v_other_hours + COALESCE(NEW.logged_hours, 0)), v_cap
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_pilot_billable_hours_cap() FROM PUBLIC;

-- 2. Prevent lowering pilot_requests.hours_cap below already-logged billable hours
CREATE OR REPLACE FUNCTION private.prevent_pilot_hours_cap_underflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total_billable numeric(10, 2);
BEGIN
  -- O(1) fast path when cap is unchanged or increased
  IF NEW.hours_cap >= OLD.hours_cap THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(m.logged_hours), 0)
  INTO v_total_billable
  FROM public.milestones m
  WHERE m.pilot_id = NEW.id;

  IF NEW.hours_cap < v_total_billable THEN
    RAISE EXCEPTION 'Cannot lower pilot hours_cap (%) below already logged billable hours (%)',
      NEW.hours_cap, v_total_billable
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_pilot_hours_cap_underflow() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_prevent_pilot_hours_cap_underflow ON public.pilot_requests;
CREATE TRIGGER trg_prevent_pilot_hours_cap_underflow
  BEFORE UPDATE OF hours_cap ON public.pilot_requests
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_pilot_hours_cap_underflow();
