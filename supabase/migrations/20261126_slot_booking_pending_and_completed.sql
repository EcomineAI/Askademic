-- Fix completed-slot re-opening bug (Monton image1/image3) AND Row 23:
-- Allow multiple students to submit Pending requests for a slot until Approved/Completed fills max_slots,
-- and auto-cancel competing Pending requests when faculty approves.

DROP FUNCTION IF EXISTS public.submit_request_atomic(uuid, uuid, uuid, text, text, date, text);

CREATE OR REPLACE FUNCTION public.submit_request_atomic(
  p_student_id uuid,
  p_faculty_id uuid,
  p_schedule_id uuid,
  p_subject text,
  p_details text,
  p_request_date date,
  p_consultation_type text DEFAULT 'General'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_max_slots int;
  v_claimed int;
  v_already int;
  v_row public.requests%rowtype;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_student_id THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_schedule_id::text || ':' || p_request_date::text));

  IF EXISTS (SELECT 1 FROM public.dean_blocked_dates WHERE date = p_request_date) THEN
    RAISE EXCEPTION 'DATE_CLOSED';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.blocked_dates
    WHERE faculty_id = p_faculty_id
      AND from_date <= p_request_date
      AND to_date >= p_request_date
  ) THEN
    RAISE EXCEPTION 'DATE_BLOCKED';
  END IF;

  -- Prevent the same student from double-requesting the exact same slot and date
  SELECT count(*) INTO v_already
  FROM public.requests
  WHERE student_id = p_student_id
    AND schedule_id = p_schedule_id
    AND request_date = p_request_date
    AND status IN ('Pending', 'Approved');

  IF v_already > 0 THEN
    RAISE EXCEPTION 'ALREADY_REQUESTED';
  END IF;

  SELECT max_slots INTO v_max_slots
  FROM public.schedules
  WHERE id = p_schedule_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SCHEDULE_NOT_FOUND';
  END IF;

  -- Only Approved or Completed sessions permanently claim a slot; Pending requests can compete
  SELECT count(*) INTO v_claimed
  FROM public.requests
  WHERE schedule_id = p_schedule_id
    AND request_date = p_request_date
    AND status IN ('Approved', 'Completed');

  IF v_claimed >= COALESCE(v_max_slots, 1) THEN
    RAISE EXCEPTION 'SLOT_FULL';
  END IF;

  INSERT INTO public.requests (
    student_id, faculty_id, schedule_id, subject, details,
    request_date, consultation_type, status
  )
  VALUES (
    p_student_id, p_faculty_id, p_schedule_id, COALESCE(p_subject, ''), COALESCE(p_details, ''),
    p_request_date, COALESCE(p_consultation_type, 'General'), 'Pending'
  )
  RETURNING * INTO v_row;

  RETURN row_to_json(v_row);
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_request_atomic(uuid, uuid, uuid, text, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_request_atomic(uuid, uuid, uuid, text, text, date, text) TO authenticated;

DROP FUNCTION IF EXISTS public.cancel_competing_requests(uuid);

CREATE OR REPLACE FUNCTION public.cancel_competing_requests(p_approved_request_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_req public.requests%rowtype;
  v_max_slots int;
  v_claimed int;
  v_cancelled int := 0;
  v_comp record;
BEGIN
  SELECT * INTO v_req
  FROM public.requests
  WHERE id = p_approved_request_id;

  IF NOT FOUND OR v_req.schedule_id IS NULL THEN
    RETURN 0;
  END IF;

  IF auth.uid() IS DISTINCT FROM v_req.faculty_id THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_req.schedule_id::text || ':' || v_req.request_date::text));

  SELECT max_slots INTO v_max_slots
  FROM public.schedules
  WHERE id = v_req.schedule_id;

  SELECT count(*) INTO v_claimed
  FROM public.requests
  WHERE schedule_id = v_req.schedule_id
    AND request_date = v_req.request_date
    AND status IN ('Approved', 'Completed');

  IF v_claimed >= COALESCE(v_max_slots, 1) THEN
    FOR v_comp IN
      UPDATE public.requests
         SET status = 'Cancelled',
             cancel_reason = 'Slot filled — another student was approved',
             updated_at = now()
       WHERE schedule_id = v_req.schedule_id
         AND request_date = v_req.request_date
         AND status = 'Pending'
         AND id <> p_approved_request_id
      RETURNING id, student_id
    LOOP
      v_cancelled := v_cancelled + 1;
      IF v_comp.student_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, type, message, request_id, is_read)
        VALUES (
          v_comp.student_id,
          'cancelled',
          'Your consultation request for ' || to_char(v_req.request_date, 'Mon DD, YYYY') || ' was automatically cancelled because the slot was filled by another approved student.',
          v_comp.id,
          false
        );
      END IF;
    END LOOP;
  END IF;

  RETURN v_cancelled;
END;
$function$;

REVOKE ALL ON FUNCTION public.cancel_competing_requests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_competing_requests(uuid) TO authenticated;
