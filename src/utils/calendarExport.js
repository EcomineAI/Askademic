const TIMEZONE = 'Asia/Manila';

const parseTime24 = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  const match12 = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2] || '0');
    const mer = match12[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return { h, m };
  }
  const match24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    return { h: Number(match24[1]), m: Number(match24[2]) };
  }
  return null;
};

const extractTimesFromRange = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return { start: null, end: null };
  const parts = timeStr.split(/\s*(?:-|–|—|\bto\b)\s*/i).map(p => p.trim()).filter(Boolean);
  return {
    start: parseTime24(parts[0]),
    end: parseTime24(parts[1]),
  };
};

const pad2 = (n) => String(n).padStart(2, '0');

const nextDayCompact = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}${pad2(next.getUTCMonth() + 1)}${pad2(next.getUTCDate())}`;
};

const formatCompactDate = (dateStr) => dateStr.replace(/-/g, '');

const formatCompactDateTime = (dateStr, t) =>
  `${formatCompactDate(dateStr)}T${pad2(t.h)}${pad2(t.m)}00`;

export const canExportToCalendar = (app) =>
  (app?.status === 'Approved' && !!app?.date) ||
  (app?.status === 'Follow-up' && !!app?.date) ||
  (app?.status === 'Completed' && app?.completionStatus === 'rescheduled' && !!app?.followupDate);

export const buildAppointmentCalendarPayload = (app, role = 'student') => {
  const isRescheduledFollowup = app?.status === 'Completed' && app?.completionStatus === 'rescheduled';
  const isFollowup = app?.status === 'Follow-up' || isRescheduledFollowup;
  const date = (isRescheduledFollowup ? app?.followupDate : app?.date) || '';

  const parsedRange = extractTimesFromRange(app?.time);
  const start = (!isRescheduledFollowup ? parseTime24(app?.startTime) : null) || (!isRescheduledFollowup ? parsedRange.start : null);
  let end = (!isRescheduledFollowup ? parseTime24(app?.endTime) : null) || (!isRescheduledFollowup ? parsedRange.end : null);

  let allDay = false;
  let startTime = start;
  let endTime = end;

  if (!startTime) {
    if (isFollowup) {
      allDay = true;
    } else {
      startTime = { h: 8, m: 0 };
      endTime = { h: 9, m: 0 };
    }
  } else if (!endTime) {
    const endMins = startTime.h * 60 + startTime.m + 30;
    endTime = { h: Math.floor(endMins / 60) % 24, m: endMins % 60 };
  }

  const otherParty = role === 'student'
    ? (app?.name || app?.facultyName || 'Faculty')
    : (app?.name || app?.studentName || 'Student');

  const prefix = isFollowup ? 'Follow-up Consultation with' : 'Askademic Consultation with';
  const title = `${prefix} ${otherParty}${app?.subject ? ` – ${app.subject}` : ''}`;

  const rawRoom = (app?.room || '').trim();
  const location = !rawRoom
    ? 'Gordon College CCS'
    : /^(online|tba)$/i.test(rawRoom)
      ? rawRoom
      : `Room ${rawRoom}`;

  const detailLines = [
    app?.subject && `Subject: ${app.subject}`,
    app?.consultationType && `Type: ${app.consultationType}`,
    role === 'faculty' && app?.studentNo && `Student ID: ${app.studentNo}`,
    role === 'faculty' && app?.section && `Section: ${app.section}`,
    app?.details && `Student Notes: ${app.details}`,
    app?.facultyNote && `Faculty Note: ${app.facultyNote}`,
  ].filter(Boolean);

  return {
    isFollowup,
    date,
    allDay,
    startTime,
    endTime,
    title,
    location,
    details: detailLines.join('\n'),
  };
};

export const buildGoogleCalendarUrl = (app, role = 'student') => {
  const payload = buildAppointmentCalendarPayload(app, role);
  const dates = payload.allDay
    ? `${formatCompactDate(payload.date)}/${nextDayCompact(payload.date)}`
    : `${formatCompactDateTime(payload.date, payload.startTime)}/${formatCompactDateTime(payload.date, payload.endTime)}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: payload.title,
    dates,
    ctz: TIMEZONE,
    details: payload.details,
    location: payload.location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
