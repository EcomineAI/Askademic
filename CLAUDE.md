# Askademic — Claude Code Guardrails

**Faculty Appointment & Consultation System** · React 19 + Vite 8 + Supabase

---

## Directory Structure

```text
src/
  App.jsx                   # Route definitions only — no logic here
  main.jsx                  # Entry point: global CSS tokens, BrowserRouter, SW registration

  components/               # Shared, reusable UI components
    ConnectionBanner.jsx    # Global offline/reconnect banner (mounted in App.jsx)
    ErrorBoundary.jsx
    GoogleCalendarButton.jsx # Zero-OAuth Add to Google Calendar link button
    LogoutConfirm.jsx
    NotificationCenter.jsx  # Bell tray — reads notifications table via Supabase
    ProfileEditModal.jsx    # Avatar + name prefix/suffix editor
    ProtectedRoute.jsx      # Auth gate: checks useAuth role vs allowedRole
    SharedCalendarGrid.jsx  # Shared calendar UI: exports STATUS_STYLES (alias of STATUS_BADGE_STYLES),
                            #   WEEKDAYS, MONTH_NAMES, calendarSharedStyles — re-exports fmt12
    SharedSettingsContent.jsx # Settings tab content (used by ALL dashboards; light-mode only)
    TermsModal.jsx          # Terms & Conditions modal
    UpdatePrompt.jsx        # PWA update banner/prompt

  hooks/
    useAuth.js              # SINGLE auth hook + AuthProvider + markManualLogout — never read supabase.auth directly
    useNetworkStatus.js     # Online/offline detection
    useProfile.jsx          # Shared profile helper/context

  pages/
    Login/
      LoginPage.jsx         # Unified login for student, faculty, program_chair, dean (+ session-expired notice)

    student/
      StudentDashboard.jsx  # Student shell + tab router
      DashboardContent.jsx  # Student dashboard tab
      FacultyContent.jsx    # Faculty directory + booking flow (including Out of office badges)
      AppointmentsContent.jsx # My appointments list + History ▾ (All time / Last 30 days)
      CalendarPage.jsx      # Student calendar view
      WelcomeContent.jsx    # Welcome tab (shown to first-time users)

    faculty/
      FacultyDashboard.jsx  # Faculty / Dean / Program Chair shell + dual-section hover-expandable sidebar
      FacultyDashboardContent.jsx  # Faculty dashboard tab (overview + pending/upcoming requests)
      FacultyRequestsContent.jsx   # Requests management tab
      FacultyCalendarPage.jsx      # Consolidated Personal / Institution calendar + schedule + OOO + Dean closures
      FacultyAboutContent.jsx      # About tab

    admin/
      AdminContent.jsx      # Dean/PC management panel (Overview, Appointments, Reports, Ratings; Feedback for PC only)
                            #   Accepts viewerRole, viewerProgram, activeSection — PC view is scoped to their program

    dean/
      DeanDashboard.jsx     # Re-exports FacultyDashboard (dean role uses same shell)

    program-chair/
      ProgramChairDashboard.jsx  # Re-exports FacultyDashboard (program_chair role uses same shell)

    shared/
      index.js                           # Barrel: export { AppointmentDetailsModal }
      README.md
      components/
        AppointmentDetailsModal.jsx      # Read-only appointment detail sheet
        ArchiveContent.jsx               # Archived appointments tab

  supabase/
    supabase.js   # createClient + ensureProfile — ONLY place Supabase client is created
    api.js        # ALL database queries & RPCs (+ computeNextSlot) — never call supabase directly in components
    realtime.js   # Supabase Realtime subscription helpers
    ux.js         # toast, logError, optimistic, skeleton components, withMinDelay, prefetch

  utils/
    authUtils.js      # getUserRole, isValidRoleEmail, formatNameFromEmail, formatPersonName
    constants.js      # APP_NAME, APP_FULL_NAME, APP_SHORT, ROOM_NUMBERS, PH_PREFIXES, PH_SUFFIXES, CONSULTATION_TYPES,
                      #   SCHEDULE_DAYS, FACULTY_TITLES, STATUS_COLOR_HEX, STATUS_BADGE_STYLES,
                      #   AVAILABILITY_COLORS, STATUS_LABELS, statusLabel, INSTITUTION_STATUS,
                      #   INSTITUTION_BADGE_STATUSES, INSTITUTION_STATUS_FILTERS, institutionStatusLabel,
                      #   DEAN_CLOSE_RANGE_MAX_DAYS, EVALUABLE_OUTCOMES, ACTIVE_REQUEST_STATUSES,
                      #   canEvaluate, MAX_ACTIVE_REQUESTS, ALL_ROLES, DEPARTMENTS, COMPLETION_STATUSES
    dateUtils.js      # getInitials, formatTime, formatTimeRange, parseTimeParts, formatDate,
                      #   formatDateShort, formatDateTime, formatRelativeTime, formatTimeAgo,
                      #   fmt12, nextDateForDay, calculateStudentSlot, withFollowupEvents,
                      #   todayLocal, enumerateDateRange, formatSlotLabel
    calendarExport.js # Zero-OAuth Google Calendar URL builder (canExportToCalendar, buildAppointmentCalendarPayload, buildGoogleCalendarUrl)

public/
  logo.png               # App icon (also used in index.html <link rel="icon">)
  BG.jpg                 # Background image
  dashboard-card-bg.jpg  # Dashboard card accent background
  favicon.svg            # SVG favicon
  icons.svg              # SVG icon sprite
  manifest.json          # PWA manifest
  sw.js                  # Service worker source (built by vite-plugin-pwa)
  version.json           # Deployment version check for UpdatePrompt

seeds/
  migration_is_active.sql # One-time seed/migration helper — do not import in source code
  sample_data.sql         # One-time seed data — do not import in source code

supabase/
  migrations/
    20261027_prevent_overbooking.sql
    20261106_dean_blocked_dates.sql
    20261121_harden_rls_rpcs_and_dean_role_change.sql
    20261125_dean_coi_and_user_number.sql
    20261126_slot_booking_pending_and_completed.sql
    20261126_slot_occupancy_rpc.sql
```

---

## Architecture Rules

### Supabase — Single Data Layer
- **Always import the Supabase client from `src/supabase/supabase.js`** — never call `createClient` anywhere else.
- **All database queries live in `src/supabase/api.js`** — components call API functions, never raw `.from()` calls in JSX files (exceptions: `useAuth.js`, `NotificationCenter.jsx`, login/logout flows that use `supabase.auth` directly).
- **Active RLS-enabled public tables (6):** `profiles`, `schedules`, `requests`, `notifications`, `blocked_dates`, `dean_blocked_dates`.
- **Slot locking, multi-pending & occupancy RPCs:**
  - `submit_request_atomic(...)` allows multiple students to submit competing `Pending` requests for a slot until `Approved`/`Completed` bookings reach `max_slots` (while preventing duplicate active requests from the same student and blocking Dean-closed / faculty OOO dates).
  - `cancel_competing_requests(p_approved_request_id)` automatically cancels remaining `Pending` requests and notifies those students once an approval fills `max_slots`.
  - `get_claimed_slot_counts(p_schedule_ids, p_from_date)` (`STABLE SECURITY DEFINER`) returns aggregate `Approved`/`Completed` counts per `(schedule_id, request_date)` so students see accurate cross-student occupancy without loosening per-student RLS on `requests`. `computeNextSlot()` in `src/supabase/api.js` performs up to a 4-week recurring lookahead across claimed dates.
- **Realtime subscriptions** must use helpers from `src/supabase/realtime.js`. Always clean them up in the `useEffect` return function.
- **Toast / error handling**: always use `toast` and `logError` from `src/supabase/ux.js` — never `alert()`, never bare `console.error()`.
- **Optimistic updates**: use the `optimistic()` helper from `ux.js` for any state change that touches the DB.

### Auth & Connection Resilience
- **Always use `useAuth()`** from `src/hooks/useAuth.js` (backed by `<AuthProvider>` in `App.jsx`) to get `{ user, loading }`.
- Never read `supabase.auth.getUser()` in a component — `useAuth` manages session recovery, `localStorage` cached-profile fallback on weak/offline networks, and automatic retries on `online` events.
- **Do not add manual `refreshSession()` intervals** — session refresh is handled by Supabase's built-in `autoRefreshToken: true` in `src/supabase/supabase.js`.
- **Manual sign-out tracking:** Always call `markManualLogout()` from `src/hooks/useAuth.js` before `supabase.auth.signOut()` so `LoginPage.jsx` only shows the session-expired notice on unexpected sign-out or token expiry.
- **Global offline banner:** `ConnectionBanner` (mounted in `App.jsx`) displays offline status and a reconnect toast via `useNetworkStatus()`.
- **Default role assignment at signup:** Initial role is assigned by the `handle_new_user()` database trigger on signup (with client fallback in `ensureProfile()` via `detectRoleFromEmail()` in `src/supabase/api.js`; email/role helpers `getUserRole` and `isValidRoleEmail` also live in `src/utils/authUtils.js`): `@gordoncollege.edu.ph` emails with all-digit local parts → `student`, letters/names → `faculty`.
- **Role updates are Dean-only via RPC:** Direct `profiles.role` updates from client queries are blocked by the `guard_profile_privileged_columns()` database trigger. Only a **Dean** can change a user's role using `updateUserRole(userId, role)` in `src/supabase/api.js`, which invokes `supabase.rpc('admin_set_user_role', { p_user_id, p_role })`.

### Routing
- Routes are defined **only** in `src/App.jsx`.
- Student pages → `/student`, Faculty pages → `/faculty`, Dean → `/dean`, Program Chair → `/program-chair`, unknown paths (`*`) → redirect to `/`.
- All protected pages must be wrapped in `<ProtectedRoute allowedRole="...">`.
- `ProtectedRoute` redirects each role to its own route on unauthorized access.

### Date / Time Formatting — Single Source of Truth
- **`fmt12(timeStr)`** — compact 12h display (e.g. "2 PM", "2:30 PM") → import from `src/utils/dateUtils.js`.
- **`formatTime(timeStr)`** — always shows minutes (e.g. "2:00 PM") → import from `src/utils/dateUtils.js`.
- **`formatDate(dateStr)`** — "May 8, 2026" → import from `src/utils/dateUtils.js`.
- **`formatSlotLabel(dateStr, startTime, endTime)`** — human-readable slot label for notifications and banners.
- Never write inline time/date formatters in component files.

### Constants & Unified Status Palette
- All app-wide constants (room numbers, status labels, consultation types, etc.) live in **`src/utils/constants.js`**.
- **Unified solid non-pastel palette:** Always import status/availability colors from `STATUS_COLOR_HEX`, `STATUS_BADGE_STYLES`, and `AVAILABILITY_COLORS` in `src/utils/constants.js` (and `STATUS_STYLES` re-exported from `SharedCalendarGrid.jsx`). Zero color overlap across states:
  - `Approved` `#15803D`, `Pending` `#A16207`, `Declined` `#DC2626`, `Completed` `#475569`, `Cancelled` `#BE185D`, `Follow-up`/`Rescheduling` `#7C3AED`, `Expired` `#78350F`, `InstitutionClosed` `#1E3A8A`.
  - Availability: `Available` `#15803D`, `In a meeting` `#A16207`, `Busy` `#DC2626`, `Unavailable` `#BE185D`, `Out of office` `#475569`.
- **Light-mode only:** All dark-mode toggles, CSS selectors, and theme state have been removed across `src/`. Do not introduce `darkMode`, `data-theme="dark"`, or `.dark-mode` styles.
- Do not hardcode status strings like `'Pending'` in component logic — use `STATUS_LABELS` / `INSTITUTION_STATUS` from constants.

### Components
- `SharedSettingsContent` is the **single settings UI** — both `StudentDashboard` and `FacultyDashboard` render it for the Settings tab.
- `SharedCalendarGrid` owns the calendar grid markup and styles (`calendarSharedStyles`). Both `FacultyCalendarPage` and `CalendarPage` import from it.
- `GoogleCalendarButton` + `src/utils/calendarExport.js` provide zero-OAuth "Add to Calendar" links for `Approved` and `Follow-up` appointments.
- `ConnectionBanner` renders the global offline/reconnection banner.
- `TermsModal` is the **single terms modal** — both dashboards use it.
- `ProfileEditModal` handles avatar + name editing for all roles.

### Roles & Governance
Four roles exist: `student`, `faculty`, `program_chair`, `dean`.
- Email local part all digits (e.g. `20210001@gordoncollege.edu.ph`) → `student`; otherwise → `faculty` at signup.
- `program_chair` and `dean` roles are assigned by an administrator/Dean (via `admin_set_user_role` RPC or Supabase Dashboard SQL).
- **Dean** — sees all programs; uses `FacultyDashboard` dual-section sidebar (`College management` + `Your instructor workplace`) → renders `AdminContent` with `viewerRole="dean"` and `activeSection`.
- **Program Chair** — scoped to their `profiles.program`; uses same dual-section sidebar (`Program management` + `Your instructor workplace`) → renders `AdminContent` with `viewerRole="program_chair" viewerProgram={...}`.
- **Availability UI placement:** The top-right availability status pill renders on Instructor Workplace tabs (`!isAdminSection`). Do not add a duplicate availability card to `AdminContent` Overview.
- **Consolidated Calendar:** Dean and Program Chair switch between Personal and Institution calendar modes inside `FacultyCalendarPage`.
- **Anonymized Evaluations & Exports:** Student ratings display immutable sequential `Student #N` (`profiles.user_number` via `admin_get_all_requests()`) and support CSV + printable PDF export in `AdminContent`.
- **Conflict-of-Interest (COI) Guard:** Deans cannot submit intervention notes on their own consultations — enforced in both `AdminContent.jsx` ("View only — own evaluation") and the `dean_submit_intervention` RPC. `AdminContent.jsx` also hides the PC "Flag to Dean" action on a Program Chair's own consultations.

### Close Session Modal
Faculty close consultations via a 4-outcome modal (not a simple "Done" button):
- `completed`, `no_show_student`, `no_show_faculty`, `rescheduled` — stored in `requests.completion_status`.
- Follow-up date shown only for `rescheduled` outcome.
- Defined in `COMPLETION_STATUSES` constant; used in `FacultyRequestsContent` and `FacultyDashboardContent`.

---

## Mandatory Agent Coordination Protocol

For every non-trivial feature implementation or bug fix, the main agent must coordinate the relevant specialized agents.

- Before implementation, consult QA for expected behavior and test coverage.
- Before UI changes, consult the UI/UX Guardian for existing design conventions.
- Delegate implementation to the Full-Stack Developer.
- After implementation, require QA to independently verify the actual behavior.
- Require the UI/UX Guardian to review affected UI when applicable.
- If QA finds a failure, send the findings back to the developer, fix the issue, and retest it.
- The main agent must collect the agents' actual reports and resolve conflicting recommendations.
- Never claim an agent ran unless it was actually invoked.
- Never declare a task fully verified if required tests remain untested or blocked.
- For trivial changes, avoid unnecessary delegation and explain why it was skipped.

The main agent owns the final decision and must summarize implementation, verification results, and unresolved issues.

---

## Code Style Rules

- **No comments** unless the *why* is non-obvious (hidden constraint, bug workaround, subtle invariant).
- **Named exports** preferred for utility functions. Default exports for page/component files.
- **Inline styles** are acceptable for component-scoped CSS injected via `<style>{...}</style>` template literals — this is the project convention. Do not introduce a CSS-in-JS library.
- No TypeScript — project is plain JSX.
- No test files — not in scope.
- `lucide-react` is the **only** icon library. Do not add emoji icons to UI components.

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |

Copy `.env.example` → `.env` to get started.

---

## Build & Dev

```bash
npm run dev        # Start Vite dev server (port 5173)
npm run build      # Production build → dist/
npm run preview    # Preview production build locally
start_gcas.bat     # Windows helper: installs deps if needed, then npm run dev --open
cloud.py           # Cloudflare tunnel helper for LAN/mobile testing
```

Run `npm run build` after every non-trivial refactor to catch regressions early.

---

## Large-File Read Rules

- **Never read `src/pages/faculty/FacultyRequestsContent.jsx` whole.** Use Grep to search it, or Read with `offset`+`limit` to fetch only the lines you need.
