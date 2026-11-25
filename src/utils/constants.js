// ============================================================
// FACS Application Constants — single source of truth
// ============================================================

export const APP_NAME = 'Askademic';
export const APP_FULL_NAME = 'Askademic';
export const APP_SHORT = 'Askademic';

// Philippine name prefixes (grouped) — General/Civil + Academic only
export const PH_PREFIXES = {
  'General / Civil': ['Mr.', 'Ms.', 'Mrs.'],
  'Academic': ['Dr.', 'Prof.'],
};

// Philippine name suffixes (grouped) — Military/Government removed
export const PH_SUFFIXES = {
  'Generational': ['Jr.', 'Sr.', 'II', 'III', 'IV', 'V'],
  'Doctoral': ['Ph.D.', 'Ed.D.', 'D.B.A.', 'D.M.', 'D.Sc.', 'D.Eng.', 'M.D.', 'J.D.', 'LL.D.'],
  'Masters': ['M.A.', 'M.S.', 'M.B.A.', 'M.Ed.', 'M.Eng.', 'M.P.A.', 'LL.M.', 'M.P.H.', 'MCSC', 'MSIT'],
  'Professional Licenses': ['CPA', 'RN', 'RPh', 'RMT', 'PT', 'OD', 'Engr.', 'Arch.', 'Atty.', 'LPT', 'PME', 'BSMT'],
};

// Consultation type options
export const CONSULTATION_TYPES = [
  'General',
  'Thesis / Capstone',
  'Grade Appeal',
  'Academic Advising',
  'Enrollment Concern',
  'Scholarship',
  'Personal / Guidance',
];

// Days of the week for schedule forms
export const SCHEDULE_DAYS = ['Monday', 'Tuesday', 'Wednesday',  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
];

export const FACULTY_TITLES = {
  'Academic': ['Instructor', 'Assistant Professor', 'Associate Professor', 'Professor', 'Lecturer'],
  'Administrative': ['Department Head', 'Dean', 'Registrar', 'Director', 'Chairperson']
};

export const ROOM_NUMBERS = [
  "TBA",
  "Online",
  ...Array.from({ length: 201 }, (_, i) => String(300 + i))
];

// Request status labels
export const STATUS_LABELS = {
  Pending:     { label: 'Pending',      icon: '⏳', color: '#ca8a04', bg: '#fef9c3' },
  Approved:    { label: 'Approved',     icon: '✅', color: '#16a34a', bg: '#dcfce7' },
  Declined:    { label: 'Declined',     icon: '❌', color: '#dc2626', bg: '#fee2e2' },
  Completed:   { label: 'Closed',       icon: '🎓', color: '#ea580c', bg: '#fff7ed' },
  Cancelled:   { label: 'Cancelled',    icon: '🚫', color: '#64748b', bg: '#f1f5f9' },
  Expired:     { label: 'Expired',      icon: '⌛', color: '#9ca3af', bg: '#f3f4f6' },
  Rescheduling:{ label: 'Rescheduling', icon: '📅', color: '#7c3aed', bg: '#ede9fe' },
};

export const statusLabel = (status) => STATUS_LABELS[status]?.label || status;

export const INSTITUTION_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  COMPLETED: 'Completed',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
});
export const INSTITUTION_BADGE_STATUSES = [INSTITUTION_STATUS.APPROVED, INSTITUTION_STATUS.COMPLETED];
export const INSTITUTION_STATUS_FILTERS = ['All', ...Object.values(INSTITUTION_STATUS).filter(s => s !== INSTITUTION_STATUS.PENDING)];

// Institution calendar uses "Completed" where STATUS_LABELS shows "Closed" (which collides with institution closures)
export const institutionStatusLabel = (status) => (status === INSTITUTION_STATUS.COMPLETED ? 'Completed' : statusLabel(status));

export const DEAN_CLOSE_RANGE_MAX_DAYS = 31;

export const EVALUABLE_OUTCOMES = ['completed', 'no_show_faculty'];

export const ACTIVE_REQUEST_STATUSES = ['Pending', 'Approved', 'Rescheduling'];

export const canEvaluate = (r) => r?.status === 'Completed' && EVALUABLE_OUTCOMES.includes(r.completionStatus);

// Max active requests per student
export const MAX_ACTIVE_REQUESTS = 2;

// All supported user roles
export const ALL_ROLES = ['student', 'faculty', 'program_chair', 'dean'];

export const DEPARTMENTS = ['CCS', 'IT', 'EMC'];

// Completion outcome statuses (written to requests.completion_status)
export const COMPLETION_STATUSES = {
  completed:        { label: 'Held',             color: '#16a34a', bg: '#dcfce7', border: '#86efac' },
  no_show_student:  { label: 'Student No-Show',  color: '#b45309', bg: '#fef3c7', border: '#fcd34d' },
  no_show_faculty:  { label: 'Faculty No-Show',  color: '#b91c1c', bg: '#fee2e2', border: '#fca5a5' },
  rescheduled:      { label: 'Needs Follow-up',  color: '#6d28d9', bg: '#ede9fe', border: '#c4b5fd' },
};
