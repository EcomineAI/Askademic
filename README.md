# Askademic: Faculty Appointment & Consultation System
**Gordon College — CCS Faculty Consultation Hours System**

A real-time system designed to record and display the consultation availability of CCS faculty members at Gordon College. **Askademic** helps bridge the gap between students and instructors, ensuring that consultation hours are predictable and convenient.

## Meet the Team
![June A.](https://img.shields.io/badge/June-red?style=for-the-badge)
![Erica M.](https://img.shields.io/badge/Erica%20M.-purple?style=for-the-badge)
![Erica C.](https://img.shields.io/badge/Erica%20C.-pink?style=for-the-badge)

---

## The Mission
### Problem Statement
Consultation between students and instructors is critical. However, actual availability often deviates from the announced schedule, causing students to wait for long periods or travel to campus unnecessarily.

### Goals
- **Improve** the faculty consultation process for the CCS Department.
- **Provide** a reliable real-time system for students to check availability.
- **Reduce** time wasted due to uncertainty.

### Vision
Create a centralized management system that reduces uncertainty by providing real-time access to consultation data.

---

## Tech Stack
- **Frontend:** [React](https://react.dev/) 19 + JSX, [React Router](https://reactrouter.com/) 7, [Framer Motion](https://www.framer.com/motion/), [Sonner](https://sonner.emilkowal.ski/)
- **Build Tool:** [Vite](https://vitejs.dev/) 8 + `vite-plugin-pwa`
- **Backend:** [Supabase](https://supabase.com/) (PostgreSQL, Auth, Realtime, RLS, RPCs)
- **Icons:** [Lucide React](https://lucide.dev/)
- **Styling:** Custom Vanilla CSS (Light-mode only, unified solid high-contrast status palette, mobile responsive)

## Core Features
- **Unified Login & 4-Role Architecture:** One login page (`@gordoncollege.edu.ph`) for `student`, `faculty`, `program_chair`, and `dean`. Role is read from `profiles.role` via `useAuth()`. Includes `ConnectionBanner` offline/reconnect feedback, cached-profile resilience on weak networks, and a session-expired notice on `LoginPage` (`markManualLogout()` distinguishes manual sign-outs from unexpected expiry).
- **Dean & Program Chair Dual-Role Workspace:** Both roles share `FacultyDashboard` with a hover-expandable dual-section sidebar (`College management` / `Program management` + `Your instructor workplace`), consolidated Personal / Institution calendar view toggle, and top-right availability control on Instructor Workplace tabs. Program Chairs are scoped to their department (`CCS`, `IT`, `EMC`); Deans view all programs, reassign roles securely via the `admin_set_user_role` RPC (`updateUserRole()`), and manage institution-wide blocked dates.
- **Evaluations, Anonymization & COI Guard:** Students submit 1–5 star post-consultation evaluations (`completed` / `no_show_faculty` outcomes). Ratings display anonymized sequential Student IDs (`Student #N` backed by `profiles.user_number`), support CSV and printable PDF export, and enforce a **Dean Conflict-of-Interest (COI) guard** in both UI and `dean_submit_intervention` RPC so a Dean cannot add intervention notes on their own consultations.
- **Reports & Analytics:** Dean and Program Chair Reports include live month-picker filtering, Monthly CSV export, and filtered CSV export (with a separate filtered CSV export on the Appointments tab).
- **Student Dashboard & Multi-Pending Slot Booking:** View appointment metrics, browse real-time faculty availability (including `Out of office` badges), book or reschedule slots (respecting faculty OOO dates, Dean closures, and active-slot time cutoffs), filter past records via the `History ▾` dropdown (`All time` / `Last 30 days`), and add approved/follow-up consultations to Google Calendar (`GoogleCalendarButton`, zero-OAuth). Multiple students can submit competing `Pending` requests for a slot until `Approved` / `Completed` requests fill `max_slots`; approving a request automatically cancels competing `Pending` requests. Cross-student slot occupancy is fetched safely via the `get_claimed_slot_counts` RPC, with 4-week recurring lookahead in `computeNextSlot()`.
- **Faculty Schedule & Requests:** Full CRUD for recurring and one-time consultation slots with time/capacity/overlap validation, approve/decline/cancel request workflows, unread request tracking, and a 4-outcome Close Session modal (`completed`, `no_show_student`, `no_show_faculty`, `rescheduled`).
- **Availability & Auto-Reset Timer:** Faculty availability (`Available`, `Busy`, `In a meeting`, `Out of office`, `Unavailable`) syncs live to students and supports automatic reset timers (`End of day`, `30 min`, `1 hour`, `2 hours`) plus Out-of-Office (OOO) date ranges (setting an OOO range cancels active `Pending`/`Approved` bookings in that range, notifies affected students, and automatically sets/restores `Out of office` status when covering today).
- **Real-Time Sync & Notifications:** Live updates across dashboards and `NotificationCenter` via Supabase Realtime.
- **Shared UI & Accessibility:** Unified `SharedSettingsContent` (text size, reduced motion, dyslexia-friendly font, build info, plus archive shortcut and privacy summary for student/faculty roles), `SharedCalendarGrid`, `GoogleCalendarButton`, `ConnectionBanner`, `TermsModal` (scroll-gated), `LogoutConfirm`, and `ProfileEditModal`.

---

## Latest Updates (November 26, 2026) — Revisions, Slot Locking, Auth Resilience & Color Unification

- **Unified Solid Status Palette & Light-Mode Cleanup:** Centralized all status and availability colors in `src/utils/constants.js` (`STATUS_COLOR_HEX`, `STATUS_BADGE_STYLES`, `AVAILABILITY_COLORS`) with zero overlap, removed all leftover dark-mode CSS/code across `src/`, removed the redundant Overview availability card from `AdminContent`, and fixed Program Chair sidebar Flexbox title wrapping & hover scrollbar behavior.
- **Multi-Pending Slot Locking & RLS-Safe Occupancy:** Updated `submit_request_atomic` and `cancel_competing_requests` (`20261126_slot_booking_pending_and_completed.sql`) so only `Approved` / `Completed` bookings claim slot capacity while competing `Pending` requests auto-cancel on approval. Added `get_claimed_slot_counts` RPC (`20261126_slot_occupancy_rpc.sql`) and 4-week recurring lookahead in `computeNextSlot()` so students see accurate cross-student slot occupancy without relaxing per-student RLS.
- **Auth & Connection Resilience:** Added `ConnectionBanner` for offline/reconnect feedback, removed the manual 5-minute `refreshSession()` interval in `useAuth.js` in favor of Supabase's built-in `autoRefreshToken`, added `markManualLogout()`, and surfaced a session-expired notice on `LoginPage`.
- **Dean & Program Chair Redesign & Governance:** Added immutable `profiles.user_number` (`20261125_dean_coi_and_user_number.sql`) for anonymized `Student #N` labels on ratings, enforced the Dean Conflict-of-Interest (COI) guard on intervention notes, added CSV and printable PDF evaluation exports, added live month-picker filtering on Reports, consolidated the Personal/Institution calendar toggle, and added `GoogleCalendarButton` zero-OAuth calendar links.
- **Student & Faculty UX Polish:** Added `Out of office` faculty status badge, `History ▾` (`All time` / `Last 30 days`) dropdown on Student Appointments, and desktop/mobile responsiveness improvements.

See [UPDATES.md](./UPDATES.md) for the full non-technical changelog.

---

## Developer Setup

### 1. Supabase Database Setup
1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env` and fill in your credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
3. Follow **[SUPABASE_SETUP.md](./SUPABASE_SETUP.md)** and apply the SQL migrations in `supabase/migrations/`.

### 2. Install & Run
```bash
npm install   # Install dependencies
npm run dev   # Start dev server (Vite, port 5173)
npm run build # Production build -> dist/
```

### 3. Quick Start & Mobile Testing
- Windows quick start: double-click `start_gcas.bat`.
- Mobile/LAN testing via Cloudflare tunnel:
  ```bash
  python cloud.py
  ```

---

## Project Structure
```text
src/
├── App.jsx                                  # Route definitions + catch-all redirect
├── main.jsx                                 # Entry point, global CSS tokens, SW registration
├── components/
│   ├── ConnectionBanner.jsx                 # Global offline/reconnect status banner
│   ├── ErrorBoundary.jsx
│   ├── GoogleCalendarButton.jsx             # Zero-OAuth Add to Google Calendar button
│   ├── LogoutConfirm.jsx                    # Logout confirmation modal
│   ├── NotificationCenter.jsx               # Realtime notification panel
│   ├── ProfileEditModal.jsx                 # Shared profile editor
│   ├── ProtectedRoute.jsx                   # Auth + role route guard
│   ├── SharedCalendarGrid.jsx               # Shared calendar grid building block
│   ├── SharedSettingsContent.jsx            # Unified settings for all roles
│   ├── TermsModal.jsx                       # Scroll-gated terms popup
│   └── UpdatePrompt.jsx                     # PWA update prompt
├── hooks/
│   ├── useAuth.js                           # Auth context, profile role loader, markManualLogout
│   ├── useNetworkStatus.js                  # Online/offline status
│   └── useProfile.jsx                       # Shared profile context/helpers
├── pages/
│   ├── Login/
│   │   └── LoginPage.jsx                    # Unified @gordoncollege.edu.ph login + session-expired notice
│   ├── student/
│   │   ├── StudentDashboard.jsx             # Student shell + tabs
│   │   ├── DashboardContent.jsx
│   │   ├── FacultyContent.jsx               # Browse + book consultation slots
│   │   ├── AppointmentsContent.jsx          # Active, History (All time / 30d), reschedule, cancel
│   │   ├── CalendarPage.jsx                 # Student calendar view
│   │   └── WelcomeContent.jsx
│   ├── faculty/
│   │   ├── FacultyDashboard.jsx             # Shared shell for faculty, program_chair, dean
│   │   ├── FacultyDashboardContent.jsx      # Overview + pending/upcoming actions
│   │   ├── FacultyRequestsContent.jsx       # Requests management + close session
│   │   ├── FacultyCalendarPage.jsx          # Personal/Institution calendar, schedule CRUD, OOO, Dean closures
│   │   └── FacultyAboutContent.jsx
│   ├── admin/
│   │   └── AdminContent.jsx                 # Dean & Program Chair management panel (Overview, Appointments, Reports, Ratings; Feedback for PC only)
│   ├── dean/
│   │   └── DeanDashboard.jsx                # Re-exports FacultyDashboard
│   ├── program-chair/
│   │   └── ProgramChairDashboard.jsx        # Re-exports FacultyDashboard
│   └── shared/
│       ├── index.js                         # Barrel export
│       ├── README.md
│       └── components/
│           ├── AppointmentDetailsModal.jsx  # Read-only appointment detail modal
│           └── ArchiveContent.jsx           # Archived appointments view
├── supabase/
│   ├── supabase.js                          # Client init + ensureProfile
│   ├── api.js                               # Centralized DB & RPC queries + computeNextSlot
│   ├── realtime.js                          # WebSocket subscription helpers
│   └── ux.js                                # Toasts, skeletons, optimistic, latency
└── utils/
    ├── authUtils.js
    ├── constants.js                         # Unified status/availability colors, labels, limits
    ├── dateUtils.js
    └── calendarExport.js                    # Zero-OAuth Google Calendar URL builder

supabase/
└── migrations/
    ├── 20261027_prevent_overbooking.sql
    ├── 20261106_dean_blocked_dates.sql
    ├── 20261121_harden_rls_rpcs_and_dean_role_change.sql
    ├── 20261125_dean_coi_and_user_number.sql
    ├── 20261126_slot_booking_pending_and_completed.sql
    └── 20261126_slot_occupancy_rpc.sql
```

---
*Developed for Gordon College CCS Department.*
