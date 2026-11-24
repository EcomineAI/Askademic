import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, Users, GraduationCap, CalendarClock, CheckCircle, XCircle, Clock, X, BarChart2, Download, Search, ListFilter, Star, Flag, MessageSquare, Send, ChevronDown, ChevronUp, UserCog, ChevronRight, SearchX, LayoutDashboard, AlertCircle, Layers } from 'lucide-react';
import { getAllProfiles, getAllRequestsAdmin, submitPCReport, submitDeanIntervention, toggleUserActive, updateUserRole } from '../../supabase/api';
import { toast } from '../../supabase/ux';
import { useAuth } from '../../hooks/useAuth';
import { getInitials, fmt12, formatTime, formatRelativeTime } from '../../utils/dateUtils';
import { ALL_ROLES, DEPARTMENTS, statusLabel } from '../../utils/constants';

const PROGRAM_SCOPES = ['All', ...DEPARTMENTS];
const DEPT_NAMES = {
  All: 'All programs',
  CCS: 'CCS - College of Computer Studies',
  IT:  'IT - Information Technology',
  EMC: 'EMC - Entertainment and Multimedia Computing',
};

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
  Available:   '#16a34a',
  Busy:        '#dc2626',
  Unavailable: '#b91c1c',
};

const PIPE_TONE = {
  Pending:   'var(--adm-pending)',
  Approved:  'var(--adm-approved)',
  Completed: 'var(--adm-completed)',
  Declined:  'var(--adm-declined)',
  Cancelled: 'var(--adm-cancelled)',
  Expired:   'var(--adm-expired)',
};

const KPI_STATUSES = ['Pending', 'Approved', 'Completed', 'Declined', 'Cancelled'];

const AVATAR_COLORS = ['#5bc8c8','#2e4a87','#7c3aed','#0891b2','#0d9488','#6366f1'];
const nameToColor = (name = '') => AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];

const ROLE_BADGE = {
  faculty:       { cls: 'faculty',       label: 'Faculty' },
  student:       { cls: 'student',       label: 'Student' },
  program_chair: { cls: 'program-chair', label: 'Program chair' },
  dean:          { cls: 'dean',          label: 'Dean' },
};
const roleBadge = (role) => ROLE_BADGE[role] || { cls: 'no-role', label: 'No role' };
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
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>{w.count || ''}</span>
          <div style={{ width: '100%', height: Math.max(4, (w.count / max) * 90), background: '#3b82f6', borderRadius: '4px 4px 0 0', transition: 'height 0.4s ease', minHeight: 4 }} />
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{w.label}</span>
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
.admin-container {
  --adm-primary: var(--sidebar-bg, #1E3A5F);
  --adm-primary-ink: var(--text-primary, #1E3A5F);
  --adm-dean-bg: var(--sidebar-bg, #1E3A5F);
  --adm-accent: var(--accent, #2563EB);
  --adm-accent-line: color-mix(in srgb, var(--adm-accent) 45%, transparent);
  --adm-accent-wash: var(--accent-light, #EFF6FF);
  --adm-ring: var(--accent, #2563EB);
  --adm-card: #FFFFFF;
  --adm-head: #EEF3FA;
  --adm-surface: #E9EEF5;
  --adm-hover: #F1F5F9;
  --adm-avatar: #DCE6F2;
  --adm-border: #CBD5E1;
  --adm-border-soft: #E2E8F0;
  --adm-ink: #1E293B;
  --adm-muted: #475569;
  --adm-pending: #D97706;
  --adm-pending-ink: #B45309;
  --adm-pending-wash: #FFFBEB;
  --adm-approved: #2563EB;
  --adm-approved-ink: #1D4ED8;
  --adm-completed: #16A34A;
  --adm-completed-ink: #15803D;
  --adm-declined: #DC2626;
  --adm-declined-ink: #B91C1C;
  --adm-declined-wash: #FEF2F2;
  --adm-cancelled: #64748B;
  --adm-expired: #94A3B8;
  --adm-shadow: 0 1px 2px rgba(15,23,42,0.06);
  --adm-ease: cubic-bezier(0.2, 0, 0, 1);
  max-width: 1440px;
  color: var(--adm-ink);
  animation: adminEnter 180ms var(--adm-ease);
}
.dark .admin-container {
  --adm-primary: var(--sidebar-bg, #1E3A5F);
  --adm-primary-ink: #7BA4E0;
  --adm-dean-bg: #33598F;
  --adm-accent: #60A5FA;
  --adm-accent-line: rgba(96,165,250,0.5);
  --adm-accent-wash: rgba(96,165,250,0.12);
  --adm-ring: #60A5FA;
  --adm-card: #1B2336;
  --adm-head: #212C44;
  --adm-surface: #232D42;
  --adm-hover: rgba(255,255,255,0.05);
  --adm-avatar: rgba(123,164,224,0.16);
  --adm-border: rgba(255,255,255,0.1);
  --adm-border-soft: rgba(255,255,255,0.07);
  --adm-ink: #F8FAFC;
  --adm-muted: #94A3B8;
  --adm-pending: #F59E0B;
  --adm-pending-ink: #FBBF24;
  --adm-pending-wash: rgba(245,158,11,0.1);
  --adm-approved: #3B82F6;
  --adm-approved-ink: #93C5FD;
  --adm-completed: #22C55E;
  --adm-completed-ink: #4ADE80;
  --adm-declined: #EF4444;
  --adm-declined-ink: #F87171;
  --adm-declined-wash: rgba(239,68,68,0.12);
  --adm-cancelled: #94A3B8;
  --adm-expired: #64748B;
  --adm-shadow: 0 0 0 transparent;
}
@keyframes adminEnter { from { opacity: 0; } to { opacity: 1; } }
.admin-container :is(button, input, select, [tabindex]):focus-visible { outline: 2px solid var(--adm-ring); outline-offset: 2px; }
.admin-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }

.admin-header {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px 16px;
  padding: 14px 16px; margin-bottom: 4px; border-radius: 12px;
  background: var(--adm-primary); color: #FFFFFF;
  border: 1px solid transparent;
}
.dark .admin-header { border-color: rgba(255,255,255,0.1); }
.admin-header :is(button, input, select):focus-visible { outline-color: #93C5FD; }
.admin-header-main { min-width: 0; }
.admin-header h2 { font-size: 20px; font-weight: 600; color: #FFFFFF; margin: 0; letter-spacing: 0; line-height: 28px; }
.admin-header p  { color: rgba(255,255,255,0.8); font-size: 13px; line-height: 18px; margin: 2px 0 0; }
.admin-header-right { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }

.admin-scope {
  display: inline-flex; gap: 2px; padding: 3px;
  background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); border-radius: 8px;
}
.admin-scope-btn {
  min-width: 44px; min-height: 30px; padding: 0 12px; border: none; border-radius: 6px;
  background: transparent; color: rgba(255,255,255,0.85); font-family: inherit;
  font-size: 13px; font-weight: 500; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), color 150ms var(--adm-ease);
}
.admin-scope-btn:hover { background: rgba(255,255,255,0.12); color: #FFFFFF; }
.admin-scope-btn[aria-pressed="true"] { background: #FFFFFF; color: #1E3A5F; font-weight: 600; }

.admin-refresh-wrap { display: flex; align-items: center; gap: 12px; }
.admin-updated { font-size: 12px; line-height: 16px; color: rgba(255,255,255,0.78); white-space: nowrap; font-variant-numeric: tabular-nums; }

.admin-refresh-btn, .admin-export-btn {
  display: flex; align-items: center; gap: 8px; min-height: 36px;
  padding: 0 14px; border-radius: 8px; font-family: inherit;
  font-weight: 500; font-size: 13px; cursor: pointer;
  background: var(--adm-card); color: var(--adm-ink); border: 1px solid var(--adm-border);
  transition: background-color 150ms var(--adm-ease), border-color 150ms var(--adm-ease), color 150ms var(--adm-ease), opacity 150ms var(--adm-ease);
}
.admin-refresh-btn svg, .admin-export-btn svg { color: currentColor; }
.admin-refresh-btn:hover, .admin-export-btn:hover { background: var(--adm-hover); border-color: var(--adm-accent-line); }
.admin-header .admin-refresh-btn, .admin-header .admin-export-btn {
  background: rgba(255,255,255,0.1); color: #FFFFFF; border-color: rgba(255,255,255,0.28);
}
.admin-header .admin-refresh-btn:hover, .admin-header .admin-export-btn:hover { background: rgba(255,255,255,0.18); border-color: rgba(255,255,255,0.5); }
.admin-refresh-btn:disabled { opacity: 0.6; cursor: not-allowed; }

.admin-tab-bar {
  display: flex; gap: 4px; margin: 0 0 12px; padding: 0 4px;
  border-bottom: 1px solid var(--adm-border);
  overflow-x: auto; scrollbar-width: none;
}
.admin-tab-bar::-webkit-scrollbar { display: none; }
.admin-tab {
  position: relative; display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0;
  min-height: 40px; padding: 0 12px; border: none; border-radius: 8px 8px 0 0;
  background: transparent; color: var(--adm-muted);
  font-size: 14px; font-weight: 500; cursor: pointer; font-family: inherit;
  transition: color 150ms var(--adm-ease), background-color 150ms var(--adm-ease); white-space: nowrap;
}
.admin-tab::after {
  content: ''; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 3px; border-radius: 3px 3px 0 0;
  background: transparent; transition: background-color 150ms var(--adm-ease);
}
.admin-tab svg { color: currentColor; }
.admin-tab:hover { color: var(--adm-ink); background: var(--adm-hover); }
.admin-tab.active { color: var(--adm-primary-ink); font-weight: 600; }
.admin-tab.active::after { background: var(--adm-accent); }
.admin-tab-count {
  display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box;
  border-radius: 10px; background: var(--adm-declined-wash); color: var(--adm-declined-ink);
  font-size: 12px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums;
}

.admin-skel {
  display: inline-block; width: 2.4ch; height: 0.85em; border-radius: 4px; vertical-align: middle;
  background: linear-gradient(90deg, var(--adm-surface) 0%, var(--adm-hover) 50%, var(--adm-surface) 100%);
  background-size: 200% 100%; animation: adminShimmer 1.3s ease-in-out infinite;
}
@keyframes adminShimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.dark .admin-skel { background: linear-gradient(90deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.14) 50%, rgba(255,255,255,0.06) 100%); background-size: 200% 100%; }

@keyframes admin-spin { to { transform: rotate(360deg); } }
.spin { animation: admin-spin 0.8s linear infinite; }

.admin-overview { container-type: inline-size; display: flex; flex-direction: column; gap: 12px; padding-bottom: 16px; }

.admin-kpis { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 12px; }
.admin-kpi {
  --tone: var(--adm-cancelled);
  grid-column: span 2; position: relative; min-width: 0;
  display: flex; flex-direction: column; align-items: flex-start; gap: 4px;
  padding: 12px 16px; text-align: left; cursor: pointer; font-family: inherit;
  background: var(--adm-card); color: var(--adm-ink);
  border: 1px solid var(--adm-border); border-radius: 10px; box-shadow: var(--adm-shadow);
  transition: background-color 150ms var(--adm-ease), border-color 150ms var(--adm-ease), box-shadow 150ms var(--adm-ease);
}
.admin-kpi:hover { border-color: var(--adm-accent-line); background: var(--adm-hover); }
.admin-kpi[aria-pressed="true"] { border-color: var(--adm-accent); background: var(--adm-accent-wash); box-shadow: 0 0 0 1px var(--adm-accent); }
.admin-kpi.is-hero { grid-column: span 4; background: var(--adm-pending-wash); }
.admin-kpi.is-hero:hover { background: var(--adm-pending-wash); }
.admin-kpi.is-hero[aria-pressed="true"] { background: var(--adm-accent-wash); }
.admin-kpi.tone-pending   { --tone: var(--adm-pending); }
.admin-kpi.tone-approved  { --tone: var(--adm-approved); }
.admin-kpi.tone-completed { --tone: var(--adm-completed); }
.admin-kpi.tone-declined  { --tone: var(--adm-declined); }
.admin-kpi.tone-cancelled { --tone: var(--adm-cancelled); }
.admin-kpi-label { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; line-height: 18px; font-weight: 500; color: var(--adm-muted); }
.admin-kpi-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tone); flex-shrink: 0; }
.admin-kpi-value { font-size: 24px; line-height: 32px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--adm-ink); }
.admin-kpi.is-hero .admin-kpi-value { font-size: 32px; line-height: 36px; color: var(--adm-pending-ink); }
.admin-kpi-sub { font-size: 12px; line-height: 16px; color: var(--adm-muted); font-variant-numeric: tabular-nums; }
@container (max-width: 900px) {
  .admin-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .admin-kpi { grid-column: span 1; }
  .admin-kpi.is-hero { grid-column: span 4; }
}
@container (max-width: 520px) {
  .admin-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-kpi.is-hero { grid-column: span 2; }
}

.admin-ov-row { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 12px; align-items: stretch; }
@container (max-width: 760px) { .admin-ov-row { grid-template-columns: minmax(0, 1fr); } }

.admin-card {
  background: var(--adm-card); border: 1px solid var(--adm-border); border-radius: 12px;
  box-shadow: var(--adm-shadow); min-width: 0;
  display: flex; flex-direction: column;
}
.admin-card-head {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px;
  min-height: 44px; padding: 8px 16px; box-sizing: border-box;
  background: var(--adm-head); border-bottom: 1px solid var(--adm-border-soft); border-radius: 11px 11px 0 0;
}
.admin-card-title { margin: 0; display: inline-flex; align-items: center; gap: 8px; font-size: 15px; line-height: 20px; font-weight: 600; letter-spacing: 0; color: var(--adm-primary-ink); }
.admin-card-title svg { color: currentColor; flex-shrink: 0; }
.admin-card-note { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--adm-muted); font-variant-numeric: tabular-nums; }
.admin-card-body { padding: 8px; flex: 1; display: flex; flex-direction: column; min-width: 0; }

.admin-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: var(--adm-cancelled); }
.admin-dot.is-pending { background: var(--adm-pending); }
.admin-dot.is-neg { background: var(--adm-declined); }
.admin-dot.is-pos { background: var(--adm-completed); }
.admin-attn-status { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; line-height: 18px; font-weight: 500; color: var(--adm-muted); }

.admin-list { display: flex; flex-direction: column; flex: 1; gap: 2px; }
.admin-row {
  flex: 1; width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto 16px; align-items: center; gap: 12px;
  min-height: 52px; padding: 8px 10px 8px 12px; text-align: left; box-sizing: border-box;
  border: none; border-radius: 8px; background: transparent; color: var(--adm-ink); font-family: inherit; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), box-shadow 150ms var(--adm-ease);
}
.admin-row.no-chev { grid-template-columns: minmax(0, 1fr) auto; }
.admin-row + .admin-row { box-shadow: 0 -1px 0 var(--adm-border-soft); }
.admin-row:hover { background: var(--adm-hover); }
.admin-row[aria-pressed="true"] { background: var(--adm-accent-wash); box-shadow: inset 0 0 0 1px var(--adm-accent); }
.admin-row-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.admin-row-label { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; line-height: 20px; font-weight: 500; color: var(--adm-ink); }
.admin-row-sub { font-size: 12px; line-height: 16px; color: var(--adm-muted); }
.admin-row-value { font-size: 24px; line-height: 28px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--adm-ink); text-align: right; min-width: 2ch; }
.admin-row-value.is-zero { color: var(--adm-muted); }
.admin-row-value.is-pending { color: var(--adm-pending-ink); }
.admin-row-value.is-neg { color: var(--adm-declined-ink); }
.admin-row-chev { color: var(--adm-muted); }

.admin-pipe { container-type: inline-size; }
.admin-pipe-total {
  display: inline-flex; align-items: baseline; gap: 6px; min-height: 32px; padding: 4px 10px;
  border: 1px solid var(--adm-border); border-radius: 8px; background: var(--adm-card); color: var(--adm-ink);
  font-family: inherit; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), border-color 150ms var(--adm-ease);
}
.admin-pipe-total:hover { border-color: var(--adm-accent-line); }
.admin-pipe-total[aria-pressed="true"] { border-color: var(--adm-accent); background: var(--adm-accent-wash); }
.admin-pipe-total-value { font-size: 16px; line-height: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.admin-pipe-total-label { font-size: 13px; line-height: 18px; color: var(--adm-muted); }
.admin-pipe-body { padding: 12px 16px 8px; }
.admin-pipe-hint { margin: 0 0 8px; font-size: 12px; line-height: 16px; color: var(--adm-muted); }
.admin-pipe-bar {
  display: flex; gap: 2px; height: 14px; border-radius: 4px; overflow: hidden;
  background: var(--adm-surface); margin-bottom: 8px;
}
.admin-pipe-seg { flex-basis: 0; min-width: 4px; }
.admin-pipe-legend { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px 12px; margin: 0 -8px; }
@container (max-width: 760px) { .admin-pipe-legend { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 480px) { .admin-pipe-legend { grid-template-columns: minmax(0, 1fr); } }
.admin-pipe-row {
  display: grid; grid-template-columns: 10px minmax(0, 1fr) auto 4.5ch; align-items: center; gap: 10px;
  min-height: 36px; padding: 0 8px; width: 100%; box-sizing: border-box; text-align: left;
  border: none; border-radius: 6px; background: transparent; color: var(--adm-ink); font-family: inherit; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), box-shadow 150ms var(--adm-ease);
}
.admin-pipe-row:hover { background: var(--adm-hover); }
.admin-pipe-row[aria-pressed="true"] { background: var(--adm-accent-wash); box-shadow: inset 0 0 0 1px var(--adm-accent); }
.admin-pipe-dot { width: 10px; height: 10px; border-radius: 3px; }
.admin-pipe-row-label { font-size: 13px; line-height: 18px; color: var(--adm-ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-pipe-row-value { font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--adm-ink); text-align: right; }
.admin-pipe-row-pct { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--adm-muted); text-align: right; }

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

.admin-users-head-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.admin-users-sub { margin: 0; font-size: 12px; line-height: 16px; color: var(--adm-muted); }
.admin-count-pill {
  display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 7px; box-sizing: border-box;
  border-radius: 10px; background: var(--adm-avatar); color: var(--adm-primary-ink);
  font-size: 12px; line-height: 1; font-weight: 600; font-variant-numeric: tabular-nums;
}
.admin-users-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 0 1 auto; }
.admin-filter-chip {
  display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 10px;
  border-radius: 8px; border: 1px solid var(--adm-accent); background: var(--adm-accent-wash); color: var(--adm-approved-ink);
  font-family: inherit; font-size: 13px; font-weight: 500; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), border-color 150ms var(--adm-ease);
}
.admin-filter-chip:hover { background: var(--adm-card); }
.admin-user-search { position: relative; flex: 1 1 220px; min-width: 180px; }
.admin-user-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--adm-muted); pointer-events: none; }
.admin-user-search input {
  width: 100%; min-height: 32px; padding: 0 10px 0 32px; box-sizing: border-box;
  border: 1px solid var(--adm-border); border-radius: 8px; background: var(--adm-card);
  color: var(--adm-ink); font-family: inherit; font-size: 13px; outline: none;
  transition: border-color 150ms var(--adm-ease);
}
.admin-user-search input:focus { border-color: var(--adm-accent); }
.admin-user-search input::placeholder { color: var(--adm-muted); }

.admin-users .admin-body { gap: 12px; padding: 0 0 8px; }
.admin-left { container-type: inline-size; align-self: stretch; }
.admin-users-scroll { max-height: 560px; overflow: auto; scrollbar-width: thin; }
.admin-users-table { font-size: 13px; }
.admin-users-table thead th {
  position: sticky; top: 0; z-index: 1; background: var(--adm-surface);
  white-space: nowrap; height: 32px; padding: 0 12px;
  font-size: 12px; line-height: 16px; font-weight: 600; text-transform: none; letter-spacing: 0; color: var(--adm-muted);
  border-bottom: 1px solid var(--adm-border);
}
.admin-users-table td { height: 40px; padding: 0 12px; color: var(--adm-ink); border-bottom: 1px solid var(--adm-border-soft); }
.admin-users-table th:first-child, .admin-users-table td:first-child { padding-left: 16px; }
.admin-users-table th:last-child, .admin-users-table td:last-child { padding-right: 16px; }
.admin-users-table th.col-num, .admin-users-table td.col-num { text-align: right; }
.admin-users-table tr.clickable td { transition: background-color 150ms var(--adm-ease); }
.admin-users-table tr.clickable:hover td { background: var(--adm-hover); }
.admin-users-table tr.row-selected td { background: var(--adm-accent-wash) !important; }
.admin-users-table tr.row-selected td:first-child { box-shadow: inset 2px 0 0 var(--adm-accent); }
.admin-users-table tr.is-inactive .admin-user-name { color: var(--adm-muted); }
.admin-muted { color: var(--adm-muted); }
.admin-users-table td.col-joined { color: var(--adm-muted); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }

.admin-user-btn {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 0;
  border: none; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; border-radius: 6px;
}
.admin-avatar {
  width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; box-sizing: border-box;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--adm-avatar); color: var(--adm-primary-ink); font-size: 11px; font-weight: 600;
}
.admin-user-text { min-width: 0; display: flex; flex-direction: column; }
.admin-user-name { font-weight: 500; font-size: 13px; line-height: 18px; color: var(--adm-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-user-sub { font-size: 12px; line-height: 16px; color: var(--adm-muted); display: flex; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; }
.admin-user-meta { display: none; font-size: 12px; line-height: 16px; color: var(--adm-muted); align-items: center; gap: 4px; }
.admin-inactive-tag { font-size: 12px; line-height: 16px; font-weight: 500; color: var(--adm-declined-ink); }
.admin-prog-chip {
  display: inline-block; height: 22px; line-height: 20px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--adm-border); border-radius: 6px; font-size: 12px; color: var(--adm-muted); white-space: nowrap;
  max-width: 160px; overflow: hidden; text-overflow: ellipsis; vertical-align: middle;
}
.admin-status { display: inline-flex; align-items: center; white-space: nowrap; color: var(--adm-ink); font-size: 13px; }

@container (max-width: 720px) {
  .admin-users-table .col-joined { display: none; }
}
@container (max-width: 540px) {
  .admin-users-table .col-program, .admin-users-table .col-status { display: none; }
  .admin-user-meta { display: flex; }
  .admin-users-scroll { max-height: none; }
  .admin-users-table td, .admin-users-table th { padding-left: 8px; padding-right: 8px; }
  .admin-users-table th:first-child, .admin-users-table td:first-child { padding-left: 12px; }
  .admin-users-table th:last-child, .admin-users-table td:last-child { padding-right: 12px; }
}

.admin-users-skel { display: flex; flex-direction: column; gap: 12px; padding: 12px 16px 16px; }
.admin-skel-row { display: flex; align-items: center; gap: 12px; }
.admin-skel.admin-skel-avatar { width: 28px; height: 28px; border-radius: 50%; }
.admin-skel.admin-skel-line { width: min(260px, 60%); height: 12px; }
.admin-users-empty { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 40px 16px; }
.admin-users-empty svg { color: var(--adm-muted); }
.admin-users-empty p { margin: 0; font-size: 14px; color: var(--adm-muted); }

.admin-role-badge {
  display: inline-flex; align-items: center; height: 22px; padding: 0 8px; box-sizing: border-box; border-radius: 6px;
  font-size: 12px; line-height: 1; font-weight: 500; white-space: nowrap;
  background: var(--adm-surface); color: var(--adm-ink);
}
.admin-role-badge.dean { background: var(--adm-dean-bg); color: #FFFFFF; }
.admin-role-badge.no-role { background: var(--adm-declined-wash); color: var(--adm-declined-ink); }

.admin-status-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; flex-shrink: 0; }
.admin-req-count { font-size: 13px; font-variant-numeric: tabular-nums; color: var(--adm-muted); }
.admin-req-count.has { color: var(--adm-ink); font-weight: 600; }
.admin-empty { text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 2rem 0; }

@media (pointer: coarse) {
  .admin-scope-btn, .admin-tab, .admin-refresh-btn, .admin-export-btn, .admin-filter-chip, .admin-user-search input, .admin-pipe-row, .admin-pipe-total, .admin-row, .admin-kpi { min-height: 44px; }
  .admin-user-btn, .admin-users-table td { min-height: 44px; height: 44px; }
}
@media (max-width: 600px) {
  .admin-header { padding: 12px; }
  .admin-header h2 { font-size: 18px; line-height: 24px; }
  .admin-header-right { width: 100%; justify-content: space-between; }
}
@media (prefers-reduced-motion: reduce) {
  .admin-container, .admin-container *, .admin-container *::after { animation: none !important; transition: none !important; }
}

.admin-detail-panel {
  width: 320px; flex-shrink: 0; margin: 12px 12px 4px 0; box-sizing: border-box;
  background: var(--adm-card); border: 1px solid var(--adm-border);
  border-radius: 10px; overflow: hidden; box-shadow: var(--adm-shadow);
  animation: adminDetailIn 160ms var(--adm-ease);
}
@keyframes adminDetailIn { from { opacity: 0; } to { opacity: 1; } }
.admin-detail-head { padding: 12px 12px 12px 16px; background: var(--adm-head); border-bottom: 1px solid var(--adm-border-soft); display: flex; align-items: flex-start; gap: 12px; }
.admin-detail-avatar { width: 40px; height: 40px; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: var(--adm-primary-ink); background: var(--adm-avatar); flex-shrink: 0; }
.admin-detail-info { flex: 1; min-width: 0; }
.admin-detail-name { font-size: 15px; line-height: 20px; font-weight: 600; color: var(--adm-ink); margin: 0 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-detail-meta { font-size: 12px; line-height: 16px; color: var(--adm-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-variant-numeric: tabular-nums; }
.admin-detail-close { background: none; border: none; color: var(--adm-muted); cursor: pointer; width: 32px; height: 32px; border-radius: 6px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; transition: color 150ms var(--adm-ease), background-color 150ms var(--adm-ease); }
.admin-detail-close:hover { background: var(--adm-hover); color: var(--adm-ink); }
.admin-detail-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; padding: 12px 16px; border-bottom: 1px solid var(--adm-border-soft); }
.admin-detail-stat { background: var(--adm-surface); border-radius: 8px; padding: 6px 8px; min-width: 0; }
.admin-detail-stat-val { font-size: 18px; line-height: 24px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--adm-ink); }
.admin-detail-stat-lbl { font-size: 12px; line-height: 16px; color: var(--adm-muted); font-weight: 400; }
.admin-detail-history { padding: 12px 16px; max-height: 460px; overflow-y: auto; scrollbar-width: none; }
.admin-detail-history::-webkit-scrollbar { display: none; }
.admin-detail-hist-title { font-size: 13px; line-height: 18px; font-weight: 600; color: var(--adm-primary-ink); margin: 0 0 8px; }
.admin-req-card { background: var(--adm-card); border: 1px solid var(--adm-border-soft); border-radius: 8px; padding: 8px 10px; margin-bottom: 6px; display: flex; flex-direction: column; gap: 2px; }
.admin-req-card:last-child { margin-bottom: 0; }
.admin-req-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.admin-req-card-name { font-size: 13px; line-height: 18px; font-weight: 500; color: var(--adm-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-req-status { font-size: 11px; line-height: 16px; font-weight: 600; padding: 0 7px; border-radius: 6px; border: 1px solid; flex-shrink: 0; white-space: nowrap; }
.admin-req-card-meta { font-size: 12px; line-height: 16px; color: var(--adm-muted); font-variant-numeric: tabular-nums; }
.admin-req-card-subject { font-size: 12px; line-height: 16px; color: var(--adm-muted); font-style: italic; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-detail-empty { text-align: center; padding: 24px 0; color: var(--adm-muted); font-size: 13px; }
.admin-role-btn {
  display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px; border-radius: 8px;
  border: 1px solid var(--adm-primary-ink); background: var(--adm-card); color: var(--adm-primary-ink);
  font-family: inherit; font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer;
  transition: background-color 150ms var(--adm-ease), color 150ms var(--adm-ease);
}
.admin-role-btn:hover { background: var(--adm-head); }
@media (pointer: coarse) { .admin-detail-close, .admin-role-btn { min-height: 44px; min-width: 44px; } }

/* Reports */
.admin-report-filters { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.2rem; align-items: center; }
.admin-report-chip { padding: 0.32rem 0.9rem; border-radius: 50px; border: 1.5px solid var(--border-color); background: var(--bg-secondary); color: var(--text-muted); font-size: 0.78rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: all 0.13s; white-space: nowrap; }
.admin-report-chip:hover { border-color: #1a2d5a; color: #1a2d5a; }
.admin-report-chip.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }
@media (pointer: coarse) { .admin-report-chip { min-height: 44px; } }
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
  .admin-detail-panel { width: auto; align-self: stretch; margin: 0 12px 8px; }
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
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 10px 16px; border-top: 1px solid var(--adm-border-soft, var(--border-color));
}
.admin-toggle-label { font-size: 13px; line-height: 18px; font-weight: 600; color: var(--adm-ink, var(--text-primary)); }
.admin-toggle-hint { font-size: 12px; line-height: 16px; color: var(--adm-muted, var(--text-muted)); margin-top: 2px; }
.admin-toggle-switch { position: relative; width: 40px; height: 22px; flex-shrink: 0; cursor: pointer; }
.admin-toggle-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
.admin-toggle-switch:focus-within .admin-toggle-track { outline: 2px solid var(--adm-ring); outline-offset: 2px; }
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
  const [userSearch, setUserSearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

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
      const now = new Date();
      setLastUpdated(`${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`);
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
    { label: 'Total requests', value: requests.length,   icon: CalendarClock, color: '#f97316', filter: 'Total Requests' },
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

  const toggleFilter = (f) => setActiveFilter(prev => prev === f ? null : f);
  const metricByFilter = Object.fromEntries(metrics.map(m => [m.filter, m]));
  const filterLabel = activeFilter ? (metricByFilter[activeFilter]?.label || statusLabel(activeFilter)) : '';

  const unresolvedFlags = flaggedRequests.filter(r => !r.pcRemarks && !r.deanNotes).length;
  const facultyNoShows = requests.filter(r => r.completionStatus === 'no_show_faculty').length;
  const attentionTotal = counts.Pending + unresolvedFlags + facultyNoShows;
  const oldestPending = requests
    .filter(r => r.status === 'Pending' && r.createdAt)
    .reduce((min, r) => (!min || new Date(r.createdAt).getTime() < new Date(min).getTime() ? r.createdAt : min), null);
  const attentionItems = [
    { key: 'flagged', label: 'Flagged sessions', sub: 'Low ratings or no-shows awaiting review', value: unresolvedFlags },
    { key: 'noshow',  label: 'Faculty no-shows', sub: 'Closed sessions the faculty missed',       value: facultyNoShows },
  ];

  const chairCount = faculty.filter(p => p.role === 'program_chair').length;
  const deanCount = faculty.filter(p => p.role === 'dean').length;
  const inactiveStudents = students.filter(p => p.is_active === false).length;
  const peopleTiles = [
    { ...metricByFilter.Faculty, sub: [chairCount && `${chairCount} program chair${chairCount !== 1 ? 's' : ''}`, deanCount && `${deanCount} dean`].filter(Boolean).join(' · ') },
    { ...metricByFilter.Students, sub: inactiveStudents ? `${inactiveStudents} deactivated` : '' },
  ];

  const pipeline = ALL_STATUSES.map(s => ({ status: s, label: statusLabel(s), value: counts[s], color: PIPE_TONE[s] }));
  const pipelineSummary = requests.length === 0
    ? 'No requests yet'
    : `Request status distribution: ${pipeline.filter(s => s.value > 0).map(s => `${s.label} ${s.value}`).join(', ')}`;

  const userQuery = userSearch.trim().toLowerCase();
  const visibleProfiles = userQuery
    ? filteredProfiles.filter(p => [p.full_name, p.email, p.program, p.department].some(v => v && String(v).toLowerCase().includes(userQuery)))
    : filteredProfiles;
  const usersSubtitle = !activeFilter ? 'Select a user to see their request history'
    : activeFilter === 'Faculty' ? 'Faculty, program chairs and dean'
    : activeFilter === 'Students' ? 'Student accounts'
    : activeFilter === 'Total Requests' ? 'Users involved in at least one request'
    : `Users with at least one ${filterLabel.toLowerCase()} request`;

  const headerSubtitle = isPC
    ? `${viewerProgram || 'Your program'} · faculty, students and consultation requests`
    : programFilter === 'All'
      ? 'All programs · users and consultation requests'
      : `${programFilter} only · users and consultation requests`;

  const adminTabs = [
    { id: 'overview',     label: 'Overview',     icon: LayoutDashboard },
    { id: 'appointments', label: 'Appointments', icon: CalendarClock },
    { id: 'reports',      label: 'Reports',      icon: BarChart2 },
    { id: 'ratings',      label: 'Ratings',      icon: Star, badge: unresolvedFlags },
    ...(isPC ? [{ id: 'feedback', label: 'Feedback', icon: MessageSquare }] : []),
  ];

  return (
    <div className="admin-container">
      <style>{adminStyles}</style>

      <header className="admin-header">
        <div className="admin-header-main">
          <h2>{isPC ? 'Program chair dashboard' : 'Dean dashboard'}</h2>
          <p>{headerSubtitle}</p>
        </div>
        <div className="admin-header-right">
          {isDean && (
            <div className="admin-scope" role="group" aria-label="Program scope">
              {PROGRAM_SCOPES.map(val => (
                <button
                  key={val}
                  type="button"
                  className="admin-scope-btn"
                  aria-pressed={programFilter === val}
                  title={DEPT_NAMES[val] || val}
                  onClick={() => setProgramFilter(val)}
                >{val}</button>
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
                <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Monthly CSV
              </button>
              <button className="admin-export-btn" onClick={() => exportCSV(filteredRequests, profiles)}>
                <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Export CSV
              </button>
            </div>
          )}
          {tab === 'appointments' && (
            <button className="admin-export-btn" onClick={exportApptsCSV}>
              <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Export CSV
            </button>
          )}
          <div className="admin-refresh-wrap">
            {lastUpdated && !loading && (
              <span className="admin-updated" aria-live="polite">Updated {formatTime(lastUpdated)}</span>
            )}
            <button type="button" className="admin-refresh-btn" onClick={load} disabled={loading || refreshing}>
              <RefreshCw size={16} strokeWidth={1.5} className={loading || refreshing ? 'spin' : ''} aria-hidden="true" />
              {loading ? 'Loading…' : refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>
      </header>

      <nav className="admin-tab-bar" aria-label="Dashboard sections">
        {adminTabs.map(t => (
          <button
            key={t.id}
            type="button"
            className={`admin-tab${tab === t.id ? ' active' : ''}`}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={16} strokeWidth={1.75} aria-hidden="true" />
            {t.label}
            {t.badge > 0 && (
              <>
                <span className="admin-tab-count" aria-hidden="true">{t.badge}</span>
                <span className="admin-sr">, {t.badge} flagged session{t.badge !== 1 ? 's' : ''} awaiting review</span>
              </>
            )}
          </button>
        ))}
      </nav>

      {/* ── OVERVIEW TAB ── */}
      {tab === 'overview' && (
        <div className="admin-overview">
          <div className="admin-kpis" role="group" aria-label="Filter users by request status">
            {KPI_STATUSES.map(s => {
              const isActive = activeFilter === s;
              const isHero = s === 'Pending';
              const value = counts[s];
              const sub = loading ? ' '
                : isHero ? (oldestPending ? `Oldest sent ${formatRelativeTime(oldestPending)}` : 'Nothing waiting on faculty')
                : requests.length === 0 ? 'No requests yet'
                : `${Math.round((value / requests.length) * 100)}% of requests`;
              return (
                <button
                  key={s}
                  type="button"
                  className={`admin-kpi tone-${s.toLowerCase()}${isHero ? ' is-hero' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => toggleFilter(s)}
                >
                  <span className="admin-kpi-label"><span className="admin-kpi-dot" aria-hidden="true" />{statusLabel(s)}</span>
                  <span className="admin-kpi-value">{loading ? <span className="admin-skel" /> : value}</span>
                  <span className="admin-kpi-sub">{sub}</span>
                </button>
              );
            })}
          </div>

          <div className="admin-ov-row">
            <section className="admin-card admin-attn" aria-labelledby="admin-attn-title">
              <div className="admin-card-head">
                <h3 id="admin-attn-title" className="admin-card-title">
                  <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />Needs attention
                </h3>
                {!loading && (
                  <span className="admin-attn-status">
                    <span className={`admin-dot ${attentionTotal > 0 ? 'is-pending' : 'is-pos'}`} aria-hidden="true" />
                    {attentionTotal > 0
                      ? `${attentionTotal} open item${attentionTotal !== 1 ? 's' : ''}`
                      : 'All clear'}
                  </span>
                )}
              </div>
              <div className="admin-card-body">
                <div className="admin-list">
                  <button
                    type="button"
                    className="admin-row no-chev"
                    aria-pressed={activeFilter === 'Pending'}
                    onClick={() => toggleFilter('Pending')}
                  >
                    <span className="admin-row-text">
                      <span className="admin-row-label">
                        <span className={`admin-dot${!loading && counts.Pending > 0 ? ' is-pending' : ''}`} aria-hidden="true" />
                        Pending requests
                      </span>
                      <span className="admin-row-sub">Awaiting a faculty response</span>
                    </span>
                    <span className={`admin-row-value${!loading && counts.Pending > 0 ? ' is-pending' : ' is-zero'}`}>
                      {loading ? <span className="admin-skel" /> : counts.Pending}
                    </span>
                  </button>
                  {attentionItems.map(a => (
                    <button
                      key={a.key}
                      type="button"
                      className="admin-row"
                      onClick={() => setTab('ratings')}
                      aria-label={`${a.label}: ${loading ? 'loading' : a.value}. Open Ratings`}
                    >
                      <span className="admin-row-text">
                        <span className="admin-row-label">
                          <span className={`admin-dot${!loading && a.value > 0 ? ' is-neg' : ''}`} aria-hidden="true" />
                          {a.label}
                        </span>
                        <span className="admin-row-sub">{a.sub}</span>
                      </span>
                      <span className={`admin-row-value${!loading && a.value > 0 ? ' is-neg' : ' is-zero'}`}>
                        {loading ? <span className="admin-skel" /> : a.value}
                      </span>
                      <ChevronRight size={16} strokeWidth={1.75} className="admin-row-chev" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="admin-card admin-people" aria-labelledby="admin-people-title">
              <div className="admin-card-head">
                <h3 id="admin-people-title" className="admin-card-title">
                  <Users size={16} strokeWidth={1.75} aria-hidden="true" />People
                </h3>
                {!loading && <span className="admin-card-note">{faculty.length + students.length} accounts</span>}
              </div>
              <div className="admin-card-body">
                <div className="admin-list">
                  {peopleTiles.map(m => (
                    <button
                      key={m.filter}
                      type="button"
                      className="admin-row no-chev"
                      aria-pressed={activeFilter === m.filter}
                      onClick={() => toggleFilter(m.filter)}
                    >
                      <span className="admin-row-text">
                        <span className="admin-row-label">{m.label}</span>
                        {!loading && m.sub && <span className="admin-row-sub">{m.sub}</span>}
                      </span>
                      <span className="admin-row-value">{loading ? <span className="admin-skel" /> : m.value}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <section className="admin-card admin-pipe" aria-labelledby="admin-pipe-title">
            <div className="admin-card-head">
              <h3 id="admin-pipe-title" className="admin-card-title">
                <Layers size={16} strokeWidth={1.75} aria-hidden="true" />Requests by status
              </h3>
              <button
                type="button"
                className="admin-pipe-total"
                aria-pressed={activeFilter === 'Total Requests'}
                onClick={() => toggleFilter('Total Requests')}
              >
                <span className="admin-pipe-total-value">{loading ? <span className="admin-skel" /> : requests.length}</span>
                <span className="admin-pipe-total-label">total requests</span>
              </button>
            </div>
            <div className="admin-pipe-body">
              <p className="admin-pipe-hint">Select a status to list the users involved</p>
              <div className="admin-pipe-bar" role="img" aria-label={pipelineSummary}>
                {!loading && pipeline.filter(s => s.value > 0).map(s => (
                  <span key={s.status} className="admin-pipe-seg" style={{ flexGrow: s.value, background: s.color }} title={`${s.label}: ${s.value}`} />
                ))}
              </div>
              <div className="admin-pipe-legend">
                {pipeline.filter(s => s.status !== 'Expired' || s.value > 0).map(s => (
                  <button
                    key={s.status}
                    type="button"
                    className="admin-pipe-row"
                    aria-pressed={activeFilter === s.status}
                    onClick={() => toggleFilter(s.status)}
                  >
                    <span className="admin-pipe-dot" style={{ background: s.color }} aria-hidden="true" />
                    <span className="admin-pipe-row-label">{s.label}</span>
                    <span className="admin-pipe-row-value">{loading ? '–' : s.value}</span>
                    <span className="admin-pipe-row-pct">{loading || requests.length === 0 ? '' : `${Math.round((s.value / requests.length) * 100)}%`}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="admin-card admin-users" aria-labelledby="admin-users-title">
            <div className="admin-card-head">
              <div className="admin-users-head-text">
                <h3 id="admin-users-title" className="admin-card-title">
                  <UserCog size={16} strokeWidth={1.75} aria-hidden="true" />
                  {activeFilter ? filterLabel : 'User roles'}
                  <span className="admin-count-pill">{loading ? '–' : visibleProfiles.length}</span>
                </h3>
                <p className="admin-users-sub">{usersSubtitle}</p>
              </div>
              <div className="admin-users-tools">
                {activeFilter && (
                  <button type="button" className="admin-filter-chip" onClick={() => setActiveFilter(null)} aria-label={`Clear filter: ${filterLabel}`}>
                    <ListFilter size={16} strokeWidth={1.75} aria-hidden="true" />{filterLabel}<X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
                <div className="admin-user-search">
                  <Search size={16} strokeWidth={1.75} aria-hidden="true" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search name, email or program"
                    aria-label="Search users"
                  />
                </div>
              </div>
            </div>
            <div className="admin-body">
              <div className="admin-left">
                {loading ? (
                  <div className="admin-users-skel" aria-busy="true" aria-label="Loading users">
                    {[0, 1, 2, 3, 4].map(i => (
                      <div key={i} className="admin-skel-row">
                        <span className="admin-skel admin-skel-avatar" />
                        <span className="admin-skel admin-skel-line" />
                      </div>
                    ))}
                  </div>
                ) : visibleProfiles.length === 0 ? (
                  <div className="admin-empty admin-users-empty">
                    <SearchX size={24} strokeWidth={1.5} aria-hidden="true" />
                    <p>{userQuery ? `No users match “${userSearch.trim()}”` : 'No users match this filter'}</p>
                    {(userQuery || activeFilter) && (
                      <button type="button" className="admin-export-btn" onClick={() => { setUserSearch(''); setActiveFilter(null); }}>
                        Clear search and filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="admin-users-scroll">
                    <table className="admin-table admin-users-table">
                      <thead>
                        <tr>
                          <th scope="col">User</th>
                          <th scope="col" className="col-program">Program</th>
                          <th scope="col" className="col-status">Status</th>
                          <th scope="col">Role</th>
                          <th scope="col" className="col-num">Requests</th>
                          <th scope="col" className="col-joined">Joined</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleProfiles.map(p => {
                          const dotColor = STATUS_DOT_COLOR[p.status] || '#9ca3af';
                          const isSelected = selectedUser?.id === p.id;
                          const reqCount = getUserReqCount(p.id, p.role);
                          const deptOrProgram = isFacultyRole(p.role)
                            ? (p.program || p.department || 'CCS')
                            : (p.program ? ((p.program.match(/\(([^)]+)\)/) || [])[1] || p.program) : '—');
                          const studentNo = p.role === 'student' && p.email ? p.email.split('@')[0] : null;
                          const isInactive = p.is_active === false;
                          return (
                            <tr
                              key={p.id}
                              className={`clickable${isSelected ? ' row-selected' : ''}${isInactive ? ' is-inactive' : ''}`}
                              onClick={() => setSelectedUser(prev => prev?.id === p.id ? null : p)}
                            >
                              <td>
                                <button
                                  type="button"
                                  className="admin-user-btn"
                                  aria-expanded={isSelected}
                                  aria-controls={isSelected ? 'admin-user-detail' : undefined}
                                >
                                  <span className="admin-avatar" aria-hidden="true">
                                    {getInitials(p.full_name)}
                                  </span>
                                  <span className="admin-user-text">
                                    <span className="admin-user-name">{p.full_name || '—'}</span>
                                    {(studentNo || isInactive) && (
                                      <span className="admin-user-sub">
                                        {studentNo}
                                        {isInactive && <span className="admin-inactive-tag">Deactivated</span>}
                                      </span>
                                    )}
                                    <span className="admin-user-meta">
                                      {deptOrProgram}
                                      {isFacultyRole(p.role) && p.status && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="admin-status-dot" style={{ background: dotColor, marginRight: 0 }} />
                                          {p.status}
                                        </>
                                      )}
                                    </span>
                                  </span>
                                </button>
                              </td>
                              <td className="col-program">
                                {deptOrProgram === '—'
                                  ? <span className="admin-muted">—</span>
                                  : <span className="admin-prog-chip" title={p.program || deptOrProgram}>{deptOrProgram}</span>}
                              </td>
                              <td className="col-status">
                                {isFacultyRole(p.role)
                                  ? <span className="admin-status"><span className="admin-status-dot" style={{ background: dotColor }} />{p.status || '—'}</span>
                                  : <span className="admin-muted">—</span>
                                }
                              </td>
                              <td>
                                <span className={`admin-role-badge ${roleBadge(p.role).cls}`}>
                                  {roleBadge(p.role).label}
                                </span>
                              </td>
                              <td className="col-num"><span className={`admin-req-count${reqCount > 0 ? ' has' : ''}`}>{reqCount}</span></td>
                              <td className="col-joined">{fmtDate(p.created_at)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedUser && (
                <div className="admin-detail-panel" id="admin-user-detail" role="region" aria-label={`Details for ${selectedUser.full_name || 'user'}`}>
                  <div className="admin-detail-head">
                    <div className="admin-detail-avatar" aria-hidden="true">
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
                            ? <span>{selectedUser.email.split('@')[0]}</span>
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
                    <button type="button" className="admin-detail-close" onClick={() => setSelectedUser(null)} aria-label="Close user details"><X size={16} strokeWidth={1.75} aria-hidden="true" /></button>
                  </div>

                  <div className="admin-detail-stats">
                    {[
                      { val: userStats.total,     lbl: 'Total',     color: 'var(--adm-ink)' },
                      { val: userStats.pending,   lbl: 'Pending',   color: 'var(--adm-pending-ink)' },
                      { val: userStats.completed, lbl: 'Closed',    color: 'var(--adm-completed-ink)' },
                      { val: userStats.declined,  lbl: 'Declined',  color: 'var(--adm-declined-ink)' },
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
                        <div className="admin-toggle-label">Account status</div>
                        <div className="admin-toggle-hint">
                          {selectedUser.is_active !== false ? 'Active — user can log in and use the system' : 'Deactivated — user cannot book or be booked'}
                        </div>
                      </div>
                      <label className="admin-toggle-switch">
                        <input
                          type="checkbox"
                          aria-label={selectedUser.is_active !== false ? 'Deactivate account' : 'Activate account'}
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
                        type="button"
                        className="admin-role-btn"
                      >
                        <UserCog size={16} strokeWidth={1.75} aria-hidden="true" /> Change role
                      </button>
                    </div>
                  )}

                  <div className="admin-detail-history">
                    <p className="admin-detail-hist-title">
                      {isFacultyRole(selectedUser.role) ? 'Requests received' : 'Requests made'}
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
          </section>
        </div>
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
          <div style={{ background: '#fff', borderRadius: 16, width: '93%', maxWidth: 480, maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.22)', padding: '1.6rem 1.8rem', animation: 'fadeIn 0.17s ease' }} onClick={e => e.stopPropagation()}>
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
          <div style={{ background: '#fff', borderRadius: 16, width: '93%', maxWidth: 480, maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.22)', padding: '1.6rem 1.8rem', animation: 'fadeIn 0.17s ease' }} onClick={e => e.stopPropagation()}>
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
