-- Patch 2: Enforce Pilot-Level `hours_cap` via PostgreSQL Integrity Trigger
-- Ensures SUM(public.milestones.logged_hours) <= public.pilot_requests.hours_cap
-- across all sibling milestones (SECURITY DEFINER so per-talent RLS cannot hide sibling hours).

CREATE OR REPLACE FUNCTION private.enforce_pilot_billable_hours_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cap numeric(8, 2);
  v_other_hours numeric(8, 2);
BEGIN
  -- Lock parent pilot row to serialize concurrent billable hour updates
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

DROP TRIGGER IF EXISTS trg_enforce_pilot_billable_hours_cap ON public.milestones;
CREATE TRIGGER trg_enforce_pilot_billable_hours_cap
  BEFORE INSERT OR UPDATE OF logged_hours ON public.milestones
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_pilot_billable_hours_cap();
