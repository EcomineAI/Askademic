import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Users, GraduationCap, CalendarClock, CheckCircle, XCircle, Clock, X, BarChart2, Download, Search, ListFilter, Star, Flag, MessageSquare, Send, ChevronDown, ChevronUp, UserCog, SearchX, Printer, History, CalendarX2 } from 'lucide-react';
import { getAllProfiles, getAllRequestsAdmin, submitPCReport, submitDeanIntervention, toggleUserActive, updateUserRole } from '../../supabase/api';
import { subscribeToAllRequests, subscribeToAllProfiles } from '../../supabase/realtime';
import { toast } from '../../supabase/ux';
import { useAuth } from '../../hooks/useAuth';
import { getInitials, fmt12 } from '../../utils/dateUtils';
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
  Approved:  { bg: '#dcfce7', color: '#14532d',  border: '#22c55e' },
  Declined:  { bg: '#fee2e2', color: '#b91c1c',  border: '#f87171' },
  Completed: { bg: '#e2e8f0', color: '#334155',  border: '#94a3b8' },
  Cancelled: { bg: '#f3f4f6', color: '#374151',  border: '#9ca3af' },
  Expired:   { bg: '#f3f4f6', color: '#4b5563',  border: '#9ca3af' },
};

const STATUS_COLORS = {
  Pending:   '#eab308',
  Approved:  '#16a34a',
  Declined:  '#ef4444',
  Completed: '#64748b',
  Cancelled: '#9ca3af',
  Expired:   '#d1d5db',
};

const STATUS_DOT_COLOR = {
  Available:      '#16a34a',
  Busy:           '#dc2626',
  'In a meeting': '#f59e0b',
  'Out of office':'#64748b',
  Unavailable:    '#b91c1c',
};

const KPI_STATUSES = ['Pending', 'Approved', 'Completed', 'Declined', 'Cancelled', 'Expired'];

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
  --adm-approved: #16A34A;
  --adm-approved-ink: #15803D;
  --adm-completed: #64748B;
  --adm-completed-ink: #475569;
  --adm-declined: #DC2626;
  --adm-declined-ink: #B91C1C;
  --adm-declined-wash: #FEF2F2;
  --adm-cancelled: #64748B;
  --adm-expired: #94A3B8;
  --adm-shadow: 0 1px 2px rgba(15,23,42,0.06);
  --adm-ease: cubic-bezier(0.2, 0, 0, 1);
  width: 100%;
  max-width: none;
  margin: 0;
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
  display: flex; flex-direction: column; align-items: stretch; gap: 10px;
  padding: 18px 24px; margin-bottom: 16px; border-radius: 16px;
  background: linear-gradient(135deg, #0e2246 0%, #132d5e 100%); color: #FFFFFF;
  border: 1px solid rgba(255,255,255,0.08);
  box-shadow: 0 4px 18px rgba(14, 34, 70, 0.14);
}
.admin-header-top {
  display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px 16px;
}
.admin-header-scope-row {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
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

.admin-overview { container-type: inline-size; display: flex; flex-direction: column; gap: 16px; padding-bottom: 24px; }

/* ── Overview Page Header ── */
.adm-ov-page-head {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.adm-ov-title {
  margin: 0; font-size: 1.7rem; font-weight: 800; color: #0f172a; letter-spacing: -0.025em; line-height: 1.15;
}
.adm-ov-date {
  margin: 3px 0 0; font-size: 0.82rem; color: #64748b; font-weight: 500;
}
.adm-live-pill {
  display: inline-flex; align-items: center; gap: 7px;
  font-size: 0.78rem; font-weight: 600; color: #475569;
}
.adm-live-dot {
  width: 7px; height: 7px; border-radius: 50%; background: #16a34a; flex-shrink: 0;
}

/* ── Dark Navy Hero Banner ── */
.adm-hero-banner {
  background: linear-gradient(135deg, #0e2246 0%, #132d5e 100%);
  border-radius: 16px;
  padding: 1.35rem 1.55rem;
  color: #fff;
  display: flex; flex-direction: column; gap: 1rem;
  box-shadow: 0 4px 18px rgba(14, 34, 70, 0.14);
}
.adm-hero-title { margin: 0; font-size: 1.05rem; font-weight: 700; color: #fff; }
.adm-hero-sub { margin: 2px 0 0; font-size: 0.78rem; color: rgba(255,255,255,0.68); }
.adm-hero-bottom {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.adm-hero-scopes { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.adm-hero-scope-btn {
  border: 1px solid rgba(255,255,255,0.16);
  background: rgba(255,255,255,0.10);
  color: rgba(255,255,255,0.88);
  border-radius: 8px;
  padding: 0.36rem 0.82rem;
  font-size: 0.78rem;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.15s ease;
}
.adm-hero-scope-btn:hover { background: rgba(255,255,255,0.18); color: #fff; }
.adm-hero-scope-btn[aria-pressed="true"] {
  background: #fff; color: #0e2246; border-color: #fff; font-weight: 700;
}
.adm-hero-people {
  display: inline-flex; align-items: center; gap: 8px; margin-left: auto;
  padding-left: 14px; border-left: 1px solid rgba(255,255,255,0.16);
  font-size: 0.92rem; color: rgba(255,255,255,0.9);
}
.adm-hero-people-btn {
  background: transparent; border: none; color: #fff; font-weight: 700;
  font-size: 0.92rem; font-family: inherit; cursor: pointer; padding: 2px 5px; border-radius: 5px;
  transition: background 0.15s;
}
.adm-hero-people-btn:hover { background: rgba(255,255,255,0.14); text-decoration: underline; }
.adm-hero-people-btn[aria-pressed="true"] { background: rgba(255,255,255,0.22); }

/* ── 3 Equal-Width Royal-Navy KPI Cards (Pending, Approved, History) ── */
.adm-kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
@container (max-width: 760px) { .adm-kpi-grid { grid-template-columns: minmax(0, 1fr); } }
.adm-kpi-card {
  position: relative; overflow: hidden;
  border-radius: 14px; padding: 0.85rem 1.15rem;
  background-color: #0b1e54;
  background-image: url('/dashboard-card-bg.jpg');
  background-size: cover;
  background-position: center;
  color: #fff; border: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
  display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; min-height: 76px;
  text-align: left; font-family: inherit;
}
.adm-kpi-card.is-clickable { cursor: pointer; transition: transform 0.15s ease, box-shadow 0.15s ease; }
.adm-kpi-card.is-clickable:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(11, 30, 84, 0.24); }
.adm-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.adm-kpi-name { font-size: 0.88rem; font-weight: 700; color: #fff; }
.adm-kpi-icon {
  width: 34px; height: 34px; border-radius: 10px;
  background: rgba(255,255,255,0.14);
  display: flex; align-items: center; justify-content: center; color: #fff; flex-shrink: 0;
}
.adm-kpi-val { font-size: 1.75rem; font-weight: 800; line-height: 1.05; margin: 0; font-variant-numeric: tabular-nums; display: flex; align-items: baseline; gap: 8px; flex-shrink: 0; }
.adm-kpi-val-sub { font-size: 0.78rem; font-weight: 500; color: rgba(255,255,255,0.72); }
.adm-kpi-sub { font-size: 0.76rem; color: rgba(255,255,255,0.78); font-weight: 500; }
.adm-kpi-breakdown {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  margin-top: 0.65rem; padding-top: 0.65rem; border-top: 1px solid rgba(255,255,255,0.16);
}
.adm-kpi-bd-val { font-size: 0.92rem; font-weight: 800; color: #fff; line-height: 1.15; font-variant-numeric: tabular-nums; }
.adm-kpi-bd-lbl { font-size: 0.68rem; color: rgba(255,255,255,0.72); margin-top: 2px; }

/* ── Middle 2-Column Row (Needs Attention + Availability) ── */
.adm-mid-grid {
  display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 14px; align-items: stretch;
}
@container (max-width: 820px) { .adm-mid-grid { grid-template-columns: minmax(0, 1fr); } }
.adm-panel {
  background: #fff; border: 1px solid #e2e8f0; border-radius: 16px;
  padding: 1.2rem 1.35rem; box-shadow: 0 1px 4px rgba(15,23,42,0.04);
  display: flex; flex-direction: column; min-width: 0;
}
.adm-panel-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 0.9rem;
}
.adm-panel-title { margin: 0; font-size: 0.98rem; font-weight: 700; color: #0f172a; }
.adm-panel-sub { margin: 2px 0 0; font-size: 0.76rem; color: #64748b; }
.adm-attn-pill {
  padding: 0.24rem 0.65rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; white-space: nowrap;
}
.adm-attn-pill.open { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
.adm-attn-pill.clear { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
.adm-attn-list { display: flex; flex-direction: column; gap: 8px; flex: 1; justify-content: center; }
.adm-attn-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 0.75rem 0.85rem; border-radius: 12px;
  border: 1px solid #f1f5f9; background: #fafbfd;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.adm-attn-row:hover { background: #f1f5f9; border-color: #cbd5e1; }
.adm-attn-row-left { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.adm-attn-dot { width: 7px; height: 7px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; }
.adm-attn-label { margin: 0; font-size: 0.85rem; font-weight: 700; color: #0f172a; }
.adm-attn-desc { margin: 2px 0 0; font-size: 0.74rem; color: #64748b; }
.adm-attn-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.adm-attn-num {
  min-width: 24px; height: 24px; padding: 0 7px; border-radius: 7px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 0.8rem; font-weight: 700; font-variant-numeric: tabular-nums;
}
.adm-attn-num.has { background: #fee2e2; color: #dc2626; }
.adm-attn-num.zero { background: transparent; color: #0f172a; font-size: 1rem; font-weight: 800; }
.adm-review-btn {
  padding: 0.36rem 0.78rem; border-radius: 8px;
  border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
  font-size: 0.76rem; font-weight: 700; font-family: inherit; cursor: pointer;
  transition: all 0.15s ease; white-space: nowrap;
}
.adm-review-btn:hover { background: #0e2246; color: #fff; border-color: #0e2246; }

/* ── Availability Card ── */
.adm-avail-pill {
  padding: 0.24rem 0.7rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; white-space: nowrap;
}
.adm-avail-meta { margin: 0.2rem 0 0.85rem; }
.adm-avail-today-lbl { font-size: 0.74rem; color: #64748b; margin: 0 0 2px; }
.adm-avail-today-val { font-size: 0.88rem; font-weight: 700; color: #0f172a; margin: 0; }
.adm-avail-actions { display: flex; gap: 10px; margin-top: auto; flex-wrap: wrap; }
.adm-btn-outline {
  flex: 1; min-width: 130px; padding: 0.56rem 0.9rem; border-radius: 10px;
  border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
  font-size: 0.8rem; font-weight: 700; font-family: inherit; cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.adm-btn-outline:hover { background: #f8fafc; border-color: #94a3b8; }
.adm-btn-primary {
  flex: 1; min-width: 130px; padding: 0.56rem 0.9rem; border-radius: 10px;
  border: none; background: #1d4ed8; color: #fff;
  font-size: 0.8rem; font-weight: 700; font-family: inherit; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  transition: background 0.15s;
}
.adm-btn-primary:hover { background: #1e40af; }
.adm-avail-popover {
  margin-top: 0.85rem; padding-top: 0.85rem; border-top: 1px solid #e2e8f0;
  display: flex; flex-direction: column; gap: 0.6rem;
}
.adm-avail-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.adm-avail-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 0.34rem 0.68rem; border-radius: 8px; border: 1px solid #cbd5e1;
  background: #fff; color: #1e293b; font-size: 0.75rem; font-weight: 600;
  font-family: inherit; cursor: pointer;
}
.adm-avail-chip.active { background: #0e2246; color: #fff; border-color: #0e2246; }

/* ── User Directory Card ── */
.adm-dir-card {
  background: #fff; border: 1px solid #e2e8f0; border-radius: 16px;
  box-shadow: 0 1px 4px rgba(15,23,42,0.04); overflow: hidden;
}
.adm-dir-head {
  padding: 1.15rem 1.35rem; border-bottom: 1px solid #f1f5f9;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.adm-dir-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.adm-dir-search {
  display: inline-flex; align-items: center; gap: 7px;
  padding: 0 12px; height: 36px; border-radius: 999px;
  border: 1px solid #e2e8f0; background: #f8fafc; min-width: 220px;
}
.adm-dir-search input {
  border: none; background: transparent; outline: none; font-size: 0.78rem;
  color: #0f172a; font-family: inherit; width: 100%;
}
.adm-dir-footer {
  padding: 0.75rem 1.35rem; border-top: 1px solid #f1f5f9;
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  font-size: 0.76rem; color: #64748b; background: #fafbfd;
}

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
.fb-faculty-card { background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 12px; overflow: hidden; margin-bottom: 0.65rem; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04); }
.fb-faculty-header { display: flex; align-items: center; gap: 0.9rem; padding: 0.85rem 1.1rem; cursor: pointer; user-select: none; transition: background 0.12s; }
.fb-faculty-header:hover { background: #f8fafc; }
.fb-faculty-name { font-weight: 700; font-size: 0.92rem; color: #0f172a; }
.fb-faculty-meta { font-size: 0.78rem; color: #475569; margin-top: 2px; }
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

const parseFeedbackNotes = (raw) => {
  if (!raw) return { preparedness: '', communication: '', helpfulness: '', professionalism: '', comments: '' };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        preparedness: parsed.preparedness ?? '',
        communication: parsed.communication ?? '',
        helpfulness: parsed.helpfulness ?? '',
        professionalism: parsed.professionalism ?? '',
        comments: parsed.comments || '',
      };
    }
  } catch { /* plain-text legacy note */ }
  return { preparedness: '', communication: '', helpfulness: '', professionalism: '', comments: raw };
};

const readComments = (raw) => parseFeedbackNotes(raw).comments;

const AdminContent = ({
  viewerRole = 'dean',
  viewerProgram = null,
  activeSection = null,
  onSectionChange = null,
  initialApptStatus = null,
  onClearInitialApptStatus = null,
  onUnresolvedFlagsChange = null,
  profileStatus = 'Available',
  resetTimer = null,
  onChangeStatus = null,
  onSelectResetTimer = null,
  onOpenBlockDates = null,
  focusRequestId = null,
  onFocusHandled = null,
}) => {
  const isPC = viewerRole === 'program_chair';
  const isDean = !isPC;
  const { user } = useAuth();
  const [tabState, setTabState] = useState('overview');
  const tab = activeSection || tabState;
  const setTab = useCallback((next, opts) => {
    if (onSectionChange) {
      onSectionChange(next, opts);
    } else {
      if (opts?.apptStatus) setApptStatus(opts.apptStatus);
      setTabState(next);
    }
  }, [onSectionChange]);
  const [allProfiles, setAllProfiles] = useState([]);
  const [allRequests, setAllRequests] = useState([]);
  const [loading, setLoading]   = useState(true);
  const hasLoadedRef = useRef(false);
  const userDirRef = useRef(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [togglingActive, setTogglingActive] = useState(false);
  const [activeFilter, setActiveFilter] = useState(null);
  const [showAllUsers, setShowAllUsers] = useState(false);
  const [availMenuOpen, setAvailMenuOpen] = useState(false);
  const [programFilter, setProgramFilter] = useState('All');
  const [userSearch, setUserSearch] = useState('');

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
  const [includeOwnEvals,  setIncludeOwnEvals]  = useState(true);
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

  const load = useCallback(async (silent = false) => {
    if (!silent && !hasLoadedRef.current) setLoading(true);
    try {
      const results = await Promise.all([getAllProfiles(), getAllRequestsAdmin()]);
      setAllProfiles(results[0]);
      setAllRequests(results[1]);
      return results[1];
    } catch {
      if (!silent) toast.error('Failed to load dashboard data.');
      return null;
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // R9: Live Realtime auto-updates (requests + profiles, 250ms debounced)
  useEffect(() => {
    if (!user?.id) return;
    let timer = null;
    const debouncedRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { load(true); }, 250);
    };
    const unsubReqs = subscribeToAllRequests(() => Promise.resolve(null), debouncedRefresh, `admin-${user.id}`);
    const unsubProfs = subscribeToAllProfiles(debouncedRefresh, `admin-${user.id}`);
    return () => {
      if (timer) clearTimeout(timer);
      unsubReqs();
      unsubProfs();
    };
  }, [user?.id, load]);

  // R21: Unscoped deterministic student numbering fallback (1-based)
  const studentNumberMap = useMemo(() => {
    const map = new Map();
    const sorted = [...allProfiles]
      .filter(p => p.role === 'student')
      .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '') || String(a.id).localeCompare(String(b.id)));
    sorted.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [allProfiles]);

  const getAnonStudentLabel = useCallback((req) => {
    const num = req?.studentUserNumber ?? studentNumberMap.get(req?.studentId);
    return num ? `Student #${num}` : 'Student';
  }, [studentNumberMap]);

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
  const [selYear, selMonth] = (reportMonth || isoDate(new Date()).slice(0, 7)).split('-').map(Number);
  const monthLastDay = new Date(selYear, selMonth, 0).getDate();
  const monthStart = `${reportMonth}-01`;
  const monthEnd = `${reportMonth}-${String(monthLastDay).padStart(2, '0')}`;

  const fromDate = rangePreset === 'selected_month'
    ? monthStart
    : rangePreset === 'custom'
      ? (customFrom || getRangeStart('month', null))
      : getRangeStart(rangePreset, null);
  const toDate = rangePreset === 'selected_month'
    ? monthEnd
    : rangePreset === 'custom'
      ? (customTo || today)
      : today;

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
    const { req } = deanModal;
    if (req.facultyId === user?.id) {
      toast.error('Conflict of interest: you cannot add intervention notes on your own consultation.');
      return;
    }
    setReportSubmitting(true);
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

  const unresolvedFlags = flaggedRequests.filter(r => !r.pcRemarks && !r.deanNotes && !(isDean && r.facultyId === user?.id)).length;
  const facultyNoShows = requests.filter(r => r.completionStatus === 'no_show_faculty').length;
  const attentionTotal = unresolvedFlags + facultyNoShows;

  useEffect(() => {
    onUnresolvedFlagsChange?.(unresolvedFlags);
  }, [unresolvedFlags, onUnresolvedFlagsChange]);

  useEffect(() => {
    if (!initialApptStatus) return;
    setApptStatus(initialApptStatus);
    onClearInitialApptStatus?.();
  }, [initialApptStatus, onClearInitialApptStatus]);

  const attentionItems = [
    { key: 'flagged', label: 'Flagged sessions', sub: 'Low ratings or no-shows awaiting review', value: unresolvedFlags },
    { key: 'noshow',  label: 'Faculty no-shows', sub: facultyNoShows > 0 ? 'Closed sessions missed by faculty' : 'No closed sessions missed by faculty', value: facultyNoShows },
  ];

  const userQuery = userSearch.trim().toLowerCase();
  const visibleProfiles = userQuery
    ? filteredProfiles.filter(p => [p.full_name, p.email, p.program, p.department].some(v => v && String(v).toLowerCase().includes(userQuery)))
    : filteredProfiles;
  const isFilteringUsers = Boolean(showAllUsers || userQuery || activeFilter);
  const displayedProfiles = isFilteringUsers ? visibleProfiles : visibleProfiles.slice(0, 4);
  const usersSubtitle = !activeFilter
    ? (isPC ? 'Program accounts and request activity' : 'College accounts and request activity')
    : activeFilter === 'Faculty' ? 'Faculty, program chairs and dean'
    : activeFilter === 'Students' ? 'Student accounts'
    : activeFilter === 'Total Requests' ? 'Users involved in at least one request'
    : `Users with at least one ${filterLabel.toLowerCase()} request`;

  const headerSubtitle = isPC
    ? `${viewerProgram || 'Your program'} · faculty, students and consultation requests`
    : programFilter === 'All'
      ? 'All programs · users and consultation requests'
      : `${programFilter} only · users and consultation requests`;

  const historyTotal = counts.Completed + counts.Declined + counts.Cancelled + counts.Expired;
  const historyBreakdown = [
    { label: 'Closed',    value: counts.Completed },
    { label: 'Declined',  value: counts.Declined },
    { label: 'Cancelled', value: counts.Cancelled },
    { label: 'Expired',   value: counts.Expired },
  ];

  const availStatusMeta = {
    Available:       { bg: '#dcfce7', color: '#15803d', phrase: 'Available for consultations', note: 'Students can request a consultation with you.' },
    Busy:            { bg: '#fee2e2', color: '#dc2626', phrase: 'Busy today',                  note: 'Students see that you are currently busy.' },
    'In a meeting':  { bg: '#fef3c7', color: '#b45309', phrase: 'In a meeting',                note: 'Students see that you are in a meeting.' },
    'Out of office': { bg: '#f1f5f9', color: '#475569', phrase: 'Out of office today',         note: 'Students see that you are out of office.' },
  }[profileStatus] || { bg: '#dcfce7', color: '#15803d', phrase: 'Available for consultations', note: 'Students can request a consultation with you.' };

  const adminTabs = [
    { id: 'overview',     label: 'Overview',     icon: CalendarClock },
    { id: 'appointments', label: 'Appointments', icon: CalendarClock },
    { id: 'reports',      label: 'Reports',      icon: BarChart2 },
    { id: 'ratings',      label: 'Ratings',      icon: Star, badge: unresolvedFlags },
    ...(isPC ? [{ id: 'feedback', label: 'Feedback', icon: MessageSquare }] : []),
  ];

  return (
    <div className="admin-container">
      <style>{adminStyles}</style>

      {tab !== 'overview' && (
        <header className="admin-header">
          <div className="admin-header-top">
            <div className="admin-header-main">
              <h2>{tab.charAt(0).toUpperCase() + tab.slice(1)}</h2>
              <p>{headerSubtitle}</p>
            </div>
            <div className="admin-header-right">
              {tab === 'reports' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <input
                    type="month"
                    value={reportMonth}
                    onChange={e => {
                      setReportMonth(e.target.value);
                      setRangePreset('selected_month');
                    }}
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
            </div>
          </div>
          {isDean && (
            <div className="admin-header-scope-row">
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
            </div>
          )}
        </header>
      )}

      {!activeSection && (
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
      )}

      {/* ── OVERVIEW TAB ── */}
      {tab === 'overview' && (
        <div className="admin-overview">
          {/* Page Header */}
          <div className="adm-ov-page-head">
            <div>
              <h1 className="adm-ov-title">{isPC ? 'Program overview' : 'College overview'}</h1>
              <p className="adm-ov-date">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            </div>
          </div>

          {/* Dark Navy Hero Banner */}
          <section className="adm-hero-banner" aria-label="Dashboard summary">
            <div>
              <h2 className="adm-hero-title">{isPC ? 'Program chair dashboard' : 'Dean dashboard'}</h2>
              <p className="adm-hero-sub">{headerSubtitle}</p>
            </div>
            <div className="adm-hero-bottom">
              {isDean ? (
                <div className="adm-hero-scopes" role="group" aria-label="Program scope">
                  {PROGRAM_SCOPES.map(val => (
                    <button
                      key={val}
                      type="button"
                      className="adm-hero-scope-btn"
                      aria-pressed={programFilter === val}
                      title={DEPT_NAMES[val] || val}
                      onClick={() => setProgramFilter(val)}
                    >{val}</button>
                  ))}
                </div>
              ) : <span />}
              <div className="adm-hero-people">
                <Users size={17} aria-hidden="true" />
                <button
                  type="button"
                  className="adm-hero-people-btn"
                  aria-pressed={activeFilter === 'Faculty'}
                  onClick={() => { toggleFilter('Faculty'); userDirRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }}
                >
                  {loading ? '–' : faculty.length} faculty
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="adm-hero-people-btn"
                  aria-pressed={activeFilter === 'Students'}
                  onClick={() => { toggleFilter('Students'); userDirRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }}
                >
                  {loading ? '–' : students.length} students
                </button>
              </div>
            </div>
          </section>

          {/* 3 Equal-Width Compact KPI Cards (Pending, Approved, History) */}
          <div className="adm-kpi-grid" role="group" aria-label="Consultation request summary">
            <div className="adm-kpi-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <span className="adm-kpi-icon" aria-hidden="true"><Clock size={16} /></span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <span className="adm-kpi-name">Pending</span>
                  <span className="adm-kpi-sub">Awaiting faculty review</span>
                </div>
              </div>
              <div className="adm-kpi-val">{loading ? '–' : counts.Pending}</div>
            </div>

            <button
              type="button"
              className="adm-kpi-card is-clickable"
              onClick={() => setTab('appointments', { apptStatus: 'Approved' })}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <span className="adm-kpi-icon" aria-hidden="true"><CheckCircle size={16} /></span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <span className="adm-kpi-name">Approved</span>
                  <span className="adm-kpi-sub">Confirmed · View →</span>
                </div>
              </div>
              <div className="adm-kpi-val">{loading ? '–' : counts.Approved}</div>
            </button>

            <button
              type="button"
              className="adm-kpi-card is-clickable"
              onClick={() => setTab('appointments', { apptStatus: 'History' })}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <span className="adm-kpi-icon" aria-hidden="true"><History size={16} /></span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <span className="adm-kpi-name">History</span>
                  <span className="adm-kpi-sub">
                    {loading ? '–' : historyBreakdown.map(i => `${i.value} ${i.label.toLowerCase()}`).join(' · ')}
                  </span>
                </div>
              </div>
              <div className="adm-kpi-val">{loading ? '–' : historyTotal}</div>
            </button>
          </div>

          {/* Middle Row: Needs Attention + Availability */}
          <div className="adm-mid-grid">
            <section className="adm-panel" aria-labelledby="admin-attn-title">
              <div className="adm-panel-head">
                <div>
                  <h3 id="admin-attn-title" className="adm-panel-title">Needs attention</h3>
                  <p className="adm-panel-sub">
                    {isDean ? "Review issues that need a dean's decision." : 'Review flagged sessions in your program.'}
                  </p>
                </div>
                {!loading && (
                  <span className={`adm-attn-pill ${attentionTotal > 0 ? 'open' : 'clear'}`}>
                    {attentionTotal > 0 ? `${attentionTotal} open item${attentionTotal !== 1 ? 's' : ''}` : 'All clear'}
                  </span>
                )}
              </div>
              <div className="adm-attn-list">
                {attentionItems.map(a => (
                  <div key={a.key} className="adm-attn-row">
                    <div className="adm-attn-row-left">
                      <span className="adm-attn-dot" style={{ background: !loading && a.value > 0 ? '#dc2626' : '#64748b' }} aria-hidden="true" />
                      <div>
                        <p className="adm-attn-label">{a.label}</p>
                        <p className="adm-attn-desc">{a.sub}</p>
                      </div>
                    </div>
                    <div className="adm-attn-right">
                      <span className={`adm-attn-num ${!loading && a.value > 0 ? 'has' : 'zero'}`}>
                        {loading ? '–' : a.value}
                      </span>
                      {(a.key === 'flagged' || a.value > 0) && (
                        <button type="button" className="adm-review-btn" onClick={() => setTab('ratings')}>
                          Review →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="adm-panel" aria-labelledby="admin-avail-title">
              <div className="adm-panel-head">
                <div>
                  <h3 id="admin-avail-title" className="adm-panel-title">{isDean ? 'Dean availability' : 'Your availability'}</h3>
                  <p className="adm-panel-sub">{availStatusMeta.note}</p>
                </div>
                <span className="adm-avail-pill" style={{ background: availStatusMeta.bg, color: availStatusMeta.color }}>
                  {profileStatus}
                </span>
              </div>
              <div className="adm-avail-meta">
                <p className="adm-avail-today-lbl">Today</p>
                <p className="adm-avail-today-val">{availStatusMeta.phrase}</p>
              </div>
              <div className="adm-avail-actions">
                <button type="button" className="adm-btn-outline" onClick={() => setAvailMenuOpen(v => !v)}>
                  Manage availability
                </button>
                <button type="button" className="adm-btn-primary" onClick={() => onOpenBlockDates?.()}>
                  <CalendarX2 size={15} aria-hidden="true" /> Block dates
                </button>
              </div>
              {availMenuOpen && (
                <div className="adm-avail-popover">
                  <div className="adm-avail-chips">
                    {[
                      { label: 'Available',     color: '#16a34a' },
                      { label: 'Busy',          color: '#dc2626' },
                      { label: 'In a meeting',  color: '#f59e0b' },
                      { label: 'Out of office', color: '#64748b' },
                    ].map(opt => (
                      <button
                        key={opt.label}
                        type="button"
                        className={`adm-avail-chip${profileStatus === opt.label ? ' active' : ''}`}
                        onClick={() => { onChangeStatus?.(opt.label); setAvailMenuOpen(false); }}
                      >
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: opt.color }} />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {onSelectResetTimer && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Auto-reset:</span>
                      {['End of day', '30 min', '1 hour', '2 hours'].map(t => (
                        <button
                          key={t}
                          type="button"
                          className={`adm-avail-chip${resetTimer === t ? ' active' : ''}`}
                          style={{ padding: '0.22rem 0.5rem', fontSize: '0.7rem' }}
                          onClick={() => onSelectResetTimer(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* User Directory Card */}
          <section ref={userDirRef} className="adm-dir-card" aria-labelledby="admin-users-title">
            <div className="adm-dir-head">
              <div>
                <h3 id="admin-users-title" className="adm-panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {activeFilter ? filterLabel : 'User directory'}
                  {activeFilter && (
                    <button type="button" className="admin-filter-chip" onClick={() => setActiveFilter(null)} aria-label={`Clear filter: ${filterLabel}`}>
                      <ListFilter size={13} aria-hidden="true" />{filterLabel}<X size={13} aria-hidden="true" />
                    </button>
                  )}
                </h3>
                <p className="adm-panel-sub">{usersSubtitle}</p>
              </div>
              <div className="adm-dir-tools">
                <div className="adm-dir-search">
                  <Search size={14} color="#64748b" aria-hidden="true" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search name, email or program"
                    aria-label="Search users"
                  />
                </div>
                <button
                  type="button"
                  className="adm-btn-outline"
                  style={{ flex: 'none', minWidth: 'auto', padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
                  onClick={() => setShowAllUsers(v => !v)}
                >
                  {showAllUsers ? 'Show top 4' : 'View all users'}
                </button>
              </div>
            </div>
            <div className="admin-body">
              <div className="admin-left">
                {loading ? (
                  <div className="admin-users-skel" aria-busy="true" aria-label="Loading users">
                    {[0, 1, 2, 3].map(i => (
                      <div key={i} className="admin-skel-row">
                        <span className="admin-skel admin-skel-avatar" />
                        <span className="admin-skel admin-skel-line" />
                      </div>
                    ))}
                  </div>
                ) : displayedProfiles.length === 0 ? (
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
                        {displayedProfiles.map(p => {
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
            <div className="adm-dir-footer">
              <span>Showing {displayedProfiles.length} of {visibleProfiles.length} accounts</span>
              <span>{requests.length} total requests across all statuses</span>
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
              {rangePreset === 'selected_month' && (
                <button type="button" className="admin-report-chip active">Month: {reportMonth}</button>
              )}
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
                        <td style={{ textAlign: 'center', color: '#475569', fontWeight: 700 }}>{f.completed}</td>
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
      {tab === 'ratings' && (() => {
        const isEvalRow = (r) => r.status === 'Completed' && (r.satisfactionRating || r.completionStatus === 'no_show_faculty') && r.completionStatus !== 'no_show_student';
        const exportableEvaluations = (() => {
          const base = requests.filter(isEvalRow);
          if (!isDean || !includeOwnEvals || !user?.id) {
            return [...base].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          }
          const byId = new Map(base.map(r => [r.id, r]));
          allRequests.filter(r => r.facultyId === user.id && isEvalRow(r)).forEach(r => byId.set(r.id, r));
          return [...byId.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        })();

        const outcomeLabel = (cs) => (
          cs === 'no_show_faculty' ? 'Faculty No-Show'
            : cs === 'no_show_student' ? 'Student No-Show'
            : cs === 'rescheduled' ? 'Needs Follow-up'
            : 'Held'
        );

        const exportEvaluationsCSV = () => {
          if (exportableEvaluations.length === 0) {
            toast.info('No evaluation records to export.');
            return;
          }
          const headers = [
            'Date', 'Student ID', 'Faculty', 'Department', 'Subject',
            'Overall Rating', 'Preparedness', 'Communication', 'Helpfulness', 'Professionalism',
            'Concern Addressed', 'Outcome', 'Comments', 'PC Remarks', 'Dean Notes',
          ];
          const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const rows = exportableEvaluations.map(r => {
            const notes = parseFeedbackNotes(r.feedbackNotes);
            return [
              r.date || '',
              getAnonStudentLabel(r),
              r.facultyName || '—',
              r.facultyDept || 'CCS',
              r.subject || '—',
              r.satisfactionRating ?? '',
              notes.preparedness,
              notes.communication,
              notes.helpfulness,
              notes.professionalism,
              r.concernAddressed === true ? 'Yes' : r.concernAddressed === false ? 'No' : '',
              outcomeLabel(r.completionStatus),
              notes.comments,
              r.pcRemarks || '',
              r.deanNotes || '',
            ].map(csvEscape).join(',');
          });
          const csv = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `askademic_evaluations_${isoDate(new Date())}.csv`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success(`Exported ${exportableEvaluations.length} evaluation record${exportableEvaluations.length !== 1 ? 's' : ''}.`);
        };

        const exportEvaluationsPDF = () => {
          if (exportableEvaluations.length === 0) {
            toast.info('No evaluation records to export.');
            return;
          }
          const esc = (v) => String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
          const ratedOnly = exportableEvaluations.filter(r => r.satisfactionRating);
          const avgStr = ratedOnly.length > 0
            ? (ratedOnly.reduce((s, r) => s + r.satisfactionRating, 0) / ratedOnly.length).toFixed(2)
            : '—';
          const tableRows = exportableEvaluations.map(r => {
            const notes = parseFeedbackNotes(r.feedbackNotes);
            const criteria = [
              notes.preparedness !== '' ? `Prep:${notes.preparedness}` : '',
              notes.communication !== '' ? `Comm:${notes.communication}` : '',
              notes.helpfulness !== '' ? `Help:${notes.helpfulness}` : '',
              notes.professionalism !== '' ? `Prof:${notes.professionalism}` : '',
            ].filter(Boolean).join(' · ') || '—';
            return `<tr>
              <td>${esc(r.date || '—')}</td>
              <td><strong>${esc(getAnonStudentLabel(r))}</strong></td>
              <td>${esc(r.facultyName || '—')}</td>
              <td>${esc(r.facultyDept || 'CCS')}</td>
              <td>${esc(r.satisfactionRating ? `${r.satisfactionRating}/5` : '—')}</td>
              <td>${esc(criteria)}</td>
              <td>${esc(outcomeLabel(r.completionStatus))}</td>
              <td>${esc(notes.comments || '—')}</td>
            </tr>`;
          }).join('');
          const win = window.open('', '_blank', 'width=1024,height=760');
          if (!win) {
            toast.error('Pop-up blocked. Allow pop-ups to export PDF.');
            return;
          }
          const scopeText = isPC ? (viewerProgram || 'Program') : programFilter;
          win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Askademic Evaluation Report</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #1e293b; margin: 28px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #1a2d5a; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
    .stats { display: flex; gap: 16px; margin-bottom: 16px; font-size: 13px; }
    .stat { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>Askademic — Faculty Evaluation Report</h1>
  <div class="meta">Scope: ${esc(scopeText)} · Generated ${esc(new Date().toLocaleString())}${isDean ? (includeOwnEvals ? ' · Includes Dean own evaluations' : ' · Excludes Dean own evaluations') : ''}</div>
  <div class="stats">
    <div class="stat"><strong>Total Records:</strong> ${exportableEvaluations.length}</div>
    <div class="stat"><strong>Rated Sessions:</strong> ${ratedOnly.length}</div>
    <div class="stat"><strong>Average Rating:</strong> ${esc(avgStr)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Date</th><th>Student ID</th><th>Faculty</th><th>Dept</th><th>Rating</th><th>Criteria</th><th>Outcome</th><th>Comments</th>
      </tr>
    </thead>
    <tbody>${tableRows}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
          win.document.close();
        };

        return (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {isDean ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeOwnEvals}
                  onChange={e => setIncludeOwnEvals(e.target.checked)}
                />
                Include my own evaluations in export
              </label>
            ) : <span />}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="admin-export-btn" onClick={exportEvaluationsCSV}>
                <Download size={15} strokeWidth={1.5} aria-hidden="true" /> Export CSV
              </button>
              <button type="button" className="admin-export-btn" onClick={exportEvaluationsPDF}>
                <Printer size={15} strokeWidth={1.5} aria-hidden="true" /> Export PDF
              </button>
            </div>
          </div>

          {/* Summary cards */}
          <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            {[
              { label: 'Rated Sessions', value: ratedRequests.length, color: '#d97706' },
              { label: 'Flagged Items', value: flaggedRequests.length, color: '#dc2626' },
              { label: 'Avg Rating', value: ratedRequests.length > 0 ? (ratedRequests.reduce((s,r) => s + r.satisfactionRating, 0) / ratedRequests.length).toFixed(1) : '—', color: '#2563eb' },
              { label: 'PC Reports Sent', value: flaggedRequests.filter(r => r.pcRemarks).length, color: '#0891b2' },
            ].map(m => (
              <div key={m.label} style={{ flex: '1 1 150px', background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: 12, padding: '0.8rem 1rem', boxShadow: '0 2px 8px rgba(15,23,42,0.04)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.2rem' }}>{m.label}</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: m.color }}>{m.value}</div>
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
                  const avgColor = f.avg === null ? '#64748b' : f.avg >= 4 ? '#16a34a' : f.avg >= 3 ? '#d97706' : '#dc2626';
                  return (
                    <div key={f.id} style={{ background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 8px rgba(15,23,42,0.04)' }}>
                      <div
                        onClick={() => setRatingFacultyId(isExpanded ? null : f.id)}
                        style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.85rem 1.1rem', cursor: 'pointer', userSelect: 'none' }}
                      >
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: nameToColor(f.full_name), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                          {getInitials(f.full_name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#0f172a' }}>{f.full_name}</div>
                          <div style={{ fontSize: '0.78rem', color: '#475569' }}>{f.completed} session{f.completed !== 1 ? 's' : ''} · {f.rated.length} rated · {f.noShows} no-show{f.noShows !== 1 ? 's' : ''}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          {f.avg !== null ? (
                            <>
                              <Star size={14} fill={avgColor} stroke={avgColor} />
                              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: avgColor }}>{f.avg.toFixed(1)}</span>
                            </>
                          ) : <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No ratings</span>}
                        </div>
                        {f.flagged.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: '#fee2e2', borderRadius: 20, padding: '0.2rem 0.6rem' }}>
                            <Flag size={11} color="#ef4444" />
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#b91c1c' }}>{f.flagged.length}</span>
                          </div>
                        )}
                        {isExpanded ? <ChevronUp size={15} style={{ color: '#475569', flexShrink: 0 }} /> : <ChevronDown size={15} style={{ color: '#475569', flexShrink: 0 }} />}
                      </div>

                      {isExpanded && (
                        <div style={{ borderTop: '1px solid var(--border-color)', padding: '0.8rem 1.1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {f.fReqs.map(req => {
                            const isFlagged = req.completionStatus === 'no_show_faculty' || (req.satisfactionRating && req.satisfactionRating <= 2 && req.completionStatus !== 'no_show_student');
                            const isOwnConsultation = req.facultyId === user?.id;
                            const hasPCReport = !!req.pcRemarks;
                            const hasDeanNote = !!req.deanNotes;
                            return (
                              <div key={req.id} style={{ background: isFlagged ? '#fff5f5' : 'var(--bg-primary)', border: `1px solid ${isFlagged ? '#fca5a5' : 'var(--border-color)'}`, borderRadius: 9, padding: '0.65rem 0.85rem' }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap' }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, fontSize: '0.83rem', color: 'var(--text-primary)' }}>{getAnonStudentLabel(req)}</div>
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
                                    {isPC && isFlagged && !hasPCReport && !isOwnConsultation && (
                                      <button onClick={() => { setPCReportModal({ req }); setPCRemarks(''); }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0.35rem 0.7rem', borderRadius: 7, border: '1.5px solid #fca5a5', background: '#fff5f5', color: '#b91c1c', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                                        <Send size={11} /> Flag to Dean
                                      </button>
                                    )}
                                    {isPC && hasPCReport && !hasDeanNote && (
                                      <span style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>Sent to Dean</span>
                                    )}
                                    {!isPC && isFlagged && isOwnConsultation && (
                                      <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 700, padding: '0.32rem 0.65rem', borderRadius: 7, background: '#f1f5f9', border: '1px solid #cbd5e1' }}>
                                        View only — own evaluation
                                      </span>
                                    )}
                                    {!isPC && isFlagged && !isOwnConsultation && (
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
        );
      })()}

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
            <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
              {[
                { label: 'Total Evaluations', value: overallRated, color: '#d97706' },
                { label: 'Faculty Evaluated', value: pcFaculty.filter(f => evalRequests.some(r => r.facultyId === f.id)).length, color: '#2563eb' },
                { label: 'Program Avg Rating', value: overallAvg ? `${overallAvg}/5` : '—', color: '#16a34a' },
              ].map(m => (
                <div key={m.label} style={{ flex: '1 1 150px', background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: 12, padding: '0.8rem 1rem', boxShadow: '0 2px 8px rgba(15,23,42,0.04)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.2rem' }}>{m.label}</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: m.color }}>{loading ? '…' : m.value}</div>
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
                                    <span className="fb-eval-student">{getAnonStudentLabel(ev)}</span>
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
              Flagging session with <strong style={{ color: '#1a2d5a' }}>{pcReportModal.req.facultyName}</strong> for <strong>{getAnonStudentLabel(pcReportModal.req)}</strong> on {fmtDate(pcReportModal.req.date)}.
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
              Session: <strong style={{ color: '#1a2d5a' }}>{deanModal.req.facultyName}</strong> with <strong>{getAnonStudentLabel(deanModal.req)}</strong> on {fmtDate(deanModal.req.date)}.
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
