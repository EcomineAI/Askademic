# Askademic — Supabase Database Setup Guide

> **What this does:** Documents the `.env` configuration, active 6-table schema, ordered SQL migrations, Realtime replication, and security hardening for **Askademic** on Supabase.

---

## 1. Environment Variables

Create `.env` from `.env.example` and fill in your Supabase project credentials:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

---

## 2. Active Public Tables (6, All RLS-Enabled)

| Table | Purpose | Key Columns |
|---|---|---|
| `profiles` | User accounts & roles | `id`, `email`, `full_name`, `name_prefix`, `name_suffix`, `role` (`student`, `faculty`, `program_chair`, `dean`), `user_number` (immutable sequential ID for anonymized `Student #N`), `department`, `program`, `section`, `title`, `status`, `avatar_url`, `avatar_color`, `is_active`, `no_show_count`, `tnc_accepted`, `accessibility_prefs` |
| `schedules` | Faculty consultation slots | `id`, `faculty_id`, `schedule_type` (`recurring` / `one-time`), `day`, `specific_date`, `start_time`, `end_time`, `max_slots`, `room`, `notes` |
| `requests` | Student consultation bookings | `id`, `student_id`, `faculty_id`, `schedule_id`, `subject`, `details`, `consultation_type`, `room`, `status`, `completion_status`, `request_date`, `faculty_seen_at`, `faculty_note`, `status_log`, `requires_followup`, `followup_date`, `cancel_reason`, `decline_reason`, `student_satisfaction_rating`, `concern_addressed`, `student_feedback_notes`, `pc_remarks`, `pc_reviewed_at`, `dean_intervention_notes`, `dean_reviewed_at`, `is_student_deleted`, `is_faculty_deleted`, `created_at`, `updated_at` |
| `notifications` | In-app notification feed | `id`, `user_id`, `sender_id`, `type`, `message`, `request_id`, `is_read`, `created_at` |
| `blocked_dates` | Faculty Out-of-Office (OOO) date ranges | `id`, `faculty_id`, `from_date`, `to_date`, `reason`, `created_at` |
| `dean_blocked_dates` | Institution-wide closed dates | `id`, `date`, `reason`, `created_by`, `created_at` |

*(Unused legacy tables `waitlist` and `activity_log` and their write-only triggers have been removed.)*

---

## 3. SQL Migrations (Apply in Order)

Run the files in `supabase/migrations/` in chronological order in the **Supabase Dashboard → SQL Editor** (or via `supabase db push` if using the CLI):

1. **[`20261027_prevent_overbooking.sql`](./supabase/migrations/20261027_prevent_overbooking.sql)**
   - Adds initial slot capacity trigger (`check_slot_capacity`) for consultation bookings (later superseded by atomic RPC booking and dropped in migration 3).
2. **[`20261106_dean_blocked_dates.sql`](./supabase/migrations/20261106_dean_blocked_dates.sql)**
   - Creates `dean_blocked_dates` (`id`, `date`, `reason`, `created_by`, `created_at`) with RLS enabled.
3. **[`20261121_harden_rls_rpcs_and_dean_role_change.sql`](./supabase/migrations/20261121_harden_rls_rpcs_and_dean_role_change.sql)**
   - Sets explicit `search_path` on active functions and tightens `EXECUTE` permissions on trigger-only `SECURITY DEFINER` functions.
   - Adds `public.admin_set_user_role(uuid, text)` (Dean-only RPC) to safely update `profiles.role` through `guard_profile_privileged_columns()`.
   - Cleans up duplicate `notifications` `SELECT` policies and drops unused `waitlist`, `activity_log`, and orphaned functions (`student_update_request_details`, `check_slot_capacity`).
4. **[`20261125_dean_coi_and_user_number.sql`](./supabase/migrations/20261125_dean_coi_and_user_number.sql)**
   - Adds immutable sequential `profiles.user_number` identity column + unique index (`idx_profiles_user_number`) for anonymized `Student #N` labels on evaluations.
   - Updates `public.admin_get_all_requests()` (`SECURITY DEFINER`, Dean & Program Chair only) to expose `student_user_number`.
   - Hardens `public.dean_submit_intervention(uuid, text)` to block Dean Conflict-of-Interest (rejects intervention notes when `requests.faculty_id = auth.uid()`).
5. **[`20261126_slot_booking_pending_and_completed.sql`](./supabase/migrations/20261126_slot_booking_pending_and_completed.sql)**
   - Updates `public.submit_request_atomic(...)` with `pg_advisory_xact_lock` per `(schedule_id, request_date)`: checks `dean_blocked_dates` (`DATE_CLOSED`), `blocked_dates` (`DATE_BLOCKED`), duplicate active requests by the same student (`ALREADY_REQUESTED`), and slot capacity (`SLOT_FULL`) counting only `Approved` and `Completed` bookings so multiple students can submit competing `Pending` requests.
   - Updates `public.cancel_competing_requests(uuid)` so approving a request that fills `max_slots` atomically cancels competing `Pending` requests for that `(schedule_id, request_date)` and inserts notifications for affected students.
6. **[`20261126_slot_occupancy_rpc.sql`](./supabase/migrations/20261126_slot_occupancy_rpc.sql)**
   - Adds `public.get_claimed_slot_counts(uuid[], date)` (`STABLE SECURITY DEFINER`) returning aggregate `Approved` / `Completed` counts per `(schedule_id, request_date)` so students see accurate cross-student slot occupancy without relaxing per-student RLS on `requests`.

*(Older reference scripts in `src/supabase/MIGRATION_v0.6.0.sql` and `src/supabase/MIGRATION_blocked_dates.sql` are kept for historical reference only.)*

---

## 4. Enable Realtime Replication

In **Supabase Dashboard → Database → Replication → `supabase_realtime`**, ensure these tables are enabled:
- `profiles`
- `schedules`
- `requests`
- `notifications`

---

## 5. Security & Auth Notes

- **Auto-profile creation:** `handle_new_user()` assigns `student` if the email local part is all digits (`202110123@gordoncollege.edu.ph`) and `faculty` otherwise.
- **Role protection:** `guard_profile_privileged_columns()` blocks direct client `UPDATE`s to `profiles.role`. Role changes must go through `public.admin_set_user_role(uuid, text)` called by an authenticated `dean`.
- **Dean Conflict-of-Interest (COI) guard:** `public.dean_submit_intervention(uuid, text)` raises an exception if a Dean attempts to add intervention notes to a consultation where they are the faculty member.
- **Atomic slot booking & RLS-safe occupancy:** `submit_request_atomic` and `cancel_competing_requests` serialize writes per `(schedule_id, request_date)` using `pg_advisory_xact_lock`. Aggregate occupancy for students is served through `get_claimed_slot_counts` without exposing other students' `requests` rows.
- **Session persistence:** The client relies on Supabase's built-in `autoRefreshToken: true` and `persistSession: true` (no manual refresh timers).
- **Leaked Password Protection:** In **Supabase Dashboard → Authentication → Password Security**, enable **Leaked Password Protection** to check passwords against HaveIBeenPwned.
