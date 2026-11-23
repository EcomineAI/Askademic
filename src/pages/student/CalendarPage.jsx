import { statusLabel } from '../../utils/constants';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { getInitials, withFollowupEvents, formatTimeRange } from '../../utils/dateUtils';
import { useAuth } from '../../hooks/useAuth';
import { getStudentRequests, getDeanBlockedDates, getAllFaculty } from '../../supabase/api';
import { subscribeToRequests } from '../../supabase/realtime';
import SharedCalendarGrid, {
  STATUS_STYLES,
  MONTH_NAMES,
  fmt12,
  calendarSharedStyles,
} from '../../components/SharedCalendarGrid';

const CalendarPage = ({ onTabChange, focusAppointmentId = null, focusDate = null, onFocusHandled }) => {
  const { user } = useAuth();
  const [rawRequests, setRequests] = useState([]);
  const requests = useMemo(() => withFollowupEvents(rawRequests), [rawRequests]);
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deanBlockedDatesSet, setDeanBlockedDatesSet] = useState(new Set());
  const [deanBlockedReasons, setDeanBlockedReasons] = useState({});
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [highlightedApptId, setHighlightedApptId] = useState(null);
  const [popover, setPopover] = useState(null);
  const [detailsGlow, setDetailsGlow] = useState(false);
  const pendingGlowRef = useRef(false);
  const detailsRef = useRef(null);

  // Deep-link from Dashboard week card → jump to that specific date
  useEffect(() => {
    if (!focusDate) return;
    const [y, m] = focusDate.split('-').map(Number);
    setCurrentDate(new Date(y, m - 1, 1));
    setSelectedDate(focusDate);
    pendingGlowRef.current = true;
    if (onFocusHandled) onFocusHandled();
  }, [focusDate]);

  // Fire glow only after data has loaded (not on skeleton)
  useEffect(() => {
    if (loading || !pendingGlowRef.current) return;
    pendingGlowRef.current = false;
    const scroll = setTimeout(() => {
      if (detailsRef.current) detailsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setDetailsGlow(true);
    }, 80);
    return () => clearTimeout(scroll);
  }, [loading]);

  // Deep-link from a notification click → jump to that appointment's date
  useEffect(() => {
    if (!focusAppointmentId || requests.length === 0) return;
    const target = requests.find(r => r.id === focusAppointmentId);
    if (!target || !target.date) return;
    const [y, m] = target.date.split('-').map(Number);
    setCurrentDate(new Date(y, m - 1, 1));
    setSelectedDate(target.date);
    setStatusFilter('All');
    setHighlightedApptId(target.id);
    if (onFocusHandled) onFocusHandled();
    setTimeout(() => {
      if (detailsRef.current) detailsRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const row = document.getElementById(`cal-appt-${target.id}`);
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const t = setTimeout(() => setHighlightedApptId(null), 3400);
    return () => clearTimeout(t);
  }, [focusAppointmentId, requests]);

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      const [data, deanBlocks, facData] = await Promise.all([
        getStudentRequests(user.id),
        getDeanBlockedDates(),
        getAllFaculty(),
      ]);
      setRequests(data);
      setFacultyList(facData || []);
      setDeanBlockedDatesSet(new Set((deanBlocks || []).map(d => d.date)));
      setDeanBlockedReasons(Object.fromEntries((deanBlocks || []).map(d => [d.date, d.reason])));
      setLoading(false);
    };
    fetchData();

    const unsub = subscribeToRequests(
      user.id,
      'student',
      setRequests,
      () => getStudentRequests(user.id)
    );
    return () => unsub();
  }, [user]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const startDay = new Date(year, month, 1).getDay();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => { setCurrentDate(new Date()); setSelectedDate(null); };

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const counts = {
    Approved:  requests.filter(r => r.status === 'Approved').length,
    Pending:   requests.filter(r => r.status === 'Pending').length,
    Declined:  requests.filter(r => r.status === 'Declined').length,
    Cancelled: requests.filter(r => r.status === 'Cancelled').length,
    Completed: requests.filter(r => r.status === 'Completed').length,
    'Follow-up': requests.filter(r => r.status === 'Follow-up').length,
  };

  const filteredRequests = statusFilter === 'All'
    ? requests
    : requests.filter(r => r.status === statusFilter);

  const selectedDayRequests = selectedDate
    ? requests
        .filter(r => r.date === selectedDate)
        .sort((a, b) => {
          const ta = a.startTime || a.time?.split(' - ')[0] || '00:00';
          const tb = b.startTime || b.time?.split(' - ')[0] || '00:00';
          return ta.localeCompare(tb);
        })
    : [];

  const selectedDayLabel = selectedDate
    ? (() => {
        const [y, m, d] = selectedDate.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
          weekday: 'long', month: 'long', day: 'numeric',
        });
      })()
    : '';

  const handleDayClick = (dateStr) => {
    setDetailsGlow(false);
    setSelectedDate(prev => {
      const next = prev === dateStr ? null : dateStr;
      if (next && window.innerWidth < 900) {
        setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      }
      return next;
    });
  };

  const getApptFilter = (status) => {
    if (status === 'Pending') return 'Pending';
    if (status === 'Approved') return 'Approved';
    if (status === 'Follow-up') return 'History';
    return 'History';
  };

  const openPopover = (e, r) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    let x = rect.left;
    let y = rect.bottom + 8;
    if (x + 295 > window.innerWidth) x = window.innerWidth - 300;
    if (y + 270 > window.innerHeight) y = rect.top - 275;
    setPopover({ request: r, x, y });
  };
  const closePopover = () => setPopover(null);

  useEffect(() => {
    if (!popover) return;
    const handler = (e) => { if (!e.target.closest('.sc-popover')) closePopover(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [popover]);

  // Skeleton cells shown while data loads
  const skeletonCells = Array.from({ length: 35 }, (_, i) => (
    <div key={`sk-${i}`} className="sc-day-skel">
      <div className="sc-skel sc-day-skel-num" />
    </div>
  ));

  // Build calendar cells using sc-* classes
  const cells = [];
  for (let i = 0; i < startDay; i++) {
    cells.push(<div key={`e-${i}`} className="sc-day-empty" />);
  }
  for (let d = 1; d <= totalDays; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayReqs = filteredRequests.filter(r => r.date === dateStr);
    const isToday    = dateStr === todayStr;
    const isSelected = dateStr === selectedDate;
    const isPast     = dateStr < todayStr;
    const hasHistory = isPast && requests.some(r => r.date === dateStr);
    const isDeanBlocked = deanBlockedDatesSet.has(dateStr);
    cells.push(
      <div
        key={d}
        className={`sc-day${isToday ? ' sc-day-today' : ''}${isSelected ? ' sc-day-selected' : ''}${isDeanBlocked ? ' sc-day-dean-blocked' : ''}${isPast && !hasHistory ? ' sc-day-past' : ''}${hasHistory ? ' sc-day-past-history' : ''}`}
        onClick={() => handleDayClick(dateStr)}
        role="button"
        tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && handleDayClick(dateStr)}
        aria-label={`${MONTH_NAMES[month]} ${d}${dayReqs.length > 0 ? `, ${dayReqs.length} appointment${dayReqs.length > 1 ? 's' : ''}` : ''}`}
      >
        <span className="sc-day-num">{d}</span>
        {dayReqs.length > 0 && (() => {
          const statusColors = { Approved: '#00c853', Pending: '#ffab00', Declined: '#ff1744', Cancelled: '#78909c', Completed: '#38bdf8', 'Follow-up': STATUS_STYLES['Follow-up'].border };
          const visible = dayReqs.slice(0, 2);
          const extra = dayReqs.length - visible.length;
          return (
            <>
              <div className="sc-pill-list">
                {visible.map((r, idx) => {
                  const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
                  return (
                    <div
                      key={r.id || idx}
                      className="sc-pill"
                      style={{ background: st.bg, color: st.color, borderColor: st.border, '--pill-dot': st.border }}
                      onClick={(e) => openPopover(e, r)}
                      title={`${r.name} · ${statusLabel(r.status)}`}
                    >
                      <span className="sc-pill-name">{r.name}</span>
                    </div>
                  );
                })}
                {extra > 0 && <div className="sc-pill-more">+{extra} more</div>}
              </div>
              <div className="sc-mobile-dots">
                {[...new Set(dayReqs.map(r => r.status))].slice(0, 3).map(s => (
                  <span key={s} className="sc-mobile-dot" style={{ background: statusColors[s] || '#9ca3af' }} />
                ))}
                {dayReqs.length > 1 && <span className="sc-mobile-count">{dayReqs.length}</span>}
              </div>
            </>
          );
        })()}
      </div>
    );
  }

  const activityItems = [
    { label: 'Approved',  key: 'Approved',  dotColor: '#00c853', badgeBg: '#dcfce7', badgeColor: '#14532d', filter: 'Approved' },
    { label: 'Pending',   key: 'Pending',   dotColor: '#d97706', badgeBg: '#fef3c7', badgeColor: '#7c5200', filter: 'Pending' },
    { label: 'Declined',  key: 'Declined',  dotColor: '#f87171', badgeBg: '#fee2e2', badgeColor: '#b91c1c', filter: 'History' },
    { label: 'Closed', key: 'Completed', dotColor: '#38bdf8', badgeBg: '#e0f2fe', badgeColor: '#0369a1', filter: 'History' },
    { label: 'Cancelled', key: 'Cancelled', dotColor: '#9ca3af', badgeBg: '#f3f4f6', badgeColor: '#374151', filter: 'History' },
    { label: 'Follow-up', key: 'Follow-up', dotColor: '#8b5cf6', badgeBg: '#ede9fe', badgeColor: '#5b21b6', filter: 'History' },
  ];

  const legendItems = [
    { color: '#00c853', label: 'Approved' },
    { color: '#ffab00', label: 'Pending' },
    { color: '#ff1744', label: 'Declined' },
    { color: '#38bdf8', label: 'Closed' },
    { color: '#8b5cf6', label: 'Follow-up' },
    { color: '#78909c', label: 'Cancelled' },
    { color: '#dc2626', label: 'Institution Closed' },
  ];

  return (
    <div className="sc-wrapper">
      <style>{calendarSharedStyles}</style>
      <style>{`
        .sc-day-dean-blocked { cursor: pointer !important; }
        @keyframes detailsGlowPulse {
          0%   { box-shadow: 0 0 0 2px #1a2d5a, 0 4px 20px rgba(26,45,90,0.18); }
          50%  { box-shadow: 0 0 0 4px #1a2d5a, 0 6px 28px rgba(26,45,90,0.32); }
          100% { box-shadow: 0 0 0 2px #1a2d5a, 0 4px 20px rgba(26,45,90,0.18); }
        }
        @keyframes detailsGlowFade {
          from { box-shadow: 0 0 0 2px #1a2d5a, 0 4px 20px rgba(26,45,90,0.18); border-color: #1a2d5a; }
          to   { box-shadow: none; border-color: #c5d0f0; }
        }
        .sc-details-glow {
          border-color: #1a2d5a !important;
          animation: detailsGlowPulse 0.9s ease-in-out 3, detailsGlowFade 0.5s ease 2.7s forwards;
        }
        .sc-details-section {
          border-color: #c5d0f0 !important;
        }
      `}</style>
      <div className="sc-layout">

        {/* ── Left: Calendar grid (shared component) ── */}
        <SharedCalendarGrid
          year={year}
          month={month}
          todayStr={todayStr}
          selectedDate={selectedDate}
          statusFilter={statusFilter}
          filterOptions={['All', 'Approved', 'Pending']}
          cells={loading ? skeletonCells : cells}
          legendItems={legendItems}
          onPrev={prevMonth}
          onNext={nextMonth}
          onToday={goToday}
          onFilterChange={setStatusFilter}
        />

        {/* ── Pill popover ── */}
        {popover && (() => {
          const r = popover.request;
          const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
          const timeLabel = r.startTime && r.endTime
            ? `${fmt12(r.startTime)} – ${fmt12(r.endTime)}`
            : r.time || 'TBD';
          return (
            <>
              <div className="sc-popover-overlay" onClick={closePopover} />
              <div className="sc-popover" style={{ left: popover.x, top: popover.y }}>
                <div className="sc-popover-header">
                  <span className="sc-popover-title">{r.name}</span>
                  <button className="sc-popover-close" onClick={closePopover}>×</button>
                </div>
                <div className="sc-popover-row">
                  <span className="sc-popover-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>
                    {statusLabel(r.status)}
                  </span>
                </div>
                <div className="sc-popover-row">{timeLabel}</div>
                {r.subject && <div className="sc-popover-row" style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{r.subject}</div>}
                <button
                  className="sc-popover-action"
                  onClick={() => { closePopover(); onTabChange('Appointments', getApptFilter(r.status), r.sourceId || r.id); }}
                >
                  View Details
                </button>
              </div>
            </>
          );
        })()}

        {/* ── Right: Sidebar ── */}
        <div className="sc-right">
          <button className="sc-cta-btn" onClick={() => onTabChange('Faculty')}>
            + Book Appointment
          </button>

          {/* Activity */}
          <div className="sc-section">
            <div className="sc-section-title">Activity</div>
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="sc-skel-activity-row">
                  <div className="sc-skel sc-skel-dot" />
                  <div className="sc-skel sc-skel-label" />
                  <div className="sc-skel sc-skel-badge" />
                </div>
              ))
            ) : (
              activityItems.map(({ label, key, dotColor, badgeBg, badgeColor, filter }) => (
                <button
                  key={key}
                  className="sc-activity-card"
                  onClick={() => onTabChange('Appointments', filter)}
                >
                  <div className="sc-activity-label">
                    <span className="sc-activity-dot" style={{ background: dotColor }} />
                    {label}
                  </div>
                  <span className="sc-count-badge" style={{ background: badgeBg, color: badgeColor }}>
                    {counts[key]}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Day detail */}
          {selectedDate && (
            <div
              className={`sc-section sc-details-section${detailsGlow ? ' sc-details-glow' : ''}`}
              ref={detailsRef}
            >
              <div className="sc-section-title">{selectedDayLabel}</div>
              {deanBlockedDatesSet.has(selectedDate) && (
                <div style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', borderLeft: '4px solid #dc2626', borderRadius: 8, padding: '0.7rem 0.85rem', fontSize: '0.84rem', marginBottom: '0.6rem' }}>
                  <strong>Institution closed.</strong>{deanBlockedReasons[selectedDate] && <> — <em>{deanBlockedReasons[selectedDate]}</em></>}
                </div>
              )}
              {selectedDayRequests.length === 0 ? (
                deanBlockedDatesSet.has(selectedDate) ? null : (
                  <div className="sc-detail-empty">
                    <CalendarDays size={22} strokeWidth={1.5} />
                    <p>No appointments on this day.</p>
                  </div>
                )
              ) : (
                selectedDayRequests.map((r, idx) => {
                  const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
                  const timeLabel = r.startTime && r.endTime
                    ? `${fmt12(r.startTime)} – ${fmt12(r.endTime)}`
                    : r.time || 'TBD';
                  return (
                    <div
                      key={r.id || idx}
                      id={`cal-appt-${r.id}`}
                      className={`sc-appt-card${highlightedApptId === r.id ? ' sc-appt-card-highlight' : ''}`}
                    >
                      <div className="sc-appt-card-header">
                        <div className="sc-appt-avatar">
                          <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{getInitials(r.name)}</span>
                        </div>
                        <div className="sc-appt-info">
                          <div className="sc-appt-name">{r.name}</div>
                          <div className="sc-appt-time">{timeLabel}</div>
                        </div>
                        <span
                          className="sc-appt-badge"
                          style={{ background: st.bg, color: st.color, borderColor: st.border }}
                        >
                          {statusLabel(r.status)}
                        </span>
                      </div>
                      {r.subject && (
                        <div className="sc-appt-subject">{r.subject}</div>
                      )}
                      <button
                        className="sc-appt-action"
                        onClick={() => onTabChange('Appointments', getApptFilter(r.status), r.sourceId || r.id)}
                      >
                        View Details
                      </button>
                    </div>
                  );
                })
              )}

              {/* Daily Instructor Availability */}
              {!deanBlockedDatesSet.has(selectedDate) && (() => {
                const [sy, sm, sd] = selectedDate.split('-').map(Number);
                const dayName = new Date(sy, sm - 1, sd).toLocaleDateString('en-US', { weekday: 'long' });
                const availableProfs = facultyList
                  .map(f => {
                    const slots = (f.schedules || []).filter(s =>
                      s.schedule_type === 'one_time' ? s.specific_date === selectedDate : s.day === dayName
                    );
                    return { ...f, daySlots: slots };
                  })
                  .filter(f => f.daySlots.length > 0 && f.status !== 'Out of office' && f.status !== 'Unavailable');

                return (
                  <div style={{ marginTop: '0.9rem', paddingTop: '0.8rem', borderTop: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                      Instructors Available ({availableProfs.length})
                    </div>
                    {availableProfs.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>No instructor hours scheduled for {dayName}.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {availableProfs.map(f => {
                          const dotColor = f.status === 'Busy' ? '#ff1744' : f.status === 'In a meeting' ? '#ff9800' : '#00c853';
                          return (
                            <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.5rem 0.65rem', borderRadius: 8, background: 'var(--bg-primary, #f0f2f8)', border: '1px solid var(--border-color)' }}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</span>
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                                  <Clock size={11} />
                                  <span>{f.daySlots.map(s => formatTimeRange(s.start_time, s.end_time)).join(', ')}</span>
                                </div>
                              </div>
                              {selectedDate >= todayStr && (
                                <button
                                  type="button"
                                  onClick={() => onTabChange('Faculty')}
                                  style={{ padding: '0.28rem 0.65rem', borderRadius: 7, border: '1.5px solid var(--accent, #2e4a87)', background: 'transparent', color: 'var(--accent, #2e4a87)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}
                                >
                                  Book
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CalendarPage;
