# `src/pages/shared/` — Faculty + Student Shared Code

Anything used by **both** the faculty and student dashboards lives here.
Edit once → both sides update automatically.

## Files

- `index.js` — Barrel export (`export { default as AppointmentDetailsModal } from './components/AppointmentDetailsModal'`).
- `components/AppointmentDetailsModal.jsx` — Read-only appointment detail sheet shared across student and faculty views.
- `components/ArchiveContent.jsx` — Shared archived appointments view.

## Rules of thumb
1. If only ONE side uses it → keep it in `student/` or `faculty/`
2. If BOTH sides use it → move it here
3. Re-export shared components from `shared/index.js` when convenient so imports stay short:
   `import { AppointmentDetailsModal } from '../shared';`
