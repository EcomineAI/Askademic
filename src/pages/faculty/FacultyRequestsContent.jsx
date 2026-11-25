import React, { useState, useEffect } from 'react';
import { Check, X, Search, Archive, Eye, Clock, Inbox, Ban, CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck } from 'lucide-react';
import { COMPLETION_STATUSES, statusLabel } from '../../utils/constants';
import { useAuth } from '../../hooks/useAuth';
import { AppointmentDetailsModal } from '../shared';
import { getFacultyRequests, updateRequestStatus, deleteRequest, markRequestSeen } from '../../supabase/api';
import { subscribeToRequests, subscribeToStudentProfiles } from '../../supabase/realtime';
import { optimistic, toast } from '../../supabase/ux';
import { fmt12 } from '../../utils/dateUtils';
import { canExportToCalendar, buildGoogleCalendarUrl } from '../../utils/calendarExport';
import GoogleCalendarButton from '../../components/GoogleCalendarButton';

const requestStyles = `
.frc-wrap { animation: fadeIn 0.3s ease; max-width: 1120px; margin: 0 auto; }
@keyframes fadeIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }

/* Skeleton */
@keyframes frcShim { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
.frc-skel {
  background: linear-gradient(90deg,#eef0f6 25%,#dde1ec 50%,#eef0f6 75%);
  background-size: 200% 100%;
  animation: frcShim 1.4s ease-in-out infinite;
  border-radius: 6px;
  display: inline-block;
}

.frc-page-title { font-size: 1.55rem; font-weight: 800; color: var(--text-primary); margin: 0 0 0.15rem; }
.frc-page-sub { font-size: 0.85rem; color: var(--text-muted); margin: 0 0 1.3rem; }

/* Filter + search row */
.frc-toolbar {
  display: flex; align-items: center; gap: 0.75rem;
  margin-bottom: 1rem; flex-wrap: wrap;
}
.frc-chips { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.frc-chip {
  padding: 0.35rem 1rem; border-radius: 50px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: var(--card-bg, #fff);
  color: var(--text-secondary); font-size: 0.82rem; font-weight: 700;
  cursor: pointer; transition: all 0.15s; font-family: inherit; white-space: nowrap;
}
.frc-chip:hover { border-color: #3d5fa8; background: #eef2fb; color: #1a2d5a; }
.frc-chip.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; font-weight: 800; }

.frc-search {
  margin-left: auto; position: relative; min-width: 240px; flex: 1; max-width: 380px;
}
.frc-search-icon {
  position: absolute; left: 0.85rem; top: 50%; transform: translateY(-50%);
  color: var(--text-muted); pointer-events: none;
}
.frc-search input {
  width: 100%; padding: 0.55rem 1rem 0.55rem 2.5rem;
  border: 1.5px solid var(--border-color, #d1d5db);
  border-radius: 10px; background: var(--card-bg, #fff);
  color: var(--text-primary); font-size: 0.88rem; font-family: inherit;
  outline: none; transition: border-color 0.15s; box-sizing: border-box;
}
.frc-search input:focus { border-color: #1a2d5a; }

/* List card wrapper */
.frc-list-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--card-border, #e5e8f0);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--card-shadow, 0 1px 6px rgba(0,0,0,0.05));
}

/* Individual request row */
.frc-row {
  display: flex; align-items: center; gap: 1rem;
  padding: 0.9rem 1.3rem;
  border-bottom: 1px solid var(--border-color, #e5e8f0);
  transition: background 0.12s;
}
.frc-row:last-child { border-bottom: none; }
.frc-row:hover { background: var(--bg-primary, #f0f2f8); }
.frc-row-highlight {
  background: #eef2fb !important;
  box-shadow: inset 4px 0 0 #1a2d5a;
  animation: frcFlash 2.4s ease-out;
}
@keyframes frcFlash {
  0%, 15%  { background: #d9e2f5 !important; }
  100%     { background: #eef2fb !important; }
}

/* Unread dot */
.frc-unread-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: #1a2d5a; flex-shrink: 0;
}

/* Avatar */
.frc-avatar {
  width: 40px; height: 40px; border-radius: 50%;
  flex-shrink: 0; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 0.88rem; color: #fff;
  letter-spacing: 0.02em;
}
.frc-avatar img { width: 100%; height: 100%; object-fit: cover; }

/* Urgency tag */
.frc-urgency {
  font-size: 0.62rem; font-weight: 800; padding: 1px 7px;
  border-radius: 20px; white-space: nowrap; flex-shrink: 0;
  letter-spacing: 0.02em;
}

/* Collapsible note toggle */
.frc-note-toggle {
  display: inline-flex; align-items: center; gap: 2px;
  font-size: 0.7rem; font-weight: 700; color: var(--text-muted);
  background: none; border: none; cursor: pointer;
  font-family: inherit; padding: 0; margin-top: 0.15rem;
  transition: color 0.12s;
}
.frc-note-toggle:hover { color: #1a2d5a; }

/* Info block */
.frc-info { flex: 1; min-width: 0; }
.frc-name-row {
  display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.15rem;
}
.frc-name {
  font-size: 0.92rem; font-weight: 700; color: var(--text-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.frc-section-badge {
  font-size: 0.68rem; font-weight: 700; padding: 1px 7px;
  border-radius: 6px; background: var(--bg-primary, #f0f2f8);
  color: var(--text-muted); border: 1px solid var(--border-color, #e5e8f0);
  white-space: nowrap; flex-shrink: 0;
}
.frc-student-no {
  font-size: 0.68rem; font-weight: 700;
  font-family: ui-monospace, monospace;
  color: var(--text-muted); white-space: nowrap; flex-shrink: 0;
}
.frc-status-badge {
  font-size: 0.68rem; font-weight: 700; padding: 2px 8px;
  border-radius: 8px; border: 1px solid; white-space: nowrap; flex-shrink: 0;
}
.frc-meta {
  font-size: 0.75rem; color: var(--text-muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.frc-note {
  font-size: 0.75rem; color: var(--text-secondary);
  font-style: italic; margin-top: 0.1rem;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.frc-decline-reason {
  font-size: 0.72rem; color: #b91c1c; margin-top: 0.1rem;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* Action buttons */
.frc-actions { display: flex; gap: 0.5rem; flex-shrink: 0; }
.frc-btn {
  padding: 0.4rem 1rem; border-radius: 8px;
  font-size: 0.82rem; font-weight: 700; cursor: pointer;
  font-family: inherit; transition: all 0.15s; white-space: nowrap;
  display: flex; align-items: center; gap: 0.3rem;
}
.frc-btn-approve {
  background: #16a34a; color: #fff; border: 1.5px solid #16a34a;
}
.frc-btn-approve:hover { background: #15803d; border-color: #15803d; }
.frc-btn-decline {
  background: transparent; color: #ef4444;
  border: 1.5px solid #fca5a5;
}
.frc-btn-decline:hover { background: #fee2e2; border-color: #ef4444; }
.frc-btn-cancel {
  background: transparent; color: var(--text-secondary);
  border: 1.5px solid var(--border-color, #d1d5db);
}
.frc-btn-cancel:hover { border-color: #ef4444; color: #ef4444; }
.frc-btn-complete {
  background: transparent; color: #1a2d5a;
  border: 1.5px solid #1a2d5a;
}
.frc-btn-complete:hover { background: #1a2d5a; color: #fff; }
.frc-btn-archive {
  background: #eef2f7; color: #1e3a5f;
  border: 1.5px solid #cbd5e1; font-size: 0.76rem; font-weight: 700;
}
.frc-btn-archive:hover { background: #1a2d5a; border-color: #1a2d5a; color: #fff; }

/* Empty state */
.frc-empty {
  display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
  padding: 3.5rem 1rem; text-align: center;
  color: var(--text-muted); font-size: 0.85rem;
}

/* Modal overlay */
.frc-modal-overlay {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(0,0,0,0.45); backdrop-filter: blur(3px);
  display: flex; align-items: center; justify-content: center; padding: 1rem;
}
.frc-modal {
  background: var(--card-bg, #fff);
  border: 1px solid var(--card-border, #e5e8f0);
  border-radius: 16px; padding: 1.8rem 2rem;
  max-width: 420px; width: 100%;
  box-shadow: 0 20px 50px rgba(0,0,0,0.25);
  font-family: 'Outfit', sans-serif;
  max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); overflow-y: auto;
}
.frc-modal-title {
  font-size: 1.15rem; font-weight: 800;
  color: var(--text-primary); margin: 0 0 0.4rem;
}
.frc-modal-sub {
  font-size: 0.85rem; color: var(--text-muted); margin: 0 0 1.2rem;
}
.frc-modal-label {
  font-size: 0.8rem; font-weight: 700;
  color: var(--text-secondary); margin-bottom: 0.35rem; display: block;
}
.frc-modal-textarea {
  width: 100%; padding: 0.75rem 0.9rem; border-radius: 9px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary); font-family: inherit; font-size: 0.88rem;
  resize: vertical; outline: none; box-sizing: border-box; transition: border-color 0.15s;
}
.frc-modal-textarea:focus { border-color: #1a2d5a; }
.frc-modal-footer {
  display: flex; gap: 0.75rem; margin-top: 1.4rem; justify-content: flex-end;
}
.frc-modal-cancel {
  padding: 0.6rem 1.2rem; border-radius: 9px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: transparent; color: var(--text-secondary);
  font-weight: 600; font-size: 0.88rem; cursor: pointer; font-family: inherit;
}
.frc-modal-cancel:hover { border-color: #1a2d5a; color: #1a2d5a; }
.frc-modal-confirm {
  padding: 0.6rem 1.4rem; border-radius: 9px;
  border: none; background: #1a2d5a; color: #fff;
  font-weight: 700; font-size: 0.88rem; cursor: pointer; font-family: inherit;
  transition: opacity 0.15s;
}
.frc-modal-confirm:hover { opacity: 0.88; }
.frc-modal-confirm:disabled { opacity: 0.45; cursor: not-allowed; }
.frc-modal-confirm.danger { background: #ef4444; }

@media (pointer: coarse) {
  .frc-btn, .frc-modal-cancel, .frc-modal-confirm, .frc-chip { min-height: 44px; }
  .frc-actions, .frc-modal-footer { gap: 0.5rem; }
}

/* iPad / large phone */
@media (max-width: 768px) {
  .frc-toolbar { flex-direction: column; align-items: stretch; }
  .frc-search { max-width: 100%; min-width: unset; }
}
/* Small phones */
@media (max-width: 640px) {
  .frc-row { flex-wrap: wrap; gap: 0.75rem; }
  .frc-actions { width: 100%; }
  .frc-btn { flex: 1; justify-content: center; }
}
/* iPhone */
@media (max-width: 430px) {
  .frc-wrap { padding: 0; }
  .frc-row { padding: 0.75rem 1rem; }
  .frc-chips { gap: 0.25rem; }
  .frc-chip { padding: 0.28rem 0.75rem; font-size: 0.75rem; }
  .frc-page-title { font-size: 1.25rem; }
}
/* Short laptop screens: keep dialogs inside the window (zoom of the content area is 1.08, then 1) */
@media (pointer: fine) and (min-width: 769px) and (max-width: 1536px), (pointer: fine) and (min-width: 769px) and (max-height: 760px) {
  .frc-modal { max-height: calc((100vh - 2rem) / 1.08); overflow-y: auto; }
}
@media (pointer: fine) and (min-width: 769px) and (max-width: 1280px), (pointer: fine) and (min-width: 769px) and (max-height: 640px) {
  .frc-modal { max-height: calc(100vh - 2rem); }
}
`;

const STATUS_COLORS = {
  Approved:  { bg: '#dcfce7', color: '#166534', border: '#bbf7d0' },
  Pending:   { bg: '#fef3c7', color: '#7c5200', border: '#fde68a' },
  Declined:  { bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
  Cancelled: { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
  Completed: { bg: '#e2e8f0', color: '#334155', border: '#94a3b8' },
  Expired:   { bg: '#f3f4f6', color: '#6b7280', border: '#e5e7eb' },
};

const AVATAR_COLORS = ['#2e4a87','#7c3aed','#0891b2','#0d9488','#d97706','#dc2626','#059669','#db2777'];
const nameToAvatarColor = (name = '') => AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];
const nameToInitials = (name = '') => {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : (parts[0]?.[0]?.toUpperCase() || '?');
};

const getUrgencyTag = (dateStr) => {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const appt = new Date(dateStr + 'T00:00:00');
  const diff = Math.round((appt - today) / 86400000);
  if (diff === 0) return { label: 'Today', color: '#b91c1c', bg: '#fee2e2' };
  if (diff === 1) return { label: 'Tomorrow', color: '#92400e', bg: '#fef3c7' };
  if (diff >= 2 && diff <= 3) return { label: `In ${diff} days`, color: '#0369a1', bg: '#e0f2fe' };
  return null;
};

const FacultyRequestsContent = ({ initialFilter = 'All', focusRequestId = null, onFocusHandled }) => {
  const { user } = useAuth();
  const [filter, setFilter] = useState(initialFilter);
  const [searchTerm, setSearchTerm] = useState('');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [highlightedId, setHighlightedId] = useState(null);
  const [expandedNotes, setExpandedNotes] = useState(new Set());
  const toggleNote = (id) => {
    setExpandedNotes(prev => {
      const n = new Set(prev);
      const willOpen = !n.has(id);
      willOpen ? n.add(id) : n.delete(id);
      return n;
    });
    const req = requests.find(r => r.id === id);
    if (req && req.status === 'Pending' && !req.facultySeen) {
      markRequestSeen(req.id);
      setRequests(prev => prev.map(r => r.id === req.id ? { ...r, facultySeen: new Date().toISOString() } : r));
    }
  };
  const [detailModal, setDetailModal] = useState(null);

  const [declineModal, setDeclineModal] = useState({ open: false, req: null, reason: '', note: '' });
  const [approveModal, setApproveModal] = useState({ open: false, reqId: null, note: '', room: '' });
  const [cancelModal,  setCancelModal]  = useState({ open: false, req: null, reason: '', note: '' });
  const [closeSessionModal, setCloseSessionModal] = useState({ open: false, req: null, outcome: 'completed', followupDate: '', note: '' });
  const [deleteModal, setDeleteModal]   = useState({ open: false, reqId: null });
  const [historyRange, setHistoryRange] = useState('all');
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  useEffect(() => { setFilter(initialFilter); }, [initialFilter]);
  useEffect(() => { setPage(1); }, [filter, searchTerm, historyRange]);

  // Deep-link from a notification click → open the details modal
  useEffect(() => {
    if (!focusRequestId || requests.length === 0) return;
    const target = requests.find(r => r.id === focusRequestId);
    if (!target) return;
    const idx = requests.findIndex(r => r.id === focusRequestId);
    const refId = `REQ${String(idx + 1).padStart(4, '0')}`;
    setFilter('All');
    setDetailModal({ app: target, refId });
    setHighlightedId(target.id);
    if (target.status === 'Pending' && !target.facultySeen) {
      markRequestSeen(target.id);
      setRequests(prev => prev.map(r => r.id === target.id ? { ...r, facultySeen: new Date().toISOString() } : r));
    }
    if (onFocusHandled) onFocusHandled();
    const t = setTimeout(() => setHighlightedId(null), 3000);
    return () => clearTimeout(t);
  }, [focusRequestId, requests]);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const data = await getFacultyRequests(user.id);
      setRequests(data);
      setLoading(false);
    };
    fetch();
    const unsub = subscribeToRequests(user.id, 'faculty', setRequests, () => getFacultyRequests(user.id));
    const unsubProfiles = subscribeToStudentProfiles((updated) => {
      setRequests(prev => prev.map(r =>
        r.avatarSeed === updated.id
          ? { ...r, avatarColor: updated.avatar_color || r.avatarColor, avatar: updated.avatar_url ?? r.avatar, name: updated.full_name || r.name }
          : r
      ));
    }, user.id);
    return () => { unsub(); unsubProfiles(); };
  }, [user]);

  const getCount = (f) => {
    if (f === 'All') return requests.length;
    if (f === 'History') return requests.filter(r => ['Completed','Cancelled','Declined','Expired'].includes(r.status)).length;
    return requests.filter(r => r.status === f).length;
  };

  const cutoff30d = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const filtered = requests.filter(r => {
    const matchFilter = filter === 'All' ? true
      : filter === 'History' ? ['Completed','Cancelled','Declined','Expired'].includes(r.status)
      : r.status === filter;
    const matchRange = (filter === 'History' && historyRange === '30d')
      ? ((r.date || r.created_at?.slice(0, 10) || '') >= cutoff30d)
      : true;
    const q = searchTerm.toLowerCase();
    const matchSearch = !q || (r.name || '').toLowerCase().includes(q) || (r.subject || '').toLowerCase().includes(q) || (r.details || '').toLowerCase().includes(q);
    return matchFilter && matchRange && matchSearch;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const getStudentSection = (req) => req.section || '';

  const getTimeLabel = (req) => {
    if (req.startTime && req.endTime) return `${fmt12(req.startTime)} to ${fmt12(req.endTime)}`;
    if (req.time) return req.time;
    return '';
  };

  const getSlotLabel = (req) => {
    if (!req.max_slots) return '';
    const slotReqs = requests
      .filter(r => r.schedule_id === req.schedule_id && r.date === req.date && r.status === 'Approved');
    const filled = slotReqs.length;
    return `${filled} of ${req.max_slots} slots held`;
  };

  // ── Actions ──
  const executeApprove = async () => {
    const { reqId, note, room } = approveModal;
    const req = requests.find(r => r.id === reqId);
    const cleanRoom = room.trim().replace(/^room\s*/i, '').trim();
    const resolvedRoom = cleanRoom || req?.room || null;
    setApproveModal({ open: false, reqId: null, note: '', room: '' });
    await optimistic(
      setRequests, requests,
      requests.map(r => r.id === reqId ? { ...r, status: 'Approved', faculty_note: note, room: resolvedRoom } : r),
      () => updateRequestStatus(reqId, 'Approved', null, null, note, req ? { studentId: req.avatarSeed, facultyName: user?.user_metadata?.full_name || 'Faculty' } : null, resolvedRoom || null),
      { success: 'Request approved!', error: 'Failed to approve' }
    );
  };

  const executeDecline = async () => {
    const { req, reason, note } = declineModal;
    if (!req || !reason) return;
    const fullReason = [reason, note].filter(Boolean).join(' — ');
    setDeclineModal({ open: false, req: null, reason: '', note: '' });
    await optimistic(
      setRequests, requests,
      requests.map(r => r.id === req.id ? { ...r, status: 'Declined', declineReason: fullReason } : r),
      () => updateRequestStatus(req.id, 'Declined', null, fullReason, null, { studentId: req.avatarSeed, facultyName: user?.user_metadata?.full_name || 'Faculty' }),
      { success: 'Request declined', error: 'Failed to decline' }
    );
  };

  const executeCancel = async () => {
    const { req, reason, note } = cancelModal;
    if (!req || !reason) return;
    setCancelModal({ open: false, req: null, reason: '', note: '' });
    const cancelReason = [reason, note].filter(Boolean).join(' — ');
    const notifCtx = {
      studentId: req.avatarSeed,
      facultyName: user?.user_metadata?.full_name || 'Faculty',
    };
    await optimistic(
      setRequests, requests,
      requests.map(r => r.id === req.id ? { ...r, status: 'Cancelled', cancel_reason: cancelReason } : r),
      () => updateRequestStatus(req.id, 'Cancelled', cancelReason, null, null, notifCtx),
      { success: 'Appointment cancelled', error: 'Failed to cancel' }
    );
  };

  const handleCloseSession = async () => {
    const { req, outcome, followupDate, note } = closeSessionModal;
    if (!req) return;
    if (outcome === 'no_show_faculty' && !note.trim()) {
      toast.error('Please provide a reason for Faculty No-Show.');
      return;
    }
    setCloseSessionModal({ open: false, req: null, outcome: 'completed', followupDate: '', note: '' });
    const notifCtx = { studentId: req.avatarSeed, facultyName: user?.user_metadata?.full_name || 'Faculty' };
    await optimistic(
      setRequests, requests,
      requests.map(r => r.id === req.id ? { ...r, status: 'Completed', completionStatus: outcome } : r),
      () => updateRequestStatus(
        req.id, 'Completed', null, null, note || null, notifCtx, req.room,
        outcome, outcome === 'rescheduled', followupDate || null
      ),
      { success: 'Session closed', error: 'Failed to close session' }
    );
  };

  const executeArchive = async () => {
    const { reqId } = deleteModal;
    setDeleteModal({ open: false, reqId: null });
    await optimistic(
      setRequests, requests,
      requests.filter(r => r.id !== reqId),
      () => deleteRequest(reqId, 'faculty'),
      { success: 'Archived', error: 'Failed to archive' }
    );
  };

  return (
    <div className="frc-wrap">
      <style>{requestStyles}</style>

      <p className="frc-page-title">Appointment requests</p>
      <p className="frc-page-sub">Review and manage student consultation requests</p>

      {/* Toolbar */}
      <div className="frc-toolbar">
        <div className="frc-chips">
          {['All', 'Pending', 'Approved'].map(f => (
            <button
              key={f}
              className={`frc-chip${filter === f ? ' active' : ''}`}
              onClick={() => { setHistoryMenuOpen(false); setFilter(f); }}
            >
              {f === 'All' ? `All (${getCount('All')})` : `${f} (${getCount(f)})`}
            </button>
          ))}
          <div style={{ position: 'relative', display: 'inline-flex' }}>
            <button
              type="button"
              className={`frc-chip${filter === 'History' ? ' active' : ''}`}
              aria-expanded={historyMenuOpen}
              onClick={() => {
                if (filter !== 'History') {
                  setFilter('History');
                  setHistoryMenuOpen(true);
                } else {
                  setHistoryMenuOpen(v => !v);
                }
              }}
            >
              {`History${filter === 'History' && historyRange === '30d' ? ' (30d)' : ''} (${getCount('History')}) ▾`}
            </button>
            {historyMenuOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 40, minWidth: 150, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, boxShadow: '0 10px 25px rgba(15,23,42,0.12)', padding: 4, display: 'flex', flexDirection: 'column', gap: 2 }} role="menu">
                {[['all', 'All time'], ['30d', 'Last 30 days']].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    role="menuitem"
                    onClick={() => { setHistoryRange(val); setFilter('History'); setHistoryMenuOpen(false); }}
                    style={{ textAlign: 'left', border: 'none', background: historyRange === val ? '#eff6ff' : 'transparent', color: historyRange === val ? '#1d4ed8' : '#1e293b', fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: historyRange === val ? 700 : 600, padding: '0.45rem 0.65rem', borderRadius: 7, cursor: 'pointer' }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="frc-search">
          <Search size={15} className="frc-search-icon" />
          <input
            type="text"
            placeholder="Search student, topic, or note"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="frc-list-card">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="frc-row" style={{ opacity: 1 - i * 0.15, pointerEvents: 'none' }}>
              {/* Avatar */}
              <div className="frc-skel" style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0 }} />
              {/* Info */}
              <div className="frc-info" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="frc-skel" style={{ height: 14, width: 140 }} />
                  <div className="frc-skel" style={{ height: 18, width: 52, borderRadius: 20 }} />
                </div>
                <div className="frc-skel" style={{ height: 11, width: '65%' }} />
              </div>
              {/* Actions */}
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <div className="frc-skel" style={{ height: 32, width: 72, borderRadius: 8 }} />
                <div className="frc-skel" style={{ height: 32, width: 72, borderRadius: 8 }} />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="frc-list-card">
          <div className="frc-empty">
            <Inbox size={36} strokeWidth={1.5} style={{ opacity: 0.25 }} />
            <span>{searchTerm ? `No results for "${searchTerm}"` : `No ${filter === 'All' ? '' : filter.toLowerCase()} requests.`}</span>
          </div>
        </div>
      ) : (
        <div className="frc-list-card">
          {paginated.map(req => {
            const sc = STATUS_COLORS[req.status] || STATUS_COLORS.Cancelled;
            const section = getStudentSection(req);
            const timeLabel = getTimeLabel(req);
            const slotLabel = getSlotLabel(req);
            const metaParts = [req.subject, timeLabel, slotLabel].filter(Boolean);

            const displayName = req.name || '—';
            const initials = nameToInitials(displayName);
            const avatarColor = req.avatarColor || nameToAvatarColor(displayName);
            const urgency = getUrgencyTag(req.date);
            const isUnread = req.status === 'Pending' && !req.facultySeen;
            const noteExpanded = expandedNotes.has(req.id);
            const hasNote = req.details || req.declineReason || (req.status === 'Cancelled' && req.cancel_reason);

            return (
              <div
                key={req.id}
                id={`frc-row-${req.id}`}
                className={`frc-row${highlightedId === req.id ? ' frc-row-highlight' : ''}`}
                style={{ alignItems: 'center' }}
              >
                {/* #4 Unread dot */}
                {isUnread && <div className="frc-unread-dot" title="New request" />}

                {/* #1 Avatar with initials */}
                <div className="frc-avatar" style={{ background: avatarColor }}>
                  {initials}
                </div>

                {/* Info */}
                <div className="frc-info">
                  <div className="frc-name-row">
                    <span className="frc-name">{displayName}</span>
                    {req.studentNo && <span className="frc-student-no">{req.studentNo}</span>}
                    {section && <span className="frc-section-badge">{section}</span>}
                    {req.status !== 'Pending' && (
                      <span className="frc-status-badge" style={{ background: sc.bg, color: sc.color, borderColor: sc.border }}>
                        {statusLabel(req.status)}
                      </span>
                    )}
                    {/* #2 Urgency tag */}
                    {urgency && (
                      <span className="frc-urgency" style={{ background: urgency.bg, color: urgency.color }}>
                        {urgency.label}
                      </span>
                    )}
                    {req.status === 'Pending' && req.facultySeen && (
                      <span style={{ fontSize: '0.65rem', color: '#9ca3af', display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Eye size={10} /> Seen
                      </span>
                    )}
                  </div>
                  <div className="frc-meta">{metaParts.join(' · ')}</div>
                  {req.room && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.25rem', padding: '0.18rem 0.6rem', borderRadius: 6, background: '#eef2fb', border: '1px solid #c5d0f0', fontSize: '0.72rem', fontWeight: 700, color: '#1a2d5a' }}>
                      Room {req.room}
                    </div>
                  )}

                  {/* #5 Collapsible note + reason */}
                  {hasNote && (
                    <>
                      <button className="frc-note-toggle" onClick={() => toggleNote(req.id)}>
                        {noteExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        {noteExpanded ? 'Hide note' : 'Show note'}
                      </button>
                      {noteExpanded && (
                        <>
                          {req.details && <div className="frc-note">"{req.details}"</div>}
                          {req.declineReason && <div className="frc-decline-reason">Declined: "{req.declineReason}"</div>}
                          {req.status === 'Cancelled' && req.cancel_reason && <div className="frc-decline-reason">Cancelled: "{req.cancel_reason}"</div>}
                        </>
                      )}
                    </>
                  )}
                </div>

                {/* #3 Icon action buttons */}
                <div className="frc-actions">
                  {req.status === 'Pending' && (<>
                    <button className="frc-btn frc-btn-decline" onClick={() => setDeclineModal({ open: true, req, reason: '', note: '' })}>
                      <X size={13} /> Decline
                    </button>
                    <button className="frc-btn frc-btn-approve" onClick={() => setApproveModal({ open: true, reqId: req.id, note: '', room: req.room || '' })}>
                      <Check size={13} /> Approve
                    </button>
                  </>)}
                  {req.status === 'Approved' && (() => {
                    const now = new Date();
                    const apptDate = req.date ? new Date(req.date + 'T00:00:00') : null;
                    const isPast = apptDate && new Date(req.date + 'T23:59:59') < now;
                    const isTodayOrPast = apptDate && apptDate <= now;
                    return (<>
                      {!isPast && (
                        <button className="frc-btn frc-btn-cancel" onClick={() => setCancelModal({ open: true, req, reason: '', note: '' })}>
                          <Ban size={13} /> Cancel
                        </button>
                      )}
                      {isTodayOrPast && (
                        <button className="frc-btn frc-btn-complete" onClick={() => setCloseSessionModal({ open: true, req, outcome: 'completed', followupDate: '', note: '' })}>
                          <ClipboardCheck size={13} /> Close Session
                        </button>
                      )}
                    </>);
                  })()}
                  {['Completed','Declined','Cancelled','Expired'].includes(req.status) && (
                    <button className="frc-btn frc-btn-archive" onClick={() => setDeleteModal({ open: true, reqId: req.id })}>
                      <Archive size={13} /> Archive
                    </button>
                  )}
                  {canExportToCalendar(req) && (
                    <GoogleCalendarButton href={buildGoogleCalendarUrl(req, 'faculty')} label="Add to Calendar" compact />
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length > PAGE_SIZE && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1.15rem', borderTop: '1px solid var(--border-color, #e5e8f0)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Page {page} of {totalPages} ({filtered.length} records)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button type="button" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
                  style={{ padding: '0.35rem 0.75rem', borderRadius: 7, border: '1.5px solid var(--border-color, #e5e8f0)', background: 'var(--bg-card, #fff)', color: 'var(--text-primary)', fontSize: '0.76rem', fontWeight: 700, cursor: page <= 1 ? 'not-allowed' : 'pointer', opacity: page <= 1 ? 0.45 : 1, fontFamily: 'inherit' }}>
                  Previous
                </button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  style={{ padding: '0.35rem 0.75rem', borderRadius: 7, border: '1.5px solid var(--border-color, #e5e8f0)', background: 'var(--bg-card, #fff)', color: 'var(--text-primary)', fontSize: '0.76rem', fontWeight: 700, cursor: page >= totalPages ? 'not-allowed' : 'pointer', opacity: page >= totalPages ? 0.45 : 1, fontFamily: 'inherit' }}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Decline modal ── */}
      {declineModal.open && (() => {
        const req = declineModal.req;
        const timeLabel = req?.startTime ? fmt12(req.startTime) : (req?.time?.split(' - ')[0] || '');
        const subtitle = [req?.name, req?.studentNo ? `#${req.studentNo}` : null, [req?.day, req?.date].filter(Boolean).join(', '), timeLabel].filter(Boolean).join(' · ');
        return (
          <div className="frc-modal-overlay" onClick={() => setDeclineModal({ open: false, req: null, reason: '', note: '' })}>
            <div className="frc-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                <div>
                  <p className="frc-modal-title">Decline request</p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.3rem' }}>{subtitle}</p>
                </div>
                <button onClick={() => setDeclineModal({ open: false, req: null, reason: '', note: '' })}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.1rem', lineHeight: 1, marginLeft: '0.5rem' }}>
                  ✕
                </button>
              </div>

              <label className="frc-modal-label">Reason for declining request</label>
              <div style={{ position: 'relative', marginBottom: '1rem' }}>
                <select
                  value={declineModal.reason}
                  onChange={e => setDeclineModal(d => ({ ...d, reason: e.target.value }))}
                  style={{
                    width: '100%', padding: '0.65rem 2.5rem 0.65rem 0.9rem',
                    borderRadius: '9px', border: '1.5px solid var(--border-color, #d1d5db)',
                    background: 'var(--card-bg, #fff)', color: declineModal.reason ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontFamily: 'inherit', fontSize: '0.88rem', outline: 'none',
                    appearance: 'none', cursor: 'pointer', boxSizing: 'border-box',
                  }}
                >
                  <option value="" disabled>select reason</option>
                  <option value="Schedule conflict">Schedule conflict</option>
                  <option value="I'm unavailable that day">I'm unavailable that day</option>
                  <option value="Room Unavailable">Room Unavailable</option>
                  <option value="Not feeling well/ Emergency">Not feeling well/ Emergency</option>
                </select>
                <span style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }}>▾</span>
              </div>

              <label className="frc-modal-label">Optional notes for the student</label>
              <textarea
                className="frc-modal-textarea"
                rows={4}
                placeholder=""
                value={declineModal.note}
                onChange={e => setDeclineModal(d => ({ ...d, note: e.target.value }))}
              />

              <div className="frc-modal-footer">
                <button className="frc-modal-cancel" onClick={() => setDeclineModal({ open: false, req: null, reason: '', note: '' })}>Keep it</button>
                <button className="frc-modal-confirm danger" disabled={!declineModal.reason} onClick={executeDecline}>Decline request</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Approve modal ── */}
      {approveModal.open && (() => {
        const approveReq = requests.find(r => r.id === approveModal.reqId);
        const scheduleHasRoom = !!(approveReq?.room);
        return (
          <div className="frc-modal-overlay" onClick={() => setApproveModal({ open: false, reqId: null, note: '', room: '' })}>
            <div className="frc-modal" onClick={e => e.stopPropagation()}>
              <p className="frc-modal-title">Approve request</p>
              <p className="frc-modal-sub">Add a room and an optional note for the student.</p>
              <label className="frc-modal-label">ROOM</label>
              <input
                type="text"
                className="frc-modal-textarea"
                style={{ resize: 'none', padding: '0.65rem 0.9rem', marginBottom: '1rem', display: 'block', borderRadius: 9 }}
                placeholder={scheduleHasRoom ? `Schedule room: ${approveReq.room}` : 'e.g. 510 or TBA'}
                value={approveModal.room}
                onChange={e => setApproveModal(a => ({ ...a, room: e.target.value }))}
              />
              <label className="frc-modal-label">Note (optional)</label>
              <textarea
                className="frc-modal-textarea"
                rows={3}
                placeholder="e.g. Please bring your student ID."
                value={approveModal.note}
                onChange={e => setApproveModal(a => ({ ...a, note: e.target.value }))}
              />
              <div className="frc-modal-footer">
                <button className="frc-modal-cancel" onClick={() => setApproveModal({ open: false, reqId: null, note: '', room: '' })}>Cancel</button>
                <button className="frc-modal-confirm" onClick={executeApprove}>Approve now</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Cancel appointment modal ── */}
      {cancelModal.open && (() => {
        const req = cancelModal.req;
        const dayLabel = req?.day || '';
        const dateLabel = req?.date || '';
        const timeLabel = req?.startTime ? fmt12(req.startTime) : (req?.time?.split(' - ')[0] || '');
        const subtitle = [req?.name?.split('(')[0]?.trim(), [dayLabel, dateLabel].filter(Boolean).join(', '), timeLabel].filter(Boolean).join(' · ');
        return (
          <div className="frc-modal-overlay" onClick={() => setCancelModal({ open: false, req: null, reason: '', note: '' })}>
            <div className="frc-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                <div>
                  <p className="frc-modal-title">Cancel appointment</p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.3rem' }}>{subtitle}</p>
                </div>
                <button onClick={() => setCancelModal({ open: false, req: null, reason: '', note: '' })}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.1rem', lineHeight: 1, marginLeft: '0.5rem' }}>
                  ✕
                </button>
              </div>

              {/* Reason dropdown */}
              <label className="frc-modal-label">Reason for cancelling request</label>
              <div style={{ position: 'relative', marginBottom: '1rem' }}>
                <select
                  value={cancelModal.reason}
                  onChange={e => setCancelModal(m => ({ ...m, reason: e.target.value }))}
                  style={{
                    width: '100%', padding: '0.65rem 2.5rem 0.65rem 0.9rem',
                    borderRadius: '9px', border: '1.5px solid var(--border-color, #d1d5db)',
                    background: 'var(--card-bg, #fff)', color: cancelModal.reason ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontFamily: 'inherit', fontSize: '0.88rem', outline: 'none',
                    appearance: 'none', cursor: 'pointer', boxSizing: 'border-box',
                  }}
                >
                  <option value="" disabled>select reason</option>
                  <option value="Schedule conflict">Schedule conflict</option>
                  <option value="I'm unavailable that day">I'm unavailable that day</option>
                  <option value="Room Unavailable">Room Unavailable</option>
                  <option value="Not feeling well/ Emergency">Not feeling well/ Emergency</option>
                </select>
                <span style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }}>▾</span>
              </div>

              {/* Optional notes */}
              <label className="frc-modal-label">Optional notes for the student</label>
              <textarea
                className="frc-modal-textarea"
                rows={4}
                placeholder=""
                value={cancelModal.note}
                onChange={e => setCancelModal(m => ({ ...m, note: e.target.value }))}
              />

              <div className="frc-modal-footer">
                <button className="frc-modal-cancel" onClick={() => setCancelModal({ open: false, req: null, reason: '', note: '' })}>Keep it</button>
                <button className="frc-modal-confirm" disabled={!cancelModal.reason} onClick={executeCancel}>Cancel request</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Close Session modal ── */}
      {closeSessionModal.open && (() => {
        const req = closeSessionModal.req;
        const timeLabel = req?.startTime ? fmt12(req.startTime) : (req?.time?.split(' - ')[0] || '');
        const subtitle = [req?.name, req?.studentNo ? `#${req.studentNo}` : null, [req?.day, req?.date].filter(Boolean).join(', '), timeLabel].filter(Boolean).join(' · ');
        const closeModal = () => setCloseSessionModal({ open: false, req: null, outcome: 'completed', followupDate: '', note: '' });
        const outcomes = [
          { key: 'completed',       label: 'Held',             color: '#16a34a', bg: '#dcfce7', border: '#86efac' },
          { key: 'no_show_student', label: 'Student No-Show',  color: '#b45309', bg: '#fef3c7', border: '#fcd34d' },
          { key: 'no_show_faculty', label: 'Faculty No-Show',  color: '#b91c1c', bg: '#fee2e2', border: '#fca5a5' },
          { key: 'rescheduled',     label: 'Needs Follow-up',  color: '#6d28d9', bg: '#ede9fe', border: '#c4b5fd' },
        ];
        return (
          <div className="frc-modal-overlay" onClick={closeModal}>
            <div className="frc-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                <div>
                  <p className="frc-modal-title">Close session</p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.2rem' }}>{subtitle}</p>
                </div>
                <button onClick={closeModal} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.1rem', lineHeight: 1, marginLeft: '0.5rem' }}>✕</button>
              </div>

              <label className="frc-modal-label" style={{ marginBottom: '0.6rem', display: 'block' }}>Session outcome</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1.1rem' }}>
                {outcomes.map(o => {
                  const selected = closeSessionModal.outcome === o.key;
                  return (
                    <button key={o.key} onClick={() => setCloseSessionModal(m => ({ ...m, outcome: o.key }))}
                      style={{
                        padding: '0.5rem 0.75rem', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                        fontSize: '0.8rem', fontWeight: selected ? 600 : 400,
                        background: selected ? o.bg : 'var(--bg-card)',
                        color: selected ? o.color : 'var(--text-secondary)',
                        border: selected ? `1.5px solid ${o.border}` : '1.5px solid var(--border)',
                        transition: 'all 0.15s',
                      }}>
                      {o.label}
                    </button>
                  );
                })}
              </div>

              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: '-0.55rem 0 1rem', lineHeight: 1.45, padding: '0.5rem 0.65rem', borderRadius: 8, background: 'var(--bg-primary, #f4f6fb)' }}>
                {closeSessionModal.outcome === 'completed' && 'Consultation took place as scheduled. Student can submit an evaluation.'}
                {closeSessionModal.outcome === 'no_show_student' && 'Student did not attend the approved slot. Evaluation is disabled.'}
                {closeSessionModal.outcome === 'no_show_faculty' && 'Instructor could not attend. A reason is required; Program Chair & Dean will be notified, and the student may still evaluate.'}
                {closeSessionModal.outcome === 'rescheduled' && 'Session requires a follow-up meeting. Select a follow-up date.'}
              </p>

              {closeSessionModal.outcome === 'rescheduled' && (
                <div style={{ marginBottom: '1rem' }}>
                  <label className="frc-modal-label" style={{ marginBottom: '0.4rem', display: 'block' }}>Follow-up date (required)</label>
                  <input
                    type="date"
                    value={closeSessionModal.followupDate}
                    onChange={e => setCloseSessionModal(m => ({ ...m, followupDate: e.target.value }))}
                    style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: 7, border: '1.5px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              )}

              <div style={{ marginBottom: '1.2rem' }}>
                <label className="frc-modal-label" style={{ marginBottom: '0.4rem', display: 'block' }}>
                  {closeSessionModal.outcome === 'no_show_faculty' ? 'Reason for Faculty No-Show (required)' : 'Notes (optional)'}
                </label>
                <textarea
                  className="frc-modal-textarea"
                  rows={3}
                  placeholder={closeSessionModal.outcome === 'no_show_faculty' ? 'Explain why you were unable to attend (sent to Program Chair & Dean)…' : 'Add a note for your records…'}
                  value={closeSessionModal.note}
                  onChange={e => setCloseSessionModal(m => ({ ...m, note: e.target.value }))}
                />
              </div>

              <div className="frc-modal-footer">
                <button className="frc-modal-cancel" onClick={closeModal}>Go back</button>
                <button
                  className="frc-modal-confirm"
                  onClick={handleCloseSession}
                  disabled={(closeSessionModal.outcome === 'rescheduled' && !closeSessionModal.followupDate) || (closeSessionModal.outcome === 'no_show_faculty' && !closeSessionModal.note.trim())}
                >
                  Confirm &amp; Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Archive modal ── */}
      {deleteModal.open && (
        <div className="frc-modal-overlay" onClick={() => setDeleteModal({ open: false, reqId: null })}>
          <div className="frc-modal" onClick={e => e.stopPropagation()}>
            <p className="frc-modal-title">Archive request?</p>
            <p className="frc-modal-sub">This will hide it from your main list but keep it in your records.</p>
            <div className="frc-modal-footer">
              <button className="frc-modal-cancel" onClick={() => setDeleteModal({ open: false, reqId: null })}>Cancel</button>
              <button className="frc-modal-confirm" onClick={executeArchive}>Yes, archive</button>
            </div>
          </div>
        </div>
      )}

      {detailModal && (
        <AppointmentDetailsModal
          app={detailModal.app}
          refId={detailModal.refId}
          role="faculty"
          timeStr={detailModal.app?.time}
          onClose={() => setDetailModal(null)}
        />
      )}
    </div>
  );
};

export default FacultyRequestsContent;
