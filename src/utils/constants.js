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

// Unified solid non-pastel status palette (zero color overlap)
export const STATUS_COLOR_HEX = {
  Approved:          '#15803D',
  Pending:           '#A16207',
  Declined:          '#DC2626',
  Completed:         '#475569',
  Cancelled:         '#BE185D',
  'Follow-up':       '#7C3AED',
  Rescheduling:      '#7C3AED',
  Expired:           '#78350F',
  InstitutionClosed: '#1E3A8A',
};

export const STATUS_BADGE_STYLES = {
  Approved:     { bg: STATUS_COLOR_HEX.Approved,     color: '#ffffff', border: STATUS_COLOR_HEX.Approved },
  Pending:      { bg: STATUS_COLOR_HEX.Pending,      color: '#ffffff', border: STATUS_COLOR_HEX.Pending },
  Declined:     { bg: STATUS_COLOR_HEX.Declined,     color: '#ffffff', border: STATUS_COLOR_HEX.Declined },
  Completed:    { bg: STATUS_COLOR_HEX.Completed,    color: '#ffffff', border: STATUS_COLOR_HEX.Completed },
  Cancelled:    { bg: STATUS_COLOR_HEX.Cancelled,    color: '#ffffff', border: STATUS_COLOR_HEX.Cancelled },
  'Follow-up':  { bg: STATUS_COLOR_HEX['Follow-up'], color: '#ffffff', border: STATUS_COLOR_HEX['Follow-up'] },
  Rescheduling: { bg: STATUS_COLOR_HEX.Rescheduling, color: '#ffffff', border: STATUS_COLOR_HEX.Rescheduling },
  Expired:      { bg: STATUS_COLOR_HEX.Expired,      color: '#ffffff', border: STATUS_COLOR_HEX.Expired },
};

export const AVAILABILITY_COLORS = {
  Available:       '#15803D',
  'In a meeting':  '#A16207',
  Busy:            '#DC2626',
  Unavailable:     '#BE185D',
  'Out of office': '#475569',
};

// Request status labels
export const STATUS_LABELS = {
  Pending:      { label: 'Pending',      icon: '⏳', color: '#ffffff', bg: STATUS_COLOR_HEX.Pending },
  Approved:     { label: 'Approved',     icon: '✅', color: '#ffffff', bg: STATUS_COLOR_HEX.Approved },
  Declined:     { label: 'Declined',     icon: '❌', color: '#ffffff', bg: STATUS_COLOR_HEX.Declined },
  Completed:    { label: 'Closed',       icon: '🎓', color: '#ffffff', bg: STATUS_COLOR_HEX.Completed },
  Cancelled:    { label: 'Cancelled',    icon: '🚫', color: '#ffffff', bg: STATUS_COLOR_HEX.Cancelled },
  Expired:      { label: 'Expired',      icon: '⌛', color: '#ffffff', bg: STATUS_COLOR_HEX.Expired },
  Rescheduling: { label: 'Rescheduling', icon: '📅', color: '#ffffff', bg: STATUS_COLOR_HEX.Rescheduling },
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
  completed:        { label: 'Held',             color: '#ffffff', bg: '#15803D', border: '#15803D' },
  no_show_student:  { label: 'Student No-Show',  color: '#ffffff', bg: '#A16207', border: '#A16207' },
  no_show_faculty:  { label: 'Faculty No-Show',  color: '#ffffff', bg: '#DC2626', border: '#DC2626' },
  rescheduled:      { label: 'Needs Follow-up',  color: '#ffffff', bg: '#7C3AED', border: '#7C3AED' },
};
