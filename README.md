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
- **Frontend:** [React](https://react.dev/) 19 + JSX
- **Build Tool:** [Vite](https://vitejs.dev/) 8
- **Backend:** [Supabase](https://supabase.com/) (PostgreSQL, Auth, Realtime, RLS, RPCs)
- **Icons:** [Lucide React](https://lucide.dev/)
- **Styling:** Custom Vanilla CSS (Light-mode default, dark mode toggle, mobile responsive)

## Core Features
- **Unified Login & 4-Role Architecture:** One login page (`@gordoncollege.edu.ph`) for `student`, `faculty`, `program_chair`, and `dean`. Role is read from `profiles.role` via `useAuth()`.
- **Dean Role Management:** Deans can reassign user roles securely through the `admin_set_user_role` RPC (`updateUserRole()`), while direct `profiles.role` edits are blocked at the database level.
- **Program Chair & Dean Dashboards:** Program Chairs view faculty, students, appointments, and feedback scoped to their department (`CCS`, `IT`, `EMC`); Deans view all programs and manage institution-wide blocked dates.
- **Student Dashboard & Booking:** View appointment metrics, browse real-time faculty availability, book or reschedule slots (respecting faculty OOO dates, Dean closures, and active-slot time cutoffs), and submit 1–5 star post-consultation evaluations.
- **Faculty Schedule & Requests:** Full CRUD for recurring and one-time consultation slots with time/capacity/overlap validation, approve/decline/cancel request workflows, unread request tracking, and a 4-outcome Close Session modal (`completed`, `no_show_student`, `no_show_faculty`, `rescheduled`).
- **Availability & Auto-Reset Timer:** Faculty availability (`Available`, `Busy`, `Unavailable`) syncs live to students and supports automatic reset timers (`End of day`, `30 min`, `1 hour`, `2 hours`) plus Out-of-Office (OOO) date ranges.
- **Real-Time Sync & Notifications:** Live updates across dashboards and `NotificationCenter` via Supabase Realtime.
- **Shared UI & Accessibility:** Unified `SharedSettingsContent` (dark mode, text size, reduced motion, dyslexia-friendly font), `SharedCalendarGrid`, `TermsModal` (scroll-gated), `LogoutConfirm`, and `ProfileEditModal`.

---

## Latest Updates (November 21, 2026) — QA Fixes & Database Hardening

- **Booking & Reschedule Guards:** Reschedule and booking strips now respect Dean institution-wide blocked dates, disable today's already-ended time slots, display the accurate submitted date in booking receipts, and block deactivated accounts from rescheduling.
- **Faculty Scheduling & Status Fixes:** Added slot time/capacity/overlap validation in `FacultyCalendarPage`, implemented the availability auto-reset timer, added a Cancel confirmation modal with reason on upcoming dashboard appointments, and wired unread request seen tracking.
- **Dean & Program Chair Polish:** Fixed mobile bottom navigation and drawer visibility for Dean/Program Chair roles, routed notification deep-links to Overview, replaced hardcoded `'CCS'` department values in faculty performance tables, and wired Dean role updates through `admin_set_user_role`.
- **Routing & Cleanup:** Added catch-all `*` route redirect to `/`, removed unused stub routes/files (`StudentRequest.jsx`, `FacultyManage.jsx`, `SettingsContent.jsx`), dropped unused Supabase tables (`waitlist`, `activity_log`) and orphaned functions, and hardened RLS policies and `SECURITY DEFINER` RPCs.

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
│   ├── ErrorBoundary.jsx
│   ├── LogoutConfirm.jsx                    # Logout confirmation modal
│   ├── NotificationCenter.jsx               # Realtime notification panel
│   ├── ProfileEditModal.jsx                 # Shared profile editor
│   ├── ProtectedRoute.jsx                   # Auth + role route guard
│   ├── SharedCalendarGrid.jsx               # Shared calendar grid building block
│   ├── SharedSettingsContent.jsx            # Unified settings for all roles
│   ├── TermsModal.jsx                       # Scroll-gated terms popup
│   └── UpdatePrompt.jsx                     # PWA update prompt
├── hooks/
│   ├── useAuth.js                           # Auth state + profile role loader
│   ├── useNetworkStatus.js                  # Online/offline status
│   └── useProfile.jsx                       # Shared profile context/helpers
├── pages/
│   ├── Login/
│   │   └── LoginPage.jsx                    # Unified @gordoncollege.edu.ph login
│   ├── student/
│   │   ├── StudentDashboard.jsx             # Student shell + tabs
│   │   ├── DashboardContent.jsx
│   │   ├── FacultyContent.jsx               # Browse + book consultation slots
│   │   ├── AppointmentsContent.jsx          # Active, history, reschedule, cancel
│   │   ├── CalendarPage.jsx                 # Student calendar view
│   │   └── WelcomeContent.jsx
│   ├── faculty/
│   │   ├── FacultyDashboard.jsx             # Shared shell for faculty, program_chair, dean
│   │   ├── FacultyDashboardContent.jsx      # Overview + pending/upcoming actions
│   │   ├── FacultyRequestsContent.jsx       # Requests management + close session
│   │   ├── FacultyCalendarPage.jsx          # Calendar, schedule CRUD, OOO, Dean closures
│   │   └── FacultyAboutContent.jsx
│   ├── admin/
│   │   └── AdminContent.jsx                 # Dean & Program Chair management panel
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
│   ├── api.js                               # Centralized DB & RPC queries
│   ├── realtime.js                          # WebSocket subscription helpers
│   └── ux.js                                # Toasts, skeletons, optimistic, latency
└── utils/
    ├── authUtils.js
    ├── constants.js
    ├── dateUtils.js
    └── calendarExport.js

supabase/
└── migrations/
    ├── 20261027_prevent_overbooking.sql
    ├── 20261106_dean_blocked_dates.sql
    └── 20261121_harden_rls_rpcs_and_dean_role_change.sql
```

---
*Developed for Gordon College CCS Department.*
