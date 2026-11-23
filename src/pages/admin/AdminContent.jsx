import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, Users, GraduationCap, CalendarClock, CheckCircle, XCircle, Clock, X, BarChart2, Download, Search, ListFilter, Star, Flag, MessageSquare, Send, ChevronDown, ChevronUp, UserCog } from 'lucide-react';
import { getAllProfiles, getAllRequestsAdmin, submitPCReport, submitDeanIntervention, toggleUserActive, updateUserRole } from '../../supabase/api';
import { toast } from '../../supabase/ux';
import { useAuth } from '../../hooks/useAuth';
import { getInitials, fmt12 } from '../../utils/dateUtils';
import { ALL_ROLES, statusLabel } from '../../utils/constants';

const REQ_STATUS_STYLE = {
  Pending:   { bg: '#fef3c7', color: '#7c5200',  border: '#d97706' },
  Approved:  { bg: '#dbeafe', color: '#1e3a8a',  border: '#3b82f6' },
  Declined:  { bg: '#fee2e2', color: '#b91c1c',  border: '#f87171' },
  Completed: { bg: '#dcfce7', color: '#14532d',  border: '#22c55e' },
  Cancelled: { bg: '#f3f4f6', color: '#374151',  border: '#9ca3af' },
  Expired:   { bg: '#f3f4f6', color: '#4b5563',  border: '#9ca3af' },
};

const STATUS_COLORS = {
  Pending:   '#eab308',
  Approved:  '#3b82f6',
  Declined:  '#ef4444',
  Completed: '#22c55e',
  Cancelled: '#9ca3af',
  Expired:   '#d1d5db',
};

const STATUS_DOT_COLOR = {
  Available:   '#22c55e',
  Busy:        '#ff1744',
  Unavailable: '#ef4444',
};

const AVATAR_COLORS = ['#5bc8c8','#2e4a87','#7c3aed','#0891b2','#0d9488','#6366f1'];
const nameToColor = (name = '') => AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];

const ROLE_BADGE = {
  faculty:       { cls: 'faculty',       label: 'Faculty' },
  student:       { cls: 'student',       label: 'Student' },
  program_chair: { cls: 'program-chair', label: 'Prog. Chair' },
  dean:          { cls: 'dean',          label: 'Dean' },
};
const roleBadge = (role) => ROLE_BADGE[role] || { cls: 'no-role', label: 'No Role' };
const REASSIGNABLE_ROLES = ['student', 'faculty', 'program_chair'];
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

const ALL_STATUSES = ['Pending','Approved','Declined','Completed','Cancelled','Expired'];

// ── Search highlight helper ───────────────────────────────────────────────────
const Hl = ({ text, query }) => {
  if (!query || !text) return <>{text || ''}</>;
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="appt-hl">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
};

// ── Pure-SVG donut chart ──────────────────────────────────────────────────────
const DonutChart = ({ data, size = 160 }) => {
  const r = 52, cx = size / 2, cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.78rem' }}>No data</div>;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {data.map((d, i) => {
        const pct = d.value / total;
        const dash = pct * circumference;
        const gap  = circumference - dash;
        const el = (
          <circle key={i} cx={cx} cy={cy} r={r}
            fill="none" stroke={d.color} strokeWidth={22}
            strokeDasharray={`${dash} ${gap}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: 'stroke-dasharray 0.4s ease' }}
          />
        );
        offset += dash;
        return el;
      })}
      <circle cx={cx} cy={cy} r={r - 11} fill="var(--card-bg, #fff)" />
      <text x={cx} y={cy - 6} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--text-primary)">{total}</text>
      <text x={cx} y={cy + 12} textAnchor="middle" fontSize="9" fill="var(--text-muted)" fontWeight="600">TOTAL</text>
    </svg>
  );
};

// ── Pure-CSS bar chart ────────────────────────────────────────────────────────
const BarChart = ({ weeks }) => {
  if (!weeks || weeks.length === 0) return <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', padding: '2rem 0', textAlign: 'center' }}>No data for this period.</div>;
  const max = Math.max(...weeks.map(w => w.count), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 120, padding: '0 4px' }}>
      {weeks.map((w, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
          <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: 700 }}>{w.count || ''}</span>
          <div style={{ width: '100%', height: Math.max(4, (w.count / max) * 90), background: '#3b82f6', borderRadius: '4px 4px 0 0', transition: 'height 0.4s ease', minHeight: 4 }} />
          <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{w.label}</span>
        </div>
      ))}
    </div>
  );
};

// ── Date range helpers ────────────────────────────────────────────────────────
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const getRangeStart = (range, customFrom) => {
  const now = new Date();
  if (range === 'week')  { const d = new Date(now); d.setDate(now.getDate() - 6); return isoDate(d); }
  if (range === 'month') { const d = new Date(now); d.setDate(now.getDate() - 29); return isoDate(d); }
  if (range === 'quarter') { const d = new Date(now); d.setDate(now.getDate() - 89); return isoDate(d); }
  return customFrom || isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
};

const buildWeekBuckets = (requests, from, to) => {
  const start = new Date(from + 'T00:00:00');
  const end   = new Date(to   + 'T23:59:59');
  const days  = Math.round((end - start) / 86400000) + 1;
  if (days <= 14) {
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const ds = isoDate(d);
      return {
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        count: requests.filter(r => r.createdAt?.startsWith(ds)).length,
      };
    });
  }
  const weeks = Math.ceil(days / 7);
  return Array.from({ length: weeks }, (_, i) => {
    const ws = new Date(start); ws.setDate(start.getDate() + i * 7);
    const we = new Date(ws);    we.setDate(ws.getDate() + 6);
    return {
      label: ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: requests.filter(r => {
        const d = r.createdAt?.split('T')[0];
        return d >= isoDate(ws) && d <= isoDate(we);
      }).length,
    };
  });
};

// ── CSV export ────────────────────────────────────────────────────────────────
const exportCSV = (requests, profiles) => {
  const nameMap = profiles.reduce((m, p) => { m[p.id] = p.full_name; return m; }, {});
  const rows = [
    ['ID','Status','Date','Student','Faculty','Department','Subject','Created At'],
    ...requests.map(r => [
      r.id, r.status, r.date || '', r.studentName || nameMap[r.studentId] || '',
      r.facultyName || nameMap[r.facultyId] || '', r.facultyDept || '',
      r.subject || '', r.createdAt || '',
    ]),
  ];
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url;
  a.download = `requests_${isoDate(new Date())}.csv`; a.click();
  URL.revokeObjectURL(url);
};

// ─────────────────────────────────────────────────────────────────────────────

const adminStyles = `
.admin-container { animation: fadeIn 0.4s ease; max-width: 1200px; }
@keyframes fadeIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }

.admin-header {
  display: flex; justify-content: space-between; align-items: center;
  background: var(--bg-secondary); border: 1px solid var(--border-color);
  border-radius: 16px; padding: 1.5rem 1.8rem; margin-bottom: 1.5rem;
  box-shadow: var(--shadow);
}
.admin-header h2 { font-size: 1.8rem; font-weight: 700; color: var(--text-primary); margin: 0; letter-spacing: -0.5px; }
.admin-header p  { color: var(--text-muted); font-size: 0.9rem; margin: 0.2rem 0 0; }
.admin-header-right { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }

.admin-tab-bar {
  display: flex; gap: 0.35rem; margin-bottom: 1.4rem;
  background: var(--bg-primary, #f0f2f8); border: 1px solid var(--border-color);
  border-radius: 11px; padding: 4px; width: fit-content;
}
.admin-tab {
  padding: 0.38rem 1.1rem; border-radius: 8px; border: none;
  background: transparent; color: var(--text-muted);
  font-size: 0.82rem; font-weight: 700; cursor: pointer; font-family: inherit;
  transition: all 0.15s; white-space: nowrap;
}
.admin-tab:hover { color: var(--text-primary); }
.admin-tab.active { background: #1a2d5a; color: #fff; }

.admin-refresh-btn, .admin-export-btn {
  display: flex; align-items: center; gap: 0.5rem;
  padding: 0.5rem 1rem; border: none; border-radius: 8px;
  font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: all 0.2s;
}
.admin-refresh-btn { background: var(--accent-orange, #2e4a87); color: white; }
.admin-refresh-btn:hover { opacity: 0.88; transform: translateY(-1px); }
.admin-refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.admin-export-btn { background: var(--bg-primary); color: var(--text-secondary); border: 1.5px solid var(--border-color); }
.admin-export-btn:hover { border-color: #1a2d5a; color: #1a2d5a; }

.admin-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.85rem;
  margin-bottom: 1.5rem;
}
@media (max-width: 960px) { .admin-metrics { grid-template-columns: repeat(4, 1fr); } }
@media (max-width: 700px) { .admin-metrics { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 420px) { .admin-metrics { grid-template-columns: repeat(2, 1fr); gap: 0.6rem; } }

.admin-metric-card {
  background: var(--bg-secondary);
  border: 1.5px solid var(--border-color);
  border-radius: 14px;
  padding: 1rem 1.1rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  position: relative;
  overflow: hidden;
}
.admin-metric-card::after {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 3px;
  background: var(--active-color, transparent);
  opacity: 0;
  transition: opacity 0.15s;
  border-radius: 14px 14px 0 0;
}
.admin-metric-card-top { display: flex; align-items: center; justify-content: space-between; }
.admin-metric-icon {
  width: 36px; height: 36px; border-radius: 9px;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.admin-metric-value { font-size: 2rem; font-weight: 800; color: var(--text-primary); line-height: 1; letter-spacing: -1px; }
.admin-metric-label { font-size: 0.72rem; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }

.admin-metric-card.clickable {
  cursor: pointer;
  transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
  user-select: none;
}
.admin-metric-card.clickable:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 24px rgba(0,0,0,0.1);
  border-color: color-mix(in srgb, var(--active-color, #6366f1) 40%, var(--border-color));
}
.admin-metric-card.clickable:hover::after { opacity: 0.5; }
.admin-metric-card.clickable.active {
  border-color: var(--active-color, #6366f1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--active-color, #6366f1) 18%, transparent), 0 4px 16px rgba(0,0,0,0.08);
  transform: translateY(-2px);
}
.admin-metric-card.clickable.active::after { opacity: 1; }

.admin-section {
  background: var(--bg-secondary); border: 1px solid var(--border-color);
  border-radius: 14px; padding: 1.4rem; margin-bottom: 1.5rem; box-shadow: var(--shadow);
}
.admin-section-title {
  font-size: 1rem; font-weight: 700; color: var(--text-primary);
  margin: 0 0 1rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--border-color);
  display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;
}

.admin-body { display: flex; gap: 1rem; align-items: flex-start; }
.admin-left { flex: 1 1 0; min-width: 0; }

.admin-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.admin-table th {
  text-align: left; padding: 0.5rem 0.8rem;
  color: var(--text-muted); font-size: 0.72rem; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.04em;
  border-bottom: 1px solid var(--border-color);
}
.admin-table td { padding: 0.7rem 0.8rem; color: var(--text-primary); border-bottom: 1px solid var(--border-color); vertical-align: middle; }
.admin-table tr:last-child td { border-bottom: none; }
.admin-table tr.clickable { cursor: pointer; }
.admin-table tr.clickable:hover td { background: var(--bg-primary); }
.admin-table tr.row-selected td { background: rgba(99,102,241,0.07) !important; }

.admin-role-badge { font-size: 0.68rem; font-weight: 700; padding: 2px 8px; border-radius: 10px; white-space: nowrap; }
.admin-role-badge.faculty        { background: rgba(99,102,241,0.12);  color: #3730a3; border: 1px solid rgba(99,102,241,0.3); }
.admin-role-badge.student        { background: rgba(34,197,94,0.12);   color: #166534; border: 1px solid rgba(34,197,94,0.3); }
.admin-role-badge.program-chair  { background: rgba(14,165,233,0.12);  color: #0369a1; border: 1px solid rgba(14,165,233,0.3); }
.admin-role-badge.dean           { background: rgba(168,85,247,0.12);  color: #6b21a8; border: 1px solid rgba(168,85,247,0.3); }
.admin-role-badge.no-role        { background: rgba(239,68,68,0.1);    color: #b91c1c; border: 1px solid rgba(239,68,68,0.3); }

.admin-status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; }
.admin-req-count { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 6px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 10px; font-size: 0.68rem; font-weight: 700; color: var(--text-muted); }
.admin-empty { text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 2rem 0; }

.admin-detail-panel {
  width: 320px; flex-shrink: 0;
  background: var(--bg-secondary); border: 1px solid var(--border-color);
  border-radius: 14px; overflow: hidden; box-shadow: var(--shadow);
  animation: adminDetailIn 0.2s ease;
}
@keyframes adminDetailIn { from { opacity:0; transform:translateX(10px); } to { opacity:1; transform:translateX(0); } }
.admin-detail-head { padding: 1.1rem 1rem 1rem; border-bottom: 1px solid var(--border-color); display: flex; align-items: flex-start; gap: 0.7rem; }
.admin-detail-avatar { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.85rem; font-weight: 800; color: #fff; flex-shrink: 0; }
.admin-detail-info { flex: 1; min-width: 0; }
.admin-detail-name { font-size: 0.9rem; font-weight: 800; color: var(--text-primary); margin: 0 0 0.3rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-detail-meta { font-size: 0.7rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
.admin-detail-close { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 0.25rem; border-radius: 6px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; transition: color 0.12s, background 0.12s; }
.admin-detail-close:hover { background: var(--bg-primary); color: var(--text-primary); }
.admin-detail-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.45rem; padding: 0.85rem 1rem; border-bottom: 1px solid var(--border-color); }
.admin-detail-stat { background: var(--bg-primary); border-radius: 8px; padding: 0.5rem 0.65rem; }
.admin-detail-stat-val { font-size: 1.1rem; font-weight: 800; color: var(--text-primary); }
.admin-detail-stat-lbl { font-size: 0.62rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.admin-detail-history { padding: 0.85rem 1rem; max-height: 460px; overflow-y: auto; scrollbar-width: none; }
.admin-detail-history::-webkit-scrollbar { display: none; }
.admin-detail-hist-title { font-size: 0.63rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); margin: 0 0 0.6rem; }
.admin-req-card { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 9px; padding: 0.65rem 0.75rem; margin-bottom: 0.4rem; display: flex; flex-direction: column; gap: 0.25rem; }
.admin-req-card:last-child { margin-bottom: 0; }
.admin-req-card-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.admin-req-card-name { font-size: 0.8rem; font-weight: 700; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-req-status { font-size: 0.6rem; font-weight: 700; padding: 2px 7px; border-radius: 9px; border: 1px solid; flex-shrink: 0; white-space: nowrap; }
.admin-req-card-meta { font-size: 0.68rem; color: var(--text-muted); }
.admin-req-card-subject { font-size: 0.68rem; color: var(--text-secondary); font-style: italic; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-detail-empty { text-align: center; padding: 1.5rem 0; color: var(--text-muted); font-size: 0.8rem; }

/* Reports */
.admin-report-filters { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.2rem; align-items: center; }
.admin-report-chip { padding: 0.32rem 0.9rem; border-radius: 50px; border: 1.5px solid var(--border-color); background: var(--bg-secondary); color: var(--text-muted); font-size: 0.78rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: all 0.13s; white-space: nowrap; }
.admin-report-chip:hover { border-color: #1a2d5a; color: #1a2d5a; }
.admin-report-chip.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }
.admin-report-date-range { display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap; }
.admin-report-date-input { padding: 0.32rem 0.6rem; border: 1.5px solid var(--border-color); border-radius: 8px; font-size: 0.78rem; font-family: inherit; color: var(--text-primary); background: var(--bg-secondary); outline: none; }
.admin-report-date-input:focus { border-color: #1a2d5a; }

.admin-charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.2rem; }
@media (max-width: 700px) { .admin-charts-grid { grid-template-columns: 1fr; } }
.admin-chart-card { background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 12px; padding: 1.1rem 1.2rem; box-shadow: var(--shadow); }
.admin-chart-title { font-size: 0.82rem; font-weight: 800; color: var(--text-primary); margin: 0 0 0.2rem; }
.admin-chart-sub { font-size: 0.7rem; color: var(--text-muted); margin: 0 0 1rem; }
.admin-legend { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-top: 0.85rem; }
.admin-legend-item { display: flex; align-items: center; gap: 0.3rem; font-size: 0.7rem; color: var(--text-secondary); font-weight: 600; }
.admin-legend-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }

.admin-perf-table th { font-size: 0.68rem; padding: 0.4rem 0.65rem; }
.admin-perf-table td { font-size: 0.82rem; padding: 0.6rem 0.65rem; }
.admin-perf-bar-wrap { height: 6px; background: var(--bg-primary); border-radius: 4px; overflow: hidden; min-width: 60px; }
.admin-perf-bar { height: 100%; border-radius: 4px; background: #22c55e; transition: width 0.4s ease; }

@media (max-width: 900px) {
  .admin-body { flex-direction: column; }
  .admin-detail-panel { width: 100%; }
}

/* ── Appointments tab ── */
.appt-controls {
  display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center;
  margin-bottom: 1rem;
}
.appt-search-wrap {
  position: relative; flex: 1 1 200px; min-width: 160px;
}
.appt-search-wrap svg {
  position: absolute; left: 0.7rem; top: 50%; transform: translateY(-50%);
  color: var(--text-muted); pointer-events: none;
}
.appt-search {
  width: 100%; padding: 0.48rem 0.75rem 0.48rem 2.1rem;
  border: 1.5px solid var(--border-color); border-radius: 9px;
  background: var(--bg-secondary); color: var(--text-primary);
  font-size: 0.82rem; font-family: inherit; outline: none;
  transition: border-color 0.13s;
}
.appt-search:focus { border-color: #1a2d5a; }
.appt-search::placeholder { color: var(--text-muted); }

.appt-filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center; }
.appt-chip {
  padding: 0.3rem 0.85rem; border-radius: 50px;
  border: 1.5px solid var(--border-color);
  background: var(--bg-secondary); color: var(--text-muted);
  font-size: 0.75rem; font-weight: 700; cursor: pointer;
  font-family: inherit; transition: all 0.13s; white-space: nowrap;
}
.appt-chip:hover { border-color: #1a2d5a; color: #1a2d5a; }
.appt-chip.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }

.appt-date-range { display: flex; gap: 0.35rem; align-items: center; flex-wrap: wrap; }
.appt-date-input {
  padding: 0.3rem 0.55rem; border: 1.5px solid var(--border-color);
  border-radius: 8px; font-size: 0.75rem; font-family: inherit;
  color: var(--text-primary); background: var(--bg-secondary); outline: none;
}
.appt-date-input:focus { border-color: #1a2d5a; }

.appt-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
.appt-table th {
  text-align: left; padding: 0.45rem 0.75rem;
  color: var(--text-muted); font-size: 0.68rem; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.05em;
  border-bottom: 1px solid var(--border-color); white-space: nowrap;
}
.appt-table td {
  padding: 0.65rem 0.75rem; color: var(--text-primary);
  border-bottom: 1px solid var(--border-color); vertical-align: middle;
}
.appt-table tr:last-child td { border-bottom: none; }
.appt-table tr:hover td { background: var(--bg-primary); }

.appt-student-name { font-weight: 700; color: var(--text-primary); }
.appt-student-prog { font-size: 0.68rem; color: var(--text-muted); margin-top: 1px; }
.appt-faculty-name { font-weight: 600; }
.appt-faculty-dept { font-size: 0.68rem; color: var(--text-muted); }
.appt-subject     { font-weight: 600; color: var(--text-primary); }
.appt-type        { font-size: 0.68rem; color: var(--text-muted); margin-top: 1px; }
.appt-time        { font-size: 0.78rem; color: var(--text-secondary); }
.appt-created     { font-size: 0.72rem; color: var(--text-muted); }

.appt-status {
  font-size: 0.65rem; font-weight: 700; padding: 2px 8px;
  border-radius: 9px; border: 1px solid; white-space: nowrap;
}
.appt-count-label {
  font-size: 0.75rem; color: var(--text-muted); font-weight: 600;
  padding: 0.2rem 0; flex-shrink: 0;
}
.appt-hl {
  background: #fef08a; color: #1a1a1a;
  border-radius: 2px; padding: 0 1px;
  display: inline; /* override <mark> block default */
}
.admin-toggle-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.75rem 1rem; border-top: 1px solid var(--border-color);
}
.admin-toggle-label { font-size: 0.82rem; font-weight: 700; color: var(--text-primary); }
.admin-toggle-hint { font-size: 0.72rem; color: var(--text-muted); margin-top: 0.1rem; }
.admin-toggle-switch { position: relative; width: 40px; height: 22px; flex-shrink: 0; cursor: pointer; }
.admin-toggle-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
.admin-toggle-track {
  position: absolute; inset: 0; border-radius: 11px;
  background: var(--border-color); transition: background 0.18s;
}
.admin-toggle-track.on { background: #22c55e; }
.admin-toggle-track.disabled { opacity: 0.45; cursor: not-allowed; pointer-events: none; }
.admin-toggle-thumb {
  position: absolute; top: 3px; left: 3px; width: 16px; height: 16px;
  border-radius: 50%; background: #fff;
  box-shadow: 0 1px 3px rgba(0,0,0,0.2);
  transition: transform 0.18s; pointer-events: none;
}
.admin-toggle-track.on .admin-toggle-thumb { transform: translateX(18px); }

/* ── Feedback tab ── */
.fb-faculty-card { background: var(--bg-secondary); border: 1.5px solid var(--border-color); border-radius: 12px; overflow: hidden; margin-bottom: 0.65rem; }
.fb-faculty-header { display: flex; align-items: center; gap: 0.9rem; padding: 0.9rem 1.1rem; cursor: pointer; user-select: none; transition: background 0.12s; }
.fb-faculty-header:hover { background: var(--bg-primary); }
.fb-faculty-name { font-weight: 700; font-size: 0.9rem; color: var(--text-primary); }
.fb-faculty-meta { font-size: 0.74rem; color: var(--text-muted); margin-top: 2px; }
.fb-avg { display: flex; align-items: center; gap: 0.3rem; }
.fb-avg-val { font-weight: 800; font-size: 0.95rem; }
.fb-eval-list { border-top: 1px solid var(--border-color); padding: 0.6rem 1.1rem 0.75rem; display: flex; flex-direction: column; gap: 0.45rem; }
.fb-eval-row { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 9px; padding: 0.6rem 0.8rem; cursor: pointer; transition: border-color 0.12s; }
.fb-eval-row:hover { border-color: #3b82f6; }
.fb-eval-row.expanded { border-color: #3b82f6; background: rgba(59,130,246,0.04); }
.fb-eval-top { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.fb-eval-student { font-weight: 700; font-size: 0.83rem; color: var(--text-primary); }
.fb-eval-date { font-size: 0.74rem; color: var(--text-muted); }
.fb-stars { display: flex; align-items: center; gap: 2px; }
.fb-eval-snippet { font-size: 0.74rem; color: var(--text-muted); font-style: italic; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.fb-eval-full { font-size: 0.82rem; color: var(--text-secondary); margin-top: 6px; line-height: 1.55; word-break: break-word; white-space: pre-wrap; }
.fb-no-evals { font-size: 0.82rem; color: var(--text-muted); padding: 0.6rem 0.2rem; }
`;

const readComments = (raw) => {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed.comments || '';
  } catch { /* plain-text legacy note */ }
  return raw;
};

const AdminContent = ({ viewerRole = 'dean', viewerProgram = null, focusRequestId = null, onFocusHandled = null }) => {
  const isPC = viewerRole === 'program_chair';
  const isDean = !isPC;
  const { user } = useAuth();
  const [tab, setTab] = useState('overview');
  const [allProfiles, setAllProfiles] = useState([]);
  const [allRequests, setAllRequests] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [togglingActive, setTogglingActive] = useState(false);
  const [activeFilter, setActiveFilter] = useState(null);
  const [programFilter, setProgramFilter] = useState('All');

  // Appointments tab filters
  const [apptSearch,      setApptSearch]      = useState('');
  const [apptStatus,      setApptStatus]      = useState('All');
  const [apptDatePreset,  setApptDatePreset]  = useState('all');
  const [apptCustomFrom,  setApptCustomFrom]  = useState('');
  const [apptCustomTo,    setApptCustomTo]    = useState('');

  // Feedback tab (PC only)
  const [feedbackExpandedFaculty, setFeedbackExpandedFaculty] = useState(null);
  const [feedbackExpandedRow,     setFeedbackExpandedRow]     = useState(null);

  // Ratings tab
  const [ratingFacultyId,  setRatingFacultyId]  = useState(null);
  const [pcReportModal,    setPCReportModal]     = useState(null);
  const [pcRemarks,        setPCRemarks]         = useState('');
  const [deanModal,        setDeanModal]         = useState(null);
  const [deanNoteText,     setDeanNoteText]      = useState('');
  const [reportSubmitting, setReportSubmitting]  = useState(false);

  const [roleModal,  setRoleModal]  = useState(null);
  const [roleSaving, setRoleSaving] = useState(false);

  // Reports filters & pagination
  const [rangePreset, setRangePreset] = useState('month');
  const today = isoDate(new Date());
  const [customFrom, setCustomFrom] = useState('');
  const [customTo,   setCustomTo]   = useState(today);
  const [reportMonth, setReportMonth] = useState(() => isoDate(new Date()).slice(0, 7));
  const [apptPage, setApptPage] = useState(1);
  const APPT_PAGE_SIZE = 20;

  const load = useCallback(async () => {
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    try {
      const results = await Promise.all([getAllProfiles(), getAllRequestsAdmin()]);
      setAllProfiles(results[0]);
      setAllRequests(results[1]);
      return results[1];
    } catch {
      toast.error('Failed to load dashboard data. Please refresh.');
      return null;
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [isPC]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!focusRequestId) return;
    let alive = true;
    load().then(freshRequests => {
      if (!alive) return;
      const target = (freshRequests || []).find(r => r.id === focusRequestId);
      if (target) {
        setTab('ratings');
        setRatingFacultyId(target.facultyId);
      }
      if (onFocusHandled) onFocusHandled();
    });
    return () => { alive = false; };
  }, [focusRequestId]);

  // ── Scope data by viewer role ──────────────────────────────────────────────
  // PC sees only users in their department.
  // Faculty: matched by department or program field (abbreviation, e.g. 'EMC').
  // Students: all student programs are CCS-based; only PC-CCS sees students.
  const scopeProgram = isPC ? viewerProgram : (programFilter === 'All' ? null : programFilter);
  const isScoped = isPC || scopeProgram !== null;

  const profiles = scopeProgram
    ? allProfiles.filter(p => {
        if (p.role === 'faculty') {
          const facDept = p.program || null;
          return facDept ? facDept === scopeProgram : scopeProgram === 'CCS';
        }
        if (p.role === 'student') {
          const abbr = p.program ? ((p.program.match(/\(([^)]+)\)/) || [])[1] || null) : null;
          const studDept = abbr === 'BSEMC' ? 'EMC' : abbr === 'BSIT' ? 'IT' : 'CCS';
          return studDept === scopeProgram;
        }
        if (isDean && p.role === 'program_chair') return p.program === scopeProgram;
        return false;
      })
    : allProfiles;

  const pcFacultyIds = isScoped
    ? new Set(profiles.filter(p => p.role === 'faculty' || p.role === 'program_chair').map(p => p.id))
    : null;

  const requests = isScoped && pcFacultyIds
    ? allRequests.filter(r => pcFacultyIds.has(r.facultyId))
    : allRequests;

  // ── Derived: overview ──────────────────────────────────────────────────────
  const faculty  = profiles.filter(p => p.role === 'faculty' || p.role === 'program_chair' || p.role === 'dean');
  const students = profiles.filter(p => p.role === 'student');
  const counts   = ALL_STATUSES.reduce((acc, s) => { acc[s] = requests.filter(r => r.status === s).length; return acc; }, {});

  const metrics = [
    { label: 'Faculty',        value: faculty.length,    icon: Users,         color: '#6366f1', filter: 'Faculty' },
    { label: 'Students',       value: students.length,   icon: GraduationCap, color: '#22c55e', filter: 'Students' },
    { label: 'Total Requests', value: requests.length,   icon: CalendarClock, color: '#f97316', filter: 'Total Requests' },
    { label: 'Pending',        value: counts.Pending,    icon: Clock,         color: '#eab308', filter: 'Pending' },
    { label: 'Approved',       value: counts.Approved,   icon: CheckCircle,   color: '#3b82f6', filter: 'Approved' },
    { label: 'Declined',       value: counts.Declined,   icon: XCircle,       color: '#ef4444', filter: 'Declined' },
    { label: 'Closed',         value: counts.Completed,  icon: CheckCircle,   color: '#22c55e', filter: 'Completed' },
    { label: 'Cancelled',      value: counts.Cancelled,  icon: XCircle,       color: '#9ca3af', filter: 'Cancelled' },
  ];

  // IDs of users who have at least one request with the filtered status
  const usersWithStatus = (status) => {
    const fIds = new Set(requests.filter(r => r.status === status).map(r => r.facultyId).filter(Boolean));
    const sIds = new Set(requests.filter(r => r.status === status).map(r => r.studentId).filter(Boolean));
    return { fIds, sIds };
  };

  const filteredProfiles = (() => {
    if (!activeFilter) return profiles;
    if (activeFilter === 'Faculty') return profiles.filter(p => p.role === 'faculty' || p.role === 'program_chair' || p.role === 'dean');
    if (activeFilter === 'Students') return profiles.filter(p => p.role === 'student');
    if (activeFilter === 'Total Requests') return profiles.filter(p =>
      requests.some(r => r.facultyId === p.id || r.studentId === p.id));
    const { fIds, sIds } = usersWithStatus(activeFilter);
    const isFacultyRole = (r) => r.role === 'faculty' || r.role === 'program_chair' || r.role === 'dean';
    return profiles.filter(p => (isFacultyRole(p) ? fIds : sIds).has(p.id));
  })();

  const profileNameMap = profiles.reduce((acc, p) => { acc[p.id] = p.full_name; return acc; }, {});

  const isFacultyRole = (role) => role === 'faculty' || role === 'program_chair' || role === 'dean';


  const handleToggleActive = async (userId, currentIsActive) => {
    if (togglingActive) return;
    const newVal = !currentIsActive;
    setTogglingActive(true);
    setAllProfiles(prev => prev.map(p => p.id === userId ? { ...p, is_active: newVal } : p));
    setSelectedUser(prev => prev?.id === userId ? { ...prev, is_active: newVal } : prev);
    const ok = await toggleUserActive(userId, newVal);
    setTogglingActive(false);
    if (ok) {
      toast.success(newVal ? 'Account activated.' : 'Account deactivated.');
    } else {
      setAllProfiles(prev => prev.map(p => p.id === userId ? { ...p, is_active: currentIsActive } : p));
      setSelectedUser(prev => prev?.id === userId ? { ...prev, is_active: currentIsActive } : prev);
      toast.error('Failed to update account status.');
    }
  };
  const userRequests = selectedUser
    ? requests.filter(r => isFacultyRole(selectedUser.role) ? r.facultyId === selectedUser.id : r.studentId === selectedUser.id)
    : [];

  const userStats = {
    total:     userRequests.length,
    pending:   userRequests.filter(r => r.status === 'Pending').length,
    completed: userRequests.filter(r => r.status === 'Completed').length,
    declined:  userRequests.filter(r => r.status === 'Declined').length,
  };

  const getUserReqCount = (userId, role) =>
    isFacultyRole(role) ? requests.filter(r => r.facultyId === userId).length
                        : requests.filter(r => r.studentId === userId).length;

  // ── Derived: reports ───────────────────────────────────────────────────────
  const fromDate = rangePreset === 'custom' ? (customFrom || getRangeStart('month', null)) : getRangeStart(rangePreset, null);
  const toDate   = rangePreset === 'custom' ? (customTo || today) : today;

  const filteredRequests = requests.filter(r => {
    const d = r.createdAt?.split('T')[0] || r.date || '';
    return d >= fromDate && d <= toDate;
  });

  const donutData = ALL_STATUSES.map(s => ({
    label: statusLabel(s), value: filteredRequests.filter(r => r.status === s).length, color: STATUS_COLORS[s],
  })).filter(d => d.value > 0);

  const weekBuckets = buildWeekBuckets(filteredRequests, fromDate, toDate);

  // Faculty performance: approved + declined per faculty
  const facultyPerf = faculty.map(f => {
    const reqs = filteredRequests.filter(r => r.facultyId === f.id);
    const total    = reqs.length;
    const approved = reqs.filter(r => r.status === 'Approved').length;
    const declined = reqs.filter(r => r.status === 'Declined').length;
    const pending  = reqs.filter(r => r.status === 'Pending').length;
    const completed = reqs.filter(r => r.status === 'Completed').length;
    const responseRate = total > 0 ? Math.round(((approved + declined + completed) / total) * 100) : 0;
    return { id: f.id, name: f.full_name || '—', dept: f.program || f.department || 'CCS', total, approved, declined, pending, completed, responseRate };
  }).filter(f => f.total > 0).sort((a, b) => b.total - a.total);

  // ── Derived: appointments tab ──────────────────────────────────────────────
  const apptDateFrom = (() => {
    if (apptDatePreset === 'custom') return apptCustomFrom || null;
    if (apptDatePreset === 'today') return today;
    if (apptDatePreset === 'week')  { const d = new Date(); d.setDate(d.getDate() - 6); return isoDate(d); }
    if (apptDatePreset === 'month') { const d = new Date(); d.setDate(d.getDate() - 29); return isoDate(d); }
    return null;
  })();
  const apptDateTo = apptDatePreset === 'custom' ? (apptCustomTo || today) : today;

  const filteredAppts = requests.filter(r => {
    const q = apptSearch.trim().toLowerCase();
    if (q && !(
      r.studentName?.toLowerCase().includes(q) ||
      r.studentNo?.toLowerCase().includes(q) ||
      r.facultyName?.toLowerCase().includes(q)
    )) return false;
    if (apptStatus !== 'All' && r.status !== apptStatus) return false;
    if (apptDatePreset !== 'all') {
      const d = r.date || r.createdAt?.split('T')[0] || '';
      if (apptDateFrom && d < apptDateFrom) return false;
      if (d > apptDateTo) return false;
    }
    return true;
  });

  const exportApptsCSV = () => {
    const activeFilters = [
      apptStatus !== 'All' ? `status=${apptStatus}` : null,
      apptSearch.trim() ? `q=${apptSearch.trim()}` : null,
      apptDatePreset !== 'all' ? `date=${apptDatePreset}` : null,
    ].filter(Boolean).join('_') || 'all';
    const rows = [
      ['Student Name','Student ID','Program','Faculty Name','Department','Date','Time','Consultation Type','Subject','Status','Submitted'],
      ...filteredAppts.map(r => {
        const progFull = r.studentProgram || '—';
        const dateStr  = r.date ? new Date(r.date + 'T00:00:00').toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) : '—';
        const timeStr  = r.startTime ? `${fmt12(r.startTime)}${r.endTime ? ` – ${fmt12(r.endTime)}` : ''}` : '—';
        const submittedStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
        return [
          r.studentName || '—',
          r.studentNo || '—',
          progFull,
          r.facultyName || '—',
          r.facultyDept || 'CCS',
          dateStr,
          timeStr,
          r.consultationType || 'General',
          r.subject || '—',
          r.status,
          submittedStr,
        ];
      }),
    ];
    const csv  = rows.map(row => row.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `appointments_${today}_${activeFilters}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => { setApptPage(1); }, [apptSearch, apptStatus, apptDatePreset, apptCustomFrom, apptCustomTo, programFilter]);

  const exportMonthlyCSV = () => {
    const monthReqs = requests.filter(r => {
      const d = r.date || r.createdAt?.split('T')[0] || '';
      return d.startsWith(reportMonth);
    });
    const total = monthReqs.length;
    const approved = monthReqs.filter(r => r.status === 'Approved').length;
    const declined = monthReqs.filter(r => r.status === 'Declined').length;
    const pending = monthReqs.filter(r => r.status === 'Pending').length;
    const completed = monthReqs.filter(r => r.status === 'Completed').length;
    const facNoShow = monthReqs.filter(r => r.completionStatus === 'no_show_faculty').length;
    const stuNoShow = monthReqs.filter(r => r.completionStatus === 'no_show_student').length;
    const rows = [
      ['Monthly Consultation Report', reportMonth],
      ['Total', total, 'Approved', approved, 'Declined', declined, 'Pending', pending, 'Completed', completed, 'Faculty No-Show', facNoShow, 'Student No-Show', stuNoShow],
      [],
      ['ID', 'Status', 'Completion Outcome', 'Date', 'Student', 'Student ID', 'Faculty', 'Department', 'Subject', 'Created At'],
      ...monthReqs.map(r => [
        r.id,
        r.status,
        r.completionStatus || '—',
        r.date || '—',
        r.studentName || '—',
        r.studentNo || '—',
        r.facultyName || '—',
        r.facultyDept || 'CCS',
        r.subject || '—',
        r.createdAt?.split('T')[0] || '—',
      ]),
    ];
    const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly_report_${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${reportMonth} report (${total} records).`);
  };

  // ── Derived: ratings tab ──────────────────────────────────────────────────
  const ratedRequests = requests.filter(r => r.status === 'Completed' && r.satisfactionRating && r.completionStatus !== 'no_show_student');
  const flaggedRequests = requests.filter(r =>
    r.status === 'Completed' && (
      r.completionStatus === 'no_show_faculty' ||
      (r.satisfactionRating && r.satisfactionRating <= 2 && r.completionStatus !== 'no_show_student')
    )
  );

  const facultyRatings = faculty.map(f => {
    const fReqs     = requests.filter(r => r.facultyId === f.id && r.status === 'Completed');
    const rated     = fReqs.filter(r => r.satisfactionRating && r.completionStatus !== 'no_show_student');
    const avg       = rated.length > 0 ? (rated.reduce((s, r) => s + r.satisfactionRating, 0) / rated.length) : null;
    const noShows   = fReqs.filter(r => r.completionStatus === 'no_show_faculty').length;
    const flagged   = fReqs.filter(r => r.completionStatus === 'no_show_faculty' || (r.satisfactionRating && r.satisfactionRating <= 2 && r.completionStatus !== 'no_show_student'));
    const pcFlagged = flagged.filter(r => r.pcRemarks);
    return { ...f, fReqs, rated, avg, noShows, flagged, pcFlagged, completed: fReqs.length };
  }).filter(f => f.completed > 0);

  const deanUserId = allProfiles.find(p => p.role === 'dean')?.id || null;

  const handleSendPCReport = async () => {
    if (!pcRemarks.trim()) { toast.error('Please add your remarks before sending.'); return; }
    setReportSubmitting(true);
    const { req } = pcReportModal;
    const facultyName = req.facultyName || '—';
    const ok = await submitPCReport(req.id, pcRemarks.trim(), deanUserId, facultyName, req.facultyId);
    if (ok) {
      setAllRequests(prev => prev.map(r => r.id === req.id ? { ...r, pcRemarks: pcRemarks.trim(), pcReviewedAt: new Date().toISOString() } : r));
      toast.success('Report sent to Dean.');
      setPCReportModal(null); setPCRemarks('');
    } else { toast.error('Failed to send report.'); }
    setReportSubmitting(false);
  };

  const handleDeanIntervention = async () => {
    if (!deanNoteText.trim()) { toast.error('Please add an intervention note.'); return; }
    setReportSubmitting(true);
    const { req } = deanModal;
    const deanProfile = allProfiles.find(p => p.role === 'dean');
    const deanName = deanProfile?.full_name || 'Dean';
    const ok = await submitDeanIntervention(req.id, deanNoteText.trim(), req.facultyId, req.facultyName, deanName);
    if (ok) {
      setAllRequests(prev => prev.map(r => r.id === req.id ? { ...r, deanNotes: deanNoteText.trim(), deanReviewedAt: new Date().toISOString() } : r));
      toast.success('Intervention note sent to faculty.');
      setDeanModal(null); setDeanNoteText('');
    } else { toast.error('Failed to save note.'); }
    setReportSubmitting(false);
  };

  const handleConfirmRoleChange = async () => {
    const { user: target, newRole } = roleModal;
    setRoleSaving(true);
    const ok = await updateUserRole(target.id, newRole);
    if (ok) {
      setAllProfiles(prev => prev.map(p => p.id === target.id ? { ...p, role: newRole } : p));
      setSelectedUser(prev => prev?.id === target.id ? { ...prev, role: newRole } : prev);
      toast.success(`${target.full_name || 'User'} is now ${roleBadge(newRole).label}.`);
      setRoleModal(null);
    } else { toast.error('Failed to change role.'); }
    setRoleSaving(false);
  };

  return (
    <div className="admin-container">
      <style>{adminStyles}</style>

      {/* Header */}
      <div className="admin-header">
        <div>
          <h2>{isPC ? 'Program Chair Dashboard' : 'Dean Dashboard'}</h2>
          <p>{isPC ? `Overview — ${viewerProgram === 'CCS' ? 'CS' : viewerProgram || 'your program'}` : programFilter === 'All' ? 'System overview — users & consultation requests' : `Overview — ${programFilter === 'CCS' ? 'CS' : programFilter} only`}</p>
        </div>
        <div className="admin-header-right">
          {isDean && (
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[['All', 'All'], ['CCS', 'CS'], ['IT', 'IT'], ['EMC', 'EMC']].map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setProgramFilter(val)}
                  style={{
                    padding: '0.35rem 0.85rem', borderRadius: 20, cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: '0.78rem', fontWeight: 700,
                    border: `1.5px solid ${programFilter === val ? '#1a2d5a' : '#d1d5db'}`,
                    background: programFilter === val ? '#1a2d5a' : '#fff',
                    color: programFilter === val ? '#fff' : '#374151',
                  }}
                >{label}</button>
              ))}
            </div>
          )}
          {tab === 'reports' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <input
                type="month"
                value={reportMonth}
                onChange={e => setReportMonth(e.target.value)}
                aria-label="Report month"
                style={{ padding: '0.36rem 0.6rem', borderRadius: 8, border: '1.5px solid #d1d5db', fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: '#1f2937', background: '#fff' }}
              />
              <button className="admin-export-btn" onClick={exportMonthlyCSV}>
                <Download size={14} /> Monthly CSV
              </button>
              <button className="admin-export-btn" onClick={() => exportCSV(filteredRequests, profiles)}>
                <Download size={14} /> Export CSV
              </button>
            </div>
          )}
          {tab === 'appointments' && (
            <button className="admin-export-btn" onClick={exportApptsCSV}>
              <Download size={14} /> Export CSV
            </button>
          )}
          <button className="admin-refresh-btn" onClick={load} disabled={loading || refreshing}>
            <RefreshCw size={15} className={loading || refreshing ? 'spin' : ''} />
            {loading ? 'Loading…' : refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="admin-tab-bar">
        <button className={`admin-tab${tab === 'overview'      ? ' active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
        <button className={`admin-tab${tab === 'appointments'  ? ' active' : ''}`} onClick={() => setTab('appointments')}><CalendarClock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />Appointments</button>
        <button className={`admin-tab${tab === 'reports'       ? ' active' : ''}`} onClick={() => setTab('reports')}><BarChart2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />Reports</button>
        <button className={`admin-tab${tab === 'ratings'       ? ' active' : ''}`} onClick={() => setTab('ratings')} style={{ position: 'relative' }}>
          <Star size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />Ratings
          {flaggedRequests.filter(r => !r.pcRemarks && !r.deanNotes).length > 0 && (
            <span style={{ position: 'absolute', top: 2, right: 2, width: 7, height: 7, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
          )}
        </button>
        {isPC && (
          <button className={`admin-tab${tab === 'feedback' ? ' active' : ''}`} onClick={() => setTab('feedback')}>
            <MessageSquare size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />Feedback
          </button>
        )}
      </div>

      {/* ── OVERVIEW TAB ── */}
      {tab === 'overview' && (
        <>
          <div className="admin-metrics">
            {metrics.map(m => {
              const isActive = activeFilter === m.filter;
              return (
                <div
                  key={m.label}
                  className={`admin-metric-card clickable${isActive ? ' active' : ''}`}
                  style={{ '--active-color': m.color }}
                  onClick={() => setActiveFilter(prev => prev === m.filter ? null : m.filter)}
                  title={isActive ? `Clear filter: ${m.label}` : `Filter by: ${m.label}`}
                >
                  <div className="admin-metric-card-top">
                    <div className="admin-metric-label">{m.label}</div>
                    <div className="admin-metric-icon" style={{ background: `${m.color}${isActive ? '28' : '14'}`, color: m.color }}>
                      <m.icon size={17} />
                    </div>
                  </div>
                  <div className="admin-metric-value" style={{ color: isActive ? m.color : 'var(--text-primary)' }}>
                    {loading ? '…' : m.value}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="admin-section">
            <p className="admin-section-title">
              {activeFilter ? (
                <>
                  {activeFilter}
                  <span style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.82rem' }}>— {filteredProfiles.length} user{filteredProfiles.length !== 1 ? 's' : ''}</span>
                  <button
                    onClick={() => setActiveFilter(null)}
                    style={{ marginLeft: 'auto', padding: '0.2rem 0.75rem', borderRadius: 20, border: '1.5px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.13s' }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = '#1a2d5a'; e.currentTarget.style.color = '#1a2d5a'; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                  >
                    ✕ Reset
                  </button>
                </>
              ) : (
                <>
                  User Roles ({profiles.length})
                  <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8rem' }}>— click a card or row to filter</span>
                </>
              )}
            </p>
            <div className="admin-body">
              <div className="admin-left">
                {loading ? (
                  <div className="admin-empty">Loading…</div>
                ) : filteredProfiles.length === 0 ? (
                  <div className="admin-empty">No users match this filter.</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Name</th><th>Dept / Program</th><th>Status</th>
                          <th>Joined</th><th>Role</th><th style={{ textAlign: 'center' }}>Requests</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProfiles.map(p => {
                          const dotColor = STATUS_DOT_COLOR[p.status] || '#9ca3af';
                          const isSelected = selectedUser?.id === p.id;
                          const reqCount = getUserReqCount(p.id, p.role);
                          const avatarBg = p.avatar_color || nameToColor(p.full_name || '');
                          const deptOrProgram = isFacultyRole(p.role)
                            ? (p.program || p.department || 'CCS')
                            : (p.program ? ((p.program.match(/\(([^)]+)\)/) || [])[1] || p.program) : '—');
                          const studentNo = p.role === 'student' && p.email ? p.email.split('@')[0] : null;
                          return (
                            <tr key={p.id} className={`clickable${isSelected ? ' row-selected' : ''}`} onClick={() => setSelectedUser(prev => prev?.id === p.id ? null : p)}>
                              <td style={{ fontWeight: 600 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                  <div style={{ width: 30, height: 30, borderRadius: '50%', background: avatarBg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', fontWeight: 800, flexShrink: 0 }}>
                                    {getInitials(p.full_name)}
                                  </div>
                                  <div>
                                    <div>{p.full_name || '—'}</div>
                                    {studentNo && <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>{studentNo}</div>}
                                  </div>
                                </div>
                              </td>
                              <td style={{ color: 'var(--text-muted)' }}>{deptOrProgram}</td>
                              <td>
                                {isFacultyRole(p.role)
                                  ? <><span className="admin-status-dot" style={{ background: dotColor }} />{p.status || '—'}</>
                                  : <span style={{ color: 'var(--text-muted)' }}>—</span>
                                }
                              </td>
                              <td style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{fmtDate(p.created_at)}</td>
                              <td>
                                <span className={`admin-role-badge ${roleBadge(p.role).cls}`}>
                                  {roleBadge(p.role).label}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}><span className="admin-req-count">{reqCount}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedUser && (
                <div className="admin-detail-panel">
                  <div className="admin-detail-head">
                    <div className="admin-detail-avatar" style={{ background: selectedUser.avatar_color || nameToColor(selectedUser.full_name || '') }}>
                      {getInitials(selectedUser.full_name)}
                    </div>
                    <div className="admin-detail-info">
                      <p className="admin-detail-name">{selectedUser.full_name || '—'}</p>
                      <div className="admin-detail-meta">
                        <span className={`admin-role-badge ${roleBadge(selectedUser.role).cls}`}>
                          {roleBadge(selectedUser.role).label}
                        </span>
                        {isFacultyRole(selectedUser.role)
                          ? <span>{selectedUser.program || selectedUser.department || 'CCS'}</span>
                          : selectedUser.email
                            ? <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-secondary)' }}>{selectedUser.email.split('@')[0]}</span>
                            : null
                        }
                        {selectedUser.role === 'student' && selectedUser.program && (
                          <span>{(selectedUser.program.match(/\(([^)]+)\)/) || [])[1] || selectedUser.program}</span>
                        )}
                        {!isPC && isFacultyRole(selectedUser.role) && selectedUser.status && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_DOT_COLOR[selectedUser.status] || '#9ca3af', display: 'inline-block' }} />
                            {selectedUser.status}
                          </span>
                        )}
                      </div>
                    </div>
                    <button className="admin-detail-close" onClick={() => setSelectedUser(null)}><X size={15} /></button>
                  </div>

                  <div className="admin-detail-stats">
                    {[
                      { val: userStats.total,     lbl: 'Total',     color: 'var(--text-primary)' },
                      { val: userStats.pending,   lbl: 'Pending',   color: '#d97706' },
                      { val: userStats.completed, lbl: 'Closed', color: '#16a34a' },
                      { val: userStats.declined,  lbl: 'Declined',  color: '#dc2626' },
                    ].map(s => (
                      <div className="admin-detail-stat" key={s.lbl}>
                        <div className="admin-detail-stat-val" style={{ color: s.color }}>{s.val}</div>
                        <div className="admin-detail-stat-lbl">{s.lbl}</div>
                      </div>
                    ))}
                  </div>

                  {isDean && selectedUser.id !== user?.id && (
                    <div className="admin-toggle-row">
                      <div>
                        <div className="admin-toggle-label">Account Status</div>
                        <div className="admin-toggle-hint">
                          {selectedUser.is_active !== false ? 'Active — user can log in and use the system' : 'Deactivated — user cannot book or be booked'}
                        </div>
                      </div>
                      <label className="admin-toggle-switch" aria-label={selectedUser.is_active !== false ? 'Deactivate account' : 'Activate account'}>
                        <input
                          type="checkbox"
                          checked={selectedUser.is_active !== false}
                          onChange={() => handleToggleActive(selectedUser.id, selectedUser.is_active !== false)}
                          disabled={togglingActive}
                        />
                        <span className={`admin-toggle-track${selectedUser.is_active !== false ? ' on' : ''}${togglingActive ? ' disabled' : ''}`}>
                          <span className="admin-toggle-thumb" />
                        </span>
                      </label>
                    </div>
                  )}

                  {isDean && selectedUser.id !== user?.id && selectedUser.role !== 'dean' && (
                    <div className="admin-toggle-row">
                      <div>
                        <div className="admin-toggle-label">Role</div>
                        <div className="admin-toggle-hint">Reassign between student, faculty, and program chair.</div>
                      </div>
                      <button
                        onClick={() => setRoleModal({ user: selectedUser, newRole: REASSIGNABLE_ROLES.includes(selectedUser.role) ? selectedUser.role : 'student' })}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0.45rem 0.9rem', borderRadius: 9, border: '1.5px solid #1a2d5a', background: '#fff', color: '#1a2d5a', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
                      >
                        <UserCog size={14} /> Change Role
                      </button>
                    </div>
                  )}

                  <div className="admin-detail-history">
                    <p className="admin-detail-hist-title">
                      {isFacultyRole(selectedUser.role) ? 'Requests Received' : 'Requests Made'}
                    </p>
                    {userRequests.length === 0 ? (
                      <div className="admin-detail-empty">No requests found.</div>
                    ) : userRequests.map(r => {
                      const st = REQ_STATUS_STYLE[r.status] || REQ_STATUS_STYLE.Cancelled;
                      const otherParty = isFacultyRole(selectedUser.role)
                        ? (r.studentName || profileNameMap[r.studentId] || '—')
                        : (r.facultyName || profileNameMap[r.facultyId] || '—');
                      const timeLabel = r.startTime ? fmt12(r.startTime) + (r.endTime ? ` – ${fmt12(r.endTime)}` : '') : null;
                      return (
                        <div key={r.id} className="admin-req-card">
                          <div className="admin-req-card-top">
                            <span className="admin-req-card-name">{otherParty}</span>
                            <span className="admin-req-status" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{statusLabel(r.status)}</span>
                          </div>
                          <div className="admin-req-card-meta">{fmtDate(r.date)}{timeLabel ? ` · ${timeLabel}` : ''}</div>
                          {r.subject && <div className="admin-req-card-subject">{r.subject}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── APPOINTMENTS TAB ── */}
      {tab === 'appointments' && (
        <div className="admin-section">
          <p className="admin-section-title" style={{ marginBottom: '1rem' }}>
            All Appointments
            <span style={{ fontWeight: 500, color: 'var(--text-muted)', fontSize: '0.8rem' }}>— full audit log</span>
          </p>

          {/* Search + filters */}
          <div className="appt-controls">
            <div className="appt-search-wrap">
              <Search size={14} />
              <input
                className="appt-search"
                placeholder="Search student name, student ID, or faculty…"
                value={apptSearch}
                onChange={e => setApptSearch(e.target.value)}
              />
            </div>
            <div className="appt-filter-row">
              {['All', ...ALL_STATUSES].map(s => (
                <button key={s} className={`appt-chip${apptStatus === s ? ' active' : ''}`} onClick={() => setApptStatus(s)}>{s === 'All' ? s : statusLabel(s)}</button>
              ))}
            </div>
          </div>

          <div className="appt-controls" style={{ marginBottom: '0.75rem' }}>
            <ListFilter size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <div className="appt-filter-row">
              {[['all','All time'],['today','Today'],['week','Last 7 days'],['month','Last 30 days'],['custom','Custom']].map(([v, l]) => (
                <button key={v} className={`appt-chip${apptDatePreset === v ? ' active' : ''}`} onClick={() => setApptDatePreset(v)}>{l}</button>
              ))}
            </div>
            {apptDatePreset === 'custom' && (
              <div className="appt-date-range">
                <input type="date" className="appt-date-input" value={apptCustomFrom} max={apptCustomTo || today} onChange={e => setApptCustomFrom(e.target.value)} />
                <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>to</span>
                <input type="date" className="appt-date-input" value={apptCustomTo} min={apptCustomFrom} max={today} onChange={e => setApptCustomTo(e.target.value)} />
              </div>
            )}
            <span className="appt-count-label" style={{ marginLeft: 'auto' }}>
              {loading ? '…' : `${filteredAppts.length} record${filteredAppts.length !== 1 ? 's' : ''}`}
            </span>
          </div>

          {/* Table */}
          {loading ? (
            <div className="admin-empty">Loading…</div>
          ) : filteredAppts.length === 0 ? (
            <div className="admin-empty">No appointments match this filter.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="appt-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Faculty</th>
                    <th>Date &amp; Time</th>
                    <th>Type / Subject</th>
                    <th>Status</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAppts.slice((apptPage - 1) * APPT_PAGE_SIZE, apptPage * APPT_PAGE_SIZE).map(r => {
                    const st = REQ_STATUS_STYLE[r.status] || REQ_STATUS_STYLE.Cancelled;
                    const progRaw   = r.studentProgram || '';
                    const progAbbr  = progRaw ? ((progRaw.match(/\(([^)]+)\)/) || [])[1] || progRaw) : null;
                    const progLabel = [progAbbr, r.studentSection].filter(Boolean).join(' · ');
                    const timeLabel = r.startTime
                      ? `${fmt12(r.startTime)}${r.endTime ? ` – ${fmt12(r.endTime)}` : ''}`
                      : null;
                    const q = apptSearch.trim();
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className="appt-student-name"><Hl text={r.studentName} query={q} /></div>
                          {r.studentNo && (
                            <div className="appt-student-prog" style={{ fontFamily: 'ui-monospace, monospace' }}>
                              <Hl text={r.studentNo} query={q} />
                            </div>
                          )}
                          {progLabel && <div className="appt-student-prog">{progLabel}</div>}
                        </td>
                        <td>
                          <div className="appt-faculty-name"><Hl text={r.facultyName} query={q} /></div>
                          <div className="appt-faculty-dept">{r.facultyDept || 'CCS'}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{fmtDate(r.date)}</div>
                          {timeLabel && <div className="appt-time">{timeLabel}</div>}
                          {r.room && <div className="appt-type">Room {r.room}</div>}
                        </td>
                        <td>
                          <div className="appt-subject">{r.subject || <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>—</span>}</div>
                          <div className="appt-type">{r.consultationType || 'General'}</div>
                        </td>
                        <td>
                          <span className="appt-status" style={{ background: st.bg, color: st.color, borderColor: st.border }}>
                            {statusLabel(r.status)}
                          </span>
                          {(r.declineReason || r.cancelReason) && (
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 3, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                              title={r.declineReason || r.cancelReason}>
                              {r.declineReason || r.cancelReason}
                            </div>
                          )}
                        </td>
                        <td className="appt-created">{fmtDate(r.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredAppts.length > APPT_PAGE_SIZE && (() => {
                const totalPages = Math.ceil(filteredAppts.length / APPT_PAGE_SIZE);
                return (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.8rem 0.2rem 0.2rem', borderTop: '1px solid var(--border-color)', marginTop: '0.6rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      Page {apptPage} of {totalPages} ({filteredAppts.length} total)
                    </span>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        disabled={apptPage <= 1}
                        onClick={() => setApptPage(p => Math.max(1, p - 1))}
                        style={{ padding: '0.35rem 0.75rem', borderRadius: 7, border: '1.5px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '0.76rem', fontWeight: 700, cursor: apptPage <= 1 ? 'not-allowed' : 'pointer', opacity: apptPage <= 1 ? 0.45 : 1, fontFamily: 'inherit' }}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={apptPage >= totalPages}
                        onClick={() => setApptPage(p => Math.min(totalPages, p + 1))}
                        style={{ padding: '0.35rem 0.75rem', borderRadius: 7, border: '1.5px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '0.76rem', fontWeight: 700, cursor: apptPage >= totalPages ? 'not-allowed' : 'pointer', opacity: apptPage >= totalPages ? 0.45 : 1, fontFamily: 'inherit' }}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ── REPORTS TAB ── */}
      {tab === 'reports' && (
        <>
          {/* Filters */}
          <div className="admin-section" style={{ marginBottom: '1rem' }}>
            <p className="admin-section-title" style={{ marginBottom: '0.75rem' }}>Filters</p>
            <div className="admin-report-filters">
              {[['week','This Week'],['month','This Month'],['quarter','Last 90 Days'],['custom','Custom']].map(([v, l]) => (
                <button key={v} className={`admin-report-chip${rangePreset === v ? ' active' : ''}`} onClick={() => setRangePreset(v)}>{l}</button>
              ))}
              {rangePreset === 'custom' && (
                <div className="admin-report-date-range">
                  <input type="date" className="admin-report-date-input" value={customFrom} max={customTo || today} onChange={e => setCustomFrom(e.target.value)} />
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>to</span>
                  <input type="date" className="admin-report-date-input" value={customTo} min={customFrom} max={today} onChange={e => setCustomTo(e.target.value)} />
                </div>
              )}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Showing <strong>{filteredRequests.length}</strong> request{filteredRequests.length !== 1 ? 's' : ''} from <strong>{fromDate}</strong> to <strong>{toDate}</strong>
            </div>
          </div>

          {/* Charts row */}
          <div className="admin-charts-grid">
            {/* Consultation volume */}
            <div className="admin-chart-card">
              <p className="admin-chart-title">Consultation Volume</p>
              <p className="admin-chart-sub">Requests over time</p>
              <BarChart weeks={weekBuckets} />
            </div>

            {/* Status breakdown */}
            <div className="admin-chart-card">
              <p className="admin-chart-title">Status Breakdown</p>
              <p className="admin-chart-sub">Proportion by status</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem', flexWrap: 'wrap' }}>
                <DonutChart data={donutData} size={148} />
                <div className="admin-legend">
                  {donutData.map(d => (
                    <div className="admin-legend-item" key={d.label}>
                      <span className="admin-legend-dot" style={{ background: d.color }} />
                      {d.label} <strong>{d.value}</strong>
                    </div>
                  ))}
                  {donutData.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>No requests in range.</span>}
                </div>
              </div>
            </div>
          </div>

          {/* Faculty performance table */}
          <div className="admin-section">
            <p className="admin-section-title">Faculty Response Performance</p>
            {loading ? (
              <div className="admin-empty">Loading…</div>
            ) : facultyPerf.length === 0 ? (
              <div className="admin-empty">No faculty requests in this period.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="admin-table admin-perf-table">
                  <thead>
                    <tr>
                      <th>Faculty</th>
                      <th>Department</th>
                      <th style={{ textAlign: 'center' }}>Total</th>
                      <th style={{ textAlign: 'center' }}>Approved</th>
                      <th style={{ textAlign: 'center' }}>Declined</th>
                      <th style={{ textAlign: 'center' }}>Closed</th>
                      <th style={{ textAlign: 'center' }}>Pending</th>
                      <th>Response Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facultyPerf.map(f => (
                      <tr key={f.id}>
                        <td style={{ fontWeight: 700 }}>{f.name}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{f.dept}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{f.total}</td>
                        <td style={{ textAlign: 'center', color: '#16a34a', fontWeight: 700 }}>{f.approved}</td>
                        <td style={{ textAlign: 'center', color: '#dc2626', fontWeight: 700 }}>{f.declined}</td>
                        <td style={{ textAlign: 'center', color: '#7c3aed', fontWeight: 700 }}>{f.completed}</td>
                        <td style={{ textAlign: 'center', color: '#d97706', fontWeight: 700 }}>{f.pending}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div className="admin-perf-bar-wrap" style={{ flex: 1 }}>
                              <div className="admin-perf-bar" style={{ width: `${f.responseRate}%`, background: f.responseRate >= 80 ? '#22c55e' : f.responseRate >= 50 ? '#eab308' : '#ef4444' }} />
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', minWidth: 32 }}>{f.responseRate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── RATINGS TAB ── */}
      {tab === 'ratings' && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1.4rem', flexWrap: 'wrap' }}>
            {[
              { label: 'Rated Sessions', value: ratedRequests.length, color: '#f59e0b' },
              { label: 'Flagged Items', value: flaggedRequests.length, color: '#ef4444' },
              { label: 'Avg Rating', value: ratedRequests.length > 0 ? (ratedRequests.reduce((s,r) => s + r.satisfactionRating, 0) / ratedRequests.length).toFixed(1) : '—', color: '#6366f1' },
              { label: 'PC Reports Sent', value: flaggedRequests.filter(r => r.pcRemarks).length, color: '#0891b2' },
            ].map(m => (
              <div key={m.label} style={{ flex: '1 1 140px', background: 'var(--bg-secondary)', border: '1.5px solid var(--border-color)', borderRadius: 14, padding: '0.9rem 1.1rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.3rem' }}>{m.label}</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: m.color }}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* Faculty rating table */}
          <div className="admin-section" style={{ marginBottom: '1.4rem' }}>
            <p className="admin-section-title">Faculty Evaluation Summary</p>
            {facultyRatings.length === 0 ? (
              <div className="admin-empty">No closed sessions with ratings yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {facultyRatings.map(f => {
                  const isExpanded = ratingFacultyId === f.id;
                  const avgColor = f.avg === null ? '#9ca3af' : f.avg >= 4 ? '#16a34a' : f.avg >= 3 ? '#f59e0b' : '#ef4444';
                  return (
                    <div key={f.id} style={{ background: 'var(--bg-secondary)', border: '1.5px solid var(--border-color)', borderRadius: 12, overflow: 'hidden' }}>
                      <div
                        onClick={() => setRatingFacultyId(isExpanded ? null : f.id)}
                        style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.9rem 1.1rem', cursor: 'pointer', userSelect: 'none' }}
                      >
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: nameToColor(f.full_name), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                          {getInitials(f.full_name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{f.full_name}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{f.completed} session{f.completed !== 1 ? 's' : ''} · {f.rated.length} rated · {f.noShows} no-show{f.noShows !== 1 ? 's' : ''}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          {f.avg !== null ? (
                            <>
                              <Star size={14} fill={avgColor} stroke={avgColor} />
                              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: avgColor }}>{f.avg.toFixed(1)}</span>
                            </>
                          ) : <span style={{ fontSize: '0.78rem', color: '#9ca3af' }}>No ratings</span>}
                        </div>
                        {f.flagged.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: '#fee2e2', borderRadius: 20, padding: '0.2rem 0.6rem' }}>
                            <Flag size={11} color="#ef4444" />
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#b91c1c' }}>{f.flagged.length}</span>
                          </div>
                        )}
                        {isExpanded ? <ChevronUp size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} /> : <ChevronDown size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
                      </div>

                      {isExpanded && (
                        <div style={{ borderTop: '1px solid var(--border-color)', padding: '0.8rem 1.1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {f.fReqs.map(req => {
                            const isFlagged = req.completionStatus === 'no_show_faculty' || (req.satisfactionRating && req.satisfactionRating <= 2);
                            const hasPCReport = !!req.pcRemarks;
                            const hasDeanNote = !!req.deanNotes;
                            return (
                              <div key={req.id} style={{ background: isFlagged ? '#fff5f5' : 'var(--bg-primary)', border: `1px solid ${isFlagged ? '#fca5a5' : 'var(--border-color)'}`, borderRadius: 9, padding: '0.65rem 0.85rem' }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap' }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, fontSize: '0.83rem', color: 'var(--text-primary)' }}>{req.studentName}</div>
                                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                      {fmtDate(req.date)} · {req.subject || '—'}
                                      {req.completionStatus && <span style={{ marginLeft: 6, fontWeight: 700, color: req.completionStatus === 'no_show_faculty' ? '#dc2626' : req.completionStatus === 'no_show_student' ? '#b45309' : req.completionStatus === 'rescheduled' ? '#6d28d9' : '#16a34a' }}>· {req.completionStatus === 'no_show_faculty' ? 'Faculty No-Show' : req.completionStatus === 'no_show_student' ? 'Student No-Show' : req.completionStatus === 'rescheduled' ? 'Needs Follow-up' : 'Held'}</span>}
                                    </div>
                                    {req.satisfactionRating && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 4 }}>
                                        {[1,2,3,4,5].map(s => <Star key={s} size={11} fill={s <= req.satisfactionRating ? '#f59e0b' : 'none'} stroke={s <= req.satisfactionRating ? '#f59e0b' : '#d1d5db'} />)}
                                        {readComments(req.feedbackNotes) && <span style={{ fontSize: '0.72rem', color: '#6b7280', marginLeft: 4 }}>"{readComments(req.feedbackNotes)}"</span>}
                                      </div>
                                    )}
                                    {hasPCReport && <div style={{ fontSize: '0.72rem', color: '#0891b2', marginTop: 4, fontStyle: 'italic' }}><MessageSquare size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />PC: {req.pcRemarks}</div>}
                                    {hasDeanNote && <div style={{ fontSize: '0.72rem', color: '#7c3aed', marginTop: 3, fontStyle: 'italic' }}><MessageSquare size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />Dean: {req.deanNotes}</div>}
                                  </div>
                                  <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                                    {isPC && isFlagged && !hasPCReport && (
                                      <button onClick={() => { setPCReportModal({ req }); setPCRemarks(''); }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0.35rem 0.7rem', borderRadius: 7, border: '1.5px solid #fca5a5', background: '#fff5f5', color: '#b91c1c', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                                        <Send size={11} /> Flag to Dean
                                      </button>
                                    )}
                                    {isPC && hasPCReport && !hasDeanNote && (
                                      <span style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>Sent to Dean</span>
                                    )}
                                    {!isPC && isFlagged && (
                                      <button onClick={() => { setDeanModal({ req }); setDeanNoteText(req.deanNotes || ''); }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0.35rem 0.7rem', borderRadius: 7, border: '1.5px solid #c4b5fd', background: '#f5f3ff', color: '#6d28d9', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                                        <MessageSquare size={11} /> {hasDeanNote ? 'Edit Note' : 'Add Note'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── FEEDBACK TAB (PC only) ── */}
      {tab === 'feedback' && isPC && (() => {
        const evalRequests = requests.filter(r =>
          r.status === 'Completed' && r.satisfactionRating && r.satisfactionRating > 0 && r.completionStatus !== 'no_show_student'
        );
        const pcFaculty = profiles.filter(p => p.role === 'faculty' || p.role === 'program_chair');

        const facultyFeedback = pcFaculty.map(f => {
          const evals = evalRequests.filter(r => r.facultyId === f.id);
          const avg = evals.length > 0
            ? evals.reduce((s, r) => s + r.satisfactionRating, 0) / evals.length
            : null;
          return { ...f, evals, avg };
        }).sort((a, b) => {
          if (a.evals.length === 0 && b.evals.length === 0) return 0;
          if (a.evals.length === 0) return 1;
          if (b.evals.length === 0) return -1;
          return (b.avg || 0) - (a.avg || 0);
        });

        const overallRated = evalRequests.length;
        const overallAvg = overallRated > 0
          ? (evalRequests.reduce((s, r) => s + r.satisfactionRating, 0) / overallRated).toFixed(1)
          : null;

        return (
          <>
            <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1.4rem', flexWrap: 'wrap' }}>
              {[
                { label: 'Total Evaluations', value: overallRated, color: '#f59e0b' },
                { label: 'Faculty Evaluated', value: pcFaculty.filter(f => evalRequests.some(r => r.facultyId === f.id)).length, color: '#6366f1' },
                { label: 'Program Avg Rating', value: overallAvg ? `${overallAvg}/5` : '—', color: '#22c55e' },
              ].map(m => (
                <div key={m.label} style={{ flex: '1 1 140px', background: 'var(--bg-secondary)', border: '1.5px solid var(--border-color)', borderRadius: 14, padding: '0.9rem 1.1rem' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.3rem' }}>{m.label}</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: m.color }}>{loading ? '…' : m.value}</div>
                </div>
              ))}
            </div>

            <div className="admin-section">
              <p className="admin-section-title">
                <MessageSquare size={15} />
                Student Feedback by Faculty
              </p>
              {loading ? (
                <div className="admin-empty">Loading…</div>
              ) : facultyFeedback.length === 0 ? (
                <div className="admin-empty">No faculty in this program.</div>
              ) : (
                <div>
                  {facultyFeedback.map(f => {
                    const isExpanded = feedbackExpandedFaculty === f.id;
                    const avgColor = f.avg === null ? '#9ca3af'
                      : f.avg >= 4 ? '#16a34a'
                      : f.avg >= 3 ? '#f59e0b'
                      : '#ef4444';
                    return (
                      <div key={f.id} className="fb-faculty-card">
                        <div
                          className="fb-faculty-header"
                          onClick={() => setFeedbackExpandedFaculty(isExpanded ? null : f.id)}
                        >
                          <div style={{ width: 36, height: 36, borderRadius: '50%', background: f.avatar_color || nameToColor(f.full_name || ''), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                            {getInitials(f.full_name)}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="fb-faculty-name">{f.full_name || '—'}</div>
                            <div className="fb-faculty-meta">
                              {f.evals.length > 0 ? `${f.evals.length} evaluation${f.evals.length !== 1 ? 's' : ''}` : 'No evaluations yet'}
                            </div>
                          </div>
                          <div className="fb-avg">
                            {f.avg !== null ? (
                              <>
                                <Star size={14} fill={avgColor} stroke={avgColor} />
                                <span className="fb-avg-val" style={{ color: avgColor }}>{f.avg.toFixed(1)}</span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>/5</span>
                              </>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: '#9ca3af' }}>No ratings</span>
                            )}
                          </div>
                          {isExpanded
                            ? <ChevronUp size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                            : <ChevronDown size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          }
                        </div>

                        {isExpanded && (
                          <div className="fb-eval-list">
                            {f.evals.length === 0 ? (
                              <div className="fb-no-evals">No evaluations yet for this faculty member.</div>
                            ) : f.evals.map(ev => {
                              const rowKey = ev.id;
                              const isRowExpanded = feedbackExpandedRow === rowKey;
                              const notes = readComments(ev.feedbackNotes);
                              const snippet = notes.length > 100 ? notes.slice(0, 100) + '…' : notes;
                              return (
                                <div
                                  key={rowKey}
                                  className={`fb-eval-row${isRowExpanded ? ' expanded' : ''}`}
                                  onClick={() => setFeedbackExpandedRow(isRowExpanded ? null : rowKey)}
                                >
                                  <div className="fb-eval-top">
                                    <span className="fb-eval-student">{ev.studentName || 'Anonymous'}</span>
                                    <span className="fb-eval-date">{fmtDate(ev.date)}</span>
                                    <div className="fb-stars">
                                      {[1,2,3,4,5].map(s => (
                                        <Star key={s} size={11} fill={s <= ev.satisfactionRating ? '#f59e0b' : 'none'} stroke={s <= ev.satisfactionRating ? '#f59e0b' : '#d1d5db'} />
                                      ))}
                                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#78716c', marginLeft: 3 }}>{ev.satisfactionRating}/5</span>
                                    </div>
                                  </div>
                                  {notes && !isRowExpanded && (
                                    <div className="fb-eval-snippet">"{snippet}"</div>
                                  )}
                                  {notes && isRowExpanded && (
                                    <div className="fb-eval-full">"{notes}"</div>
                                  )}
                                  {!notes && (
                                    <div className="fb-eval-snippet" style={{ color: '#d1d5db' }}>No written notes.</div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* ── PC Report Modal ── */}
      {pcReportModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(3px)', padding: '1rem' }} onClick={() => setPCReportModal(null)}>
          <div style={{ background: '#fff', borderRadius: 16, width: '93%', maxWidth: 480, maxHeight: 'calc(100vh - 2rem)', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.22)', padding: '1.6rem 1.8rem', animation: 'fadeIn 0.17s ease' }} onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', margin: '0 0 0.3rem' }}>Flag Concern to Dean</h2>
            <p style={{ fontSize: '0.84rem', color: '#6b7280', marginBottom: '1.2rem', lineHeight: 1.5 }}>
              Flagging session with <strong style={{ color: '#1a2d5a' }}>{pcReportModal.req.facultyName}</strong> for <strong>{pcReportModal.req.studentName}</strong> on {fmtDate(pcReportModal.req.date)}.
              <br />The Dean will be notified and can review this concern.
            </p>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: '0.4rem' }}>Your remarks</div>
            <textarea
              value={pcRemarks}
              onChange={e => setPCRemarks(e.target.value)}
              placeholder="Describe the concern (low ratings, no-show pattern, etc.)..."
              rows={4}
              style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: 9, border: '1.5px solid #e5e8f0', fontFamily: 'inherit', fontSize: '0.84rem', resize: 'none', boxSizing: 'border-box', marginBottom: '1.2rem', outline: 'none', color: '#1f2937' }}
            />
            <div style={{ display: 'flex', gap: '0.7rem' }}>
              <button onClick={() => setPCReportModal(null)} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: '1.5px solid #e5e8f0', background: '#fff', color: '#1f2937', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
              <button onClick={handleSendPCReport} disabled={reportSubmitting} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: 'none', background: '#1a2d5a', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit', opacity: reportSubmitting ? 0.6 : 1 }}>
                {reportSubmitting ? 'Sending…' : 'Send to Dean'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Dean Intervention Modal ── */}
      {deanModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(3px)', padding: '1rem' }} onClick={() => setDeanModal(null)}>
          <div style={{ background: '#fff', borderRadius: 16, width: '93%', maxWidth: 480, maxHeight: 'calc(100vh - 2rem)', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.22)', padding: '1.6rem 1.8rem', animation: 'fadeIn 0.17s ease' }} onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', margin: '0 0 0.3rem' }}>Dean Intervention</h2>
            <p style={{ fontSize: '0.84rem', color: '#6b7280', marginBottom: '1.2rem', lineHeight: 1.5 }}>
              Session: <strong style={{ color: '#1a2d5a' }}>{deanModal.req.facultyName}</strong> with <strong>{deanModal.req.studentName}</strong> on {fmtDate(deanModal.req.date)}.
              {deanModal.req.pcRemarks && <><br /><span style={{ color: '#0891b2' }}>PC Remarks: {deanModal.req.pcRemarks}</span></>}
              <br /><span style={{ fontSize: '0.78rem' }}>Your note will be sent as a notification to the faculty member.</span>
            </p>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: '0.4rem' }}>Intervention note</div>
            <textarea
              value={deanNoteText}
              onChange={e => setDeanNoteText(e.target.value)}
              placeholder="Write your verdict or guidance for the faculty member..."
              rows={4}
              style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: 9, border: '1.5px solid #e5e8f0', fontFamily: 'inherit', fontSize: '0.84rem', resize: 'none', boxSizing: 'border-box', marginBottom: '1.2rem', outline: 'none', color: '#1f2937' }}
            />
            <div style={{ display: 'flex', gap: '0.7rem' }}>
              <button onClick={() => setDeanModal(null)} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: '1.5px solid #e5e8f0', background: '#fff', color: '#1f2937', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
              <button onClick={handleDeanIntervention} disabled={reportSubmitting} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: 'none', background: '#6d28d9', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit', opacity: reportSubmitting ? 0.6 : 1 }}>
                {reportSubmitting ? 'Saving…' : 'Send to Faculty'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Dean Change Role Modal (2-step confirmation) ── */}
      {roleModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(3px)', padding: '1rem' }} onClick={() => !roleSaving && setRoleModal(null)}>
          <div style={{ background: '#fff', borderRadius: 16, width: '93%', maxWidth: 420, boxShadow: '0 24px 60px rgba(0,0,0,0.22)', padding: '1.6rem 1.8rem', animation: 'fadeIn 0.17s ease' }} onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1f2937', margin: '0 0 0.3rem' }}>
              {roleModal.confirming ? 'Confirm Role Change' : 'Change Role'}
            </h2>
            {!roleModal.confirming ? (
              <>
                <p style={{ fontSize: '0.84rem', color: '#6b7280', marginBottom: '1.2rem', lineHeight: 1.5 }}>
                  Current role for <strong style={{ color: '#1a2d5a' }}>{roleModal.user.full_name || '—'}</strong>: {roleBadge(roleModal.user.role).label}.
                </p>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: '0.4rem' }}>New role</div>
                <select
                  value={roleModal.newRole}
                  onChange={e => setRoleModal(m => ({ ...m, newRole: e.target.value }))}
                  disabled={roleSaving}
                  style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: 9, border: '1.5px solid #e5e8f0', fontFamily: 'inherit', fontSize: '0.84rem', boxSizing: 'border-box', marginBottom: '1.2rem', color: '#1f2937', background: '#fff' }}
                >
                  {REASSIGNABLE_ROLES.map(r => <option key={r} value={r}>{roleBadge(r).label}</option>)}
                </select>
                <div style={{ display: 'flex', gap: '0.7rem' }}>
                  <button onClick={() => setRoleModal(null)} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: '1.5px solid #e5e8f0', background: '#fff', color: '#1f2937', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
                  <button onClick={() => setRoleModal(m => ({ ...m, confirming: true }))} disabled={roleModal.newRole === roleModal.user.role} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: 'none', background: '#1a2d5a', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: roleModal.newRole === roleModal.user.role ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: roleModal.newRole === roleModal.user.role ? 0.6 : 1 }}>
                    Continue
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderLeft: '4px solid #d97706', borderRadius: 9, padding: '0.85rem 1rem', margin: '0.75rem 0 1.2rem', fontSize: '0.84rem', color: '#78350f', lineHeight: 1.5 }}>
                  Are you sure you want to change <strong>{roleModal.user.full_name || 'this user'}</strong> from <strong>{roleBadge(roleModal.user.role).label}</strong> to <strong>{roleBadge(roleModal.newRole).label}</strong>? Their dashboard access and permissions will update immediately.
                </div>
                <div style={{ display: 'flex', gap: '0.7rem' }}>
                  <button onClick={() => setRoleModal(m => ({ ...m, confirming: false }))} disabled={roleSaving} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: '1.5px solid #e5e8f0', background: '#fff', color: '#1f2937', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit' }}>Back</button>
                  <button onClick={handleConfirmRoleChange} disabled={roleSaving} style={{ flex: 1, padding: '0.72rem', borderRadius: 9, border: 'none', background: '#1a2d5a', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit', opacity: roleSaving ? 0.6 : 1 }}>
                    {roleSaving ? 'Saving…' : 'Yes, Change Role'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminContent;
