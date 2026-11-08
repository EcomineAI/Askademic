// ============================================================
// G-CAS Date & Time Utilities
// All time displays go through here — single source of truth.
// ============================================================

/**
 * Returns up to two initials from a display name.
 * "June Vic Abello" → "JV"  |  "Erica Monton" → "EM"  |  "Admin" → "A"
 */
export const getInitials = (name) => {
  if (!name) return '?';
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0][0].toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

/**
 * Formats a 24-hour time string to 12-hour AM/PM.
 * "14:30:00" → "2:30 PM"
 * "07:00" → "7:00 AM"
 */
export const formatTime = (timeStr) => {
  if (!timeStr) return 'TBD';
  const [h, m] = String(timeStr).split(':');
  const hour = parseInt(h, 10);
  const ampm = hour < 12 ? 'AM' : 'PM';
  const h12 = hour % 12 || 12;
  return `${h12}:${m} ${ampm}`;
};

/**
 * Formats a time range as "7:00 AM – 8:00 AM"
 */
export const formatTimeRange = (startTime, endTime) => {
  return `${formatTime(startTime)} – ${formatTime(endTime)}`;
};

/**
 * Returns { time, ampm } parts for styled display.
 * Use with TimeDisplay component for color-coded AM/PM badge.
 */
export const parseTimeParts = (timeStr) => {
  if (!timeStr) return { time: 'TBD', ampm: '' };
  const [h, m] = String(timeStr).split(':');
  const hour = parseInt(h, 10);
  const ampm = hour < 12 ? 'AM' : 'PM';
  const h12 = hour % 12 || 12;
  return { time: `${h12}:${m}`, ampm };
};

/**
 * "2026-05-08" → "May 8, 2026"
 */
export const formatDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  try {
    // Parse as local date to avoid timezone offset shifts
    const [year, month, day] = dateStr.split('-').map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

/**
 * "2026-05-08" → "Thu, May 8"  (short version for cards)
 */
export const formatDateShort = (dateStr) => {
  if (!dateStr) return 'TBD';
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

/**
 * ISO timestamp → "May 8, 2026 · 2:30 PM"
 */
export const formatDateTime = (isoStr) => {
  if (!isoStr) return 'TBD';
  try {
    const d = new Date(isoStr);
    const date = d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${date} · ${time}`;
  } catch {
    return isoStr;
  }
};

/**
 * Returns a relative time string: "2 min ago", "3h ago", "May 8"
 */
export const formatRelativeTime = (isoStr) => {
  if (!isoStr) return '';
  try {
    const now = new Date();
    const then = new Date(isoStr);
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return formatDateShort(isoStr.split('T')[0]);
  } catch {
    return '';
  }
};

export const formatTimeAgo = formatRelativeTime;

/**
 * Short 12-hour format: "14:00" → "2 PM", "14:30" → "2:30 PM"
 * Drops ":00" for whole hours for compact display in cards and calendars.
 */
export const fmt12 = (timeStr) => {
  if (!timeStr) return '';
  const [h, m] = String(timeStr).split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return m === 0 ? `${hour} ${ampm}` : `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
};

// Day-of-week name → index (0 = Sunday)
const DAY_INDEX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

/**
 * Returns the next upcoming date (YYYY-MM-DD) for a given day name.
 * If today is that day it returns today.
 */
export const nextDateForDay = (dayName) => {
  const today = new Date();
  const target = DAY_INDEX[dayName] ?? 1;
  const diff = (target - today.getDay() + 7) % 7;
  const d = new Date(today);
  d.setDate(today.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Builds a Google Calendar "Add Event" URL.
 * startTime / endTime are "HH:MM" or "HH:MM:SS" strings.
 * date is "YYYY-MM-DD".
 */
export const buildGcalUrl = ({ title, date, startTime, endTime, details = '', location = '' }) => {
  const fmt = (d, t) => {
    const [h, m] = t.split(':');
    return `${d.replace(/-/g, '')}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  };
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${fmt(date, startTime)}/${fmt(date, endTime)}`,
    details,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/**
 * Calculates a specific student's time window within a larger slot.
 * Example: 07:30 - 08:30 with 4 slots. Student index 1 (2nd) gets 07:45 - 08:00.
 */
export const calculateStudentSlot = (startTime, endTime, maxSlots, studentIndex) => {
  if (!startTime || !endTime || maxSlots <= 1) return formatTimeRange(startTime, endTime);
  
  try {
    const parse = (t) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };
    
    const startMins = parse(startTime);
    const endMins = parse(endTime);
    const totalMins = endMins - startMins;
    const durationPerSlot = Math.floor(totalMins / maxSlots);
    
    const studentStartMins = startMins + (studentIndex * durationPerSlot);
    const studentEndMins = studentStartMins + durationPerSlot;
    
    const toTimeStr = (mins) => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };
    
    return formatTimeRange(toTimeStr(studentStartMins), toTimeStr(studentEndMins));
  } catch {
    return formatTimeRange(startTime, endTime);
  }
};


export const withFollowupEvents = (requests) => {
  const extra = [];
  for (const r of requests) {
    if (r.status === 'Completed' && r.completionStatus === 'rescheduled' && r.followupDate) {
      extra.push({ ...r, id: `fu-${r.id}`, sourceId: r.id, date: r.followupDate, status: 'Follow-up', startTime: null, endTime: null, time: 'Follow-up', day: 'Follow-up', isFollowup: true });
    }
  }
  return extra.length ? [...requests, ...extra] : requests;
};

export const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const formatSlotLabel = (dateStr, startTime, endTime) => {
  let datePart = '';
  if (dateStr) {
    const [y, m, d] = String(dateStr).split('-').map(Number);
    datePart = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }
  let timePart = '';
  if (startTime && endTime) {
    const a = fmt12(startTime);
    const b = fmt12(endTime);
    timePart = a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
  } else if (startTime) {
    timePart = fmt12(startTime);
  }
  if (datePart && timePart) return `${datePart} at ${timePart}`;
  return datePart || timePart;
};
