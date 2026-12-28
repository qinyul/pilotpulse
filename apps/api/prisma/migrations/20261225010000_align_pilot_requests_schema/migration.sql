-- Add missing duration_weeks column (nullable for backward compatibility with existing Supabase rows)
ALTER TABLE public.pilot_requests
  ADD COLUMN IF NOT EXISTS duration_weeks integer NULL;
