-- 1. Allow role changes inside guard_profile_privileged_columns() only when explicitly unlocked by admin_set_user_role()
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_role text;
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.role is distinct from old.role and old.role is not null then
    if current_setting('app.role_change_ok', true) is distinct from 'on' then
      raise exception 'Role cannot be changed';
    end if;
  end if;

  if new.email is distinct from old.email then
    raise exception 'Email cannot be changed here';
  end if;

  if new.is_active is distinct from old.is_active or new.no_show_count is distinct from old.no_show_count then
    select role into v_caller_role from public.profiles where id = auth.uid();
    if v_caller_role is null or v_caller_role not in ('dean','program_chair') then
      raise exception 'Only the Dean or a Program Chair can change this';
    end if;
  end if;

  return new;
end;
$function$;

-- 2. Create Dean-only RPC for role reassignment
CREATE OR REPLACE FUNCTION public.admin_set_user_role(p_user_id uuid, p_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_role text;
  v_target_role text;
  v_rows int;
begin
  select role into v_caller_role from public.profiles where id = auth.uid();
  if v_caller_role is distinct from 'dean' then
    raise exception 'Only the Dean can change user roles';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role';
  end if;

  if p_role is null or p_role not in ('student', 'faculty', 'program_chair') then
    raise exception 'Invalid role';
  end if;

  select role into v_target_role from public.profiles where id = p_user_id;
  if v_target_role = 'dean' then
    raise exception 'Cannot change the role of a Dean';
  end if;

  perform set_config('app.role_change_ok', 'on', true);
  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  get diagnostics v_rows = row_count;
  perform set_config('app.role_change_ok', '', true);

  return v_rows > 0;
end;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;

-- 3. Tighten EXECUTE permissions on active trigger-only SECURITY DEFINER functions
REVOKE ALL ON FUNCTION public.guard_profile_privileged_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 4. Pin search_path on active functions flagged by security linter
ALTER FUNCTION public.check_student_request_limit() SET search_path = 'public';
ALTER FUNCTION public.append_status_log() SET search_path = 'public';
ALTER FUNCTION public.enforce_faculty_department_ccs() SET search_path = 'public';
ALTER FUNCTION public.guard_student_request_update() SET search_path = 'public';
ALTER FUNCTION public.guard_student_request_details() SET search_path = 'public';

-- 5. Remove duplicate SELECT policies on notifications
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users see own notifications" ON public.notifications;

-- 6. Drop unused tables, write-only activity_log triggers, and orphaned functions
DROP TABLE IF EXISTS public.waitlist;

DROP TRIGGER IF EXISTS trg_blocked_date_activity ON public.blocked_dates;
DROP TRIGGER IF EXISTS trg_request_status_activity ON public.requests;
DROP TRIGGER IF EXISTS trg_schedule_activity ON public.schedules;
DROP FUNCTION IF EXISTS public.log_blocked_date_activity();
DROP FUNCTION IF EXISTS public.log_request_status_activity();
DROP FUNCTION IF EXISTS public.log_schedule_activity();
DROP TABLE IF EXISTS public.activity_log;

DROP FUNCTION IF EXISTS public.student_update_request_details(uuid, text, text);
DROP FUNCTION IF EXISTS public.check_slot_capacity();
