-- Fix cross-student slot occupancy RLS blind spot:
-- Returns aggregate claimed slot counts (Approved/Completed) per (schedule_id, request_date)
-- without exposing other students' individual request rows.

DROP FUNCTION IF EXISTS public.get_claimed_slot_counts(uuid[], date);

CREATE OR REPLACE FUNCTION public.get_claimed_slot_counts(
  p_schedule_ids uuid[],
  p_from_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE(schedule_id uuid, request_date date, claimed_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    r.schedule_id,
    r.request_date,
    COUNT(*)::integer AS claimed_count
  FROM public.requests r
  WHERE r.schedule_id = ANY(COALESCE(p_schedule_ids, ARRAY[]::uuid[]))
    AND r.status IN ('Approved', 'Completed')
    AND r.request_date >= COALESCE(p_from_date, CURRENT_DATE)
  GROUP BY r.schedule_id, r.request_date;
$function$;

REVOKE ALL ON FUNCTION public.get_claimed_slot_counts(uuid[], date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_claimed_slot_counts(uuid[], date) TO authenticated;
