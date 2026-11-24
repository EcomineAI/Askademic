# Askademic — Claude Code Guardrails

**Faculty Appointment & Consultation System** · React 19 + Vite 8 + Supabase

---

## Directory Structure

```text
src/
  App.jsx                   # Route definitions only — no logic here
  main.jsx                  # Entry point: global CSS tokens, BrowserRouter, SW registration

  components/               # Shared, reusable UI components
    ErrorBoundary.jsx
    LogoutConfirm.jsx
    NotificationCenter.jsx  # Bell tray — reads notifications table via Supabase
    ProfileEditModal.jsx    # Avatar + name prefix/suffix editor
    ProtectedRoute.jsx      # Auth gate: checks useAuth role vs allowedRole
    SharedCalendarGrid.jsx  # Shared calendar UI: exports STATUS_STYLES, WEEKDAYS,
                            #   MONTH_NAMES, calendarSharedStyles — re-exports fmt12
    SharedSettingsContent.jsx # Settings tab content (used by ALL dashboards)
    TermsModal.jsx          # Terms & Conditions modal
    UpdatePrompt.jsx        # PWA update banner/prompt

  hooks/
    useAuth.js              # SINGLE auth hook — always use this, never read supabase.auth directly
    useNetworkStatus.js     # Online/offline detection
    useProfile.jsx          # Shared profile helper/context

  pages/
    Login/
      LoginPage.jsx         # Unified login for student, faculty, program_chair, dean

    student/
      StudentDashboard.jsx  # Student shell + tab router
      DashboardContent.jsx  # Student dashboard tab
      FacultyContent.jsx    # Faculty directory + booking flow
      AppointmentsContent.jsx # My appointments list
      CalendarPage.jsx      # Student calendar view
      WelcomeContent.jsx    # Welcome tab (shown to first-time users)

    faculty/
      FacultyDashboard.jsx  # Faculty / Dean / Program Chair shell + tab router
      FacultyDashboardContent.jsx  # Faculty dashboard tab (overview + pending/upcoming requests)
      FacultyRequestsContent.jsx   # Requests management tab
      FacultyCalendarPage.jsx      # Calendar + schedule + OOO + Dean closure management tab
      FacultyAboutContent.jsx      # About tab

    admin/
      AdminContent.jsx      # Dean/PC dashboard panel (embedded inside FacultyDashboard for dean/program_chair roles)
                            #   Accepts viewerRole and viewerProgram props — PC view is scoped to their program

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
    api.js        # ALL database queries — import functions from here, never call supabase directly in components
    realtime.js   # Supabase Realtime subscription helpers
    ux.js         # toast, logError, optimistic, skeleton components, withMinDelay, prefetch

  utils/
    authUtils.js      # getUserRole, isValidRoleEmail, formatNameFromEmail
    constants.js      # APP_NAME, ROOM_NUMBERS, PH_PREFIXES, PH_SUFFIXES, CONSULTATION_TYPES,
                      #   SCHEDULE_DAYS, FACULTY_TITLES, STATUS_LABELS, MAX_ACTIVE_REQUESTS,
                      #   COMPLETION_STATUSES, ALL_ROLES
    dateUtils.js      # formatTime, formatDate, formatDateTime, formatRelativeTime,
                      #   fmt12, getInitials, calculateStudentSlot, nextDateForDay
    calendarExport.js # Zero-OAuth Google Calendar links & .ics file export helpers

public/
  logo.png          # App icon (also used in index.html <link rel="icon">)
  BG.jpg            # Background image
  manifest.json     # PWA manifest
  sw.js             # Service worker source (built by vite-plugin-pwa)
  erica.png         # Dev team avatar
  junevic.png       # Dev team avatar

seeds/
  sample_data.sql   # One-time seed data — do not import in source code

supabase/
  migrations/
    20261027_prevent_overbooking.sql
    20261106_dean_blocked_dates.sql
    20261121_harden_rls_rpcs_and_dean_role_change.sql
```

---

## Architecture Rules

### Supabase — Single Data Layer
- **Always import the Supabase client from `src/supabase/supabase.js`** — never call `createClient` anywhere else.
- **All database queries live in `src/supabase/api.js`** — components call API functions, never raw `.from()` calls in JSX files (exceptions: `useAuth.js`, `NotificationCenter.jsx`, login/logout flows that use `supabase.auth` directly).
- **Active RLS-enabled public tables (6):** `profiles`, `schedules`, `requests`, `notifications`, `blocked_dates`, `dean_blocked_dates`.
- **Realtime subscriptions** must use helpers from `src/supabase/realtime.js`. Always clean them up in the `useEffect` return function.
- **Toast / error handling**: always use `toast` and `logError` from `src/supabase/ux.js` — never `alert()`, never bare `console.error()`.
- **Optimistic updates**: use the `optimistic()` helper from `ux.js` for any state change that touches the DB.

### Auth
- **Always use `useAuth()`** from `src/hooks/useAuth.js` to get `{ user, loading }`.
- Never read `supabase.auth.getUser()` in a component — `useAuth` already does this with retry logic.
- **Default role assignment at signup:** `getUserRole(email)` from `authUtils.js` determines initial role at profile creation (`@gordoncollege.edu.ph` emails with all-digit local parts → `student`, letters/names → `faculty`).
- **Role updates are Dean-only via RPC:** Direct `profiles.role` updates from client queries are blocked by the `guard_profile_privileged_columns()` database trigger. Only a **Dean** can change a user's role using `updateUserRole(userId, role)` in `src/supabase/api.js`, which invokes `supabase.rpc('admin_set_user_role', { p_user_id, p_role })`.

### Routing
- Routes are defined **only** in `src/App.jsx`.
- Student pages → `/student/*`, Faculty pages → `/faculty/*`, Dean → `/dean`, Program Chair → `/program-chair`, unknown paths (`*`) → redirect to `/`.
- All protected pages must be wrapped in `<ProtectedRoute allowedRole="...">`.
- `ProtectedRoute` redirects each role to its own route on unauthorized access.

### Date / Time Formatting — Single Source of Truth
- **`fmt12(timeStr)`** — compact 12h display (e.g. "2 PM", "2:30 PM") → import from `src/utils/dateUtils.js`.
- **`formatTime(timeStr)`** — always shows minutes (e.g. "2:00 PM") → import from `src/utils/dateUtils.js`.
- **`formatDate(dateStr)`** — "May 8, 2026" → import from `src/utils/dateUtils.js`.
- Never write inline time/date formatters in component files.

### Constants
- All app-wide constants (room numbers, status labels, consultation types, etc.) live in **`src/utils/constants.js`**.
- Do not hardcode status strings like `'Pending'` in component logic — use `STATUS_LABELS` from constants.

### Components
- `SharedSettingsContent` is the **single settings UI** — both `StudentDashboard` and `FacultyDashboard` render it for the Settings tab.
- `SharedCalendarGrid` owns the calendar grid markup and styles (`calendarSharedStyles`). Both `FacultyCalendarPage` and `CalendarPage` import from it.
- `TermsModal` is the **single terms modal** — both dashboards use it.
- `ProfileEditModal` handles avatar + name editing for all roles.

### Roles
Four roles exist: `student`, `faculty`, `program_chair`, `dean`.
- Email local part all digits (e.g. `20210001@gordoncollege.edu.ph`) → `student`; otherwise → `faculty` at signup.
- `program_chair` and `dean` roles are assigned by an administrator/Dean (via `admin_set_user_role` RPC or Supabase Dashboard SQL).
- **Dean** — sees all programs; uses `FacultyDashboard` shell → renders `AdminContent` with `viewerRole="dean"`.
- **Program Chair** — scoped to their `profiles.program`; uses same shell → renders `AdminContent` with `viewerRole="program_chair" viewerProgram={...}`.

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
