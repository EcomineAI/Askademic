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
| `profiles` | User accounts & roles | `id`, `email`, `full_name`, `role` (`student`, `faculty`, `program_chair`, `dean`), `department`, `program`, `title`, `status`, `avatar_color`, `is_active`, `accessibility_prefs` |
| `schedules` | Faculty consultation slots | `id`, `faculty_id`, `day`, `specific_date`, `start_time`, `end_time`, `max_slots`, `room`, `notes` |
| `requests` | Student consultation bookings | `id`, `student_id`, `faculty_id`, `schedule_id`, `subject`, `details`, `status`, `completion_status`, `request_date`, `submitted_date`, `cancel_reason`, `decline_reason`, `rating`, `rating_notes`, `is_student_deleted`, `is_faculty_deleted` |
| `notifications` | In-app notification feed | `id`, `user_id`, `type`, `title`, `message`, `is_read`, `metadata`, `created_at` |
| `blocked_dates` | Faculty Out-of-Office (OOO) dates | `id`, `faculty_id`, `blocked_date`, `reason` |
| `dean_blocked_dates` | Institution-wide closed dates | `id`, `blocked_date`, `reason`, `created_by` |

*(Unused legacy tables `waitlist` and `activity_log` and their write-only triggers have been removed.)*

---

## 3. SQL Migrations (Apply in Order)

Run the files in `supabase/migrations/` in chronological order in the **Supabase Dashboard → SQL Editor** (or via `supabase db push` if using the CLI):

1. **[`20261027_prevent_overbooking.sql`](./supabase/migrations/20261027_prevent_overbooking.sql)**
   - Adds slot capacity locking / overbooking prevention for consultation bookings.
2. **[`20261106_dean_blocked_dates.sql`](./supabase/migrations/20261106_dean_blocked_dates.sql)**
   - Creates `dean_blocked_dates` with Dean-only write RLS policies.
3. **[`20261121_harden_rls_rpcs_and_dean_role_change.sql`](./supabase/migrations/20261121_harden_rls_rpcs_and_dean_role_change.sql)**
   - Sets explicit `search_path = public, pg_temp` on `SECURITY DEFINER` functions and revokes `anon` execute permissions.
   - Adds `public.admin_set_user_role(uuid, text)` (Dean-only RPC) to safely update `profiles.role` through `guard_profile_privileged_columns()`.
   - Cleans up duplicate `notifications` `SELECT` policies and drops unused `waitlist`, `activity_log`, and orphaned helper functions.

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
- **Leaked Password Protection:** In **Supabase Dashboard → Authentication → Password Security**, enable **Leaked Password Protection** to check passwords against HaveIBeenPwned.
