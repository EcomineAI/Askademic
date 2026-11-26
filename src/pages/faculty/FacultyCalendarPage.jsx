import { statusLabel, institutionStatusLabel, ACTIVE_REQUEST_STATUSES, COMPLETION_STATUSES, DEPARTMENTS, DEAN_CLOSE_RANGE_MAX_DAYS, INSTITUTION_STATUS, INSTITUTION_BADGE_STATUSES, INSTITUTION_STATUS_FILTERS, STATUS_COLOR_HEX } from '../../utils/constants';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CalendarDays, Clock, MapPin, Plus, Ban, Trash2, X, Pencil, Check, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getFacultyRequests, getFacultySchedules, createSchedule, updateSchedule, deleteSchedule, getBlockedDates, createBlockedDate, deleteBlockedDate, setOutOfOffice, restoreStatusIfNoActiveOoo, getProfile, getDeanBlockedDates, removeDeanBlockedDate, notifyAllUsers, deanCountBookingsOnDate, deanCloseDate, deanCloseDateRange, getAllRequestsAdmin, getAllProfiles } from '../../supabase/api';
import { subscribeToRequests, subscribeToSchedules, subscribeToSlotFills, subscribeToStudentProfiles, subscribeToAllRequests } from '../../supabase/realtime';
import { toast, optimistic } from '../../supabase/ux';
import SharedCalendarGrid, { STATUS_STYLES, WEEKDAYS, MONTH_NAMES, fmt12, calendarSharedStyles } from '../../components/SharedCalendarGrid';
import { getInitials, formatDate, withFollowupEvents, enumerateDateRange } from '../../utils/dateUtils';

/* ── Faculty-specific styles (shared grid styles come from calendarSharedStyles) ── */
const facultyCalStyles = `
.fcp-wrapper { min-height: 100%; animation: scFadeIn 0.35s ease; }

.fcp-layout {
  display: flex;
  gap: clamp(0.75rem, 2vw, calc(1.5rem + 10px));
  align-items: flex-start;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
}
.fcp-layout .sc-right { height: auto; max-height: calc(100vh - 135px); position: sticky; top: 0; overflow-y: auto; overscroll-behavior: contain; }
.fcp-layout .sc-day-dean-blocked { cursor: pointer !important; }

/* Stack right panel below calendar when viewport is too narrow (matches .sc-layout) */
@media (max-width: 1100px) {
  .fcp-layout {
    flex-direction: column;
    width: 100%;
    gap: 1rem;
  }
  .fcp-layout .sc-left  { flex: none !important; width: 100% !important; }
  .fcp-layout .sc-right { flex: none !important; width: 100% !important; height: auto !important; max-height: none !important; position: static !important; overflow-y: visible !important; padding-right: 0 !important; }
}
@media (min-width: 1440px) {
  .fcp-layout { gap: 2rem; }
}
@media (min-width: 601px) and (max-width: 1280px) {
  .fcp-layout { gap: 0.75rem; }
}
@media (max-width: 600px) {
  .fcp-layout { gap: 0.9rem; }
}

/* Action buttons passed into calendar header */
.fcp-actions { display: flex; gap: 0.4rem; margin-left: auto; }
.fcp-action-btn {
  display: flex; align-items: center; gap: 0.3rem;
  padding: 0.32rem 0.75rem; border-radius: 8px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: transparent; color: var(--text-secondary);
  font-size: 0.72rem; font-weight: 700;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.fcp-action-btn:hover { border-color: #1a2d5a; color: #1a2d5a; }
.fcp-action-btn.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }

/* Slot count badge inside calendar cells */
.fcp-slot-badge {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 6px; border-radius: 5px;
  font-size: 0.64rem; font-weight: 700;
  background: #dbeafe; color: #1e40af;
  border: 1px solid rgba(59,130,246,0.3);
  box-sizing: border-box;
}
@media (max-width: 600px) {
  .fcp-slot-badge { font-size: 0.68rem; padding: 2px 5px; }
}
.fcp-slot-badge.has-pending { background: #fef3c7; color: #7c5200; border-color: rgba(217,119,6,0.3); }
.fcp-slot-badge.blocked { background: #f3f4f6; color: #374151; border-color: #9ca3af; font-weight: 800; }
.fcp-slot-badge.ooo { background: #f3f4f6; color: #374151; border-color: #9ca3af; font-weight: 800; white-space: normal; text-align: center; line-height: 1.2; }

/* Blocked day cell */
.fcp-day-blocked {
  background: repeating-linear-gradient(
    45deg,
    rgba(107,114,128,0.06) 0, rgba(107,114,128,0.06) 6px,
    rgba(107,114,128,0.14) 6px, rgba(107,114,128,0.14) 12px
  );
  border-color: rgba(107,114,128,0.35) !important;
}
.fcp-day-blocked:hover { background: rgba(107,114,128,0.12); }
.fcp-day-blocked.sc-day-dean-blocked { border-color: rgba(30,58,138,0.3) !important; }

/* Past day cell */
.fcp-day-past {
  opacity: 0.38;
  cursor: default;
}
.fcp-day-past:hover { background: transparent !important; }
.fcp-day-past .fcp-slot-badge { opacity: 0.7; }

/* Blocked banner inside day detail */
.fcp-block-banner {
  display: flex; align-items: center; justify-content: space-between;
  gap: 0.75rem;
  background: #f3f4f6; color: #374151;
  border-bottom: 1px solid #d1d5db;
  padding: 0.65rem 0.9rem; font-size: 0.82rem;
}
.fcp-block-banner-sub { font-size: 0.72rem; color: #6b7280; margin-top: 2px; }
.fcp-block-banner-btn {
  background: #fff; color: #374151;
  border: 1px solid #9ca3af; border-radius: 7px;
  font-size: 0.74rem; font-weight: 700;
  padding: 4px 10px; cursor: pointer; transition: background 0.15s; flex-shrink: 0;
}
.fcp-block-banner-btn:hover { background: #e5e7eb; }
.fcp-slot-badge.closed { background: #1E3A8A; color: #ffffff; border-color: #1E3A8A; font-weight: 800; }
.fcp-slot-row.fcp-slot-unbookable { opacity: 0.55; }
.fcp-slot-unbookable-note { color: #6b7280; font-weight: 600; }

/* Day detail card */
.fcp-detail-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--card-border, #e5e8f0);
  border-radius: 14px; overflow: hidden;
  box-shadow: var(--card-shadow, 0 1px 6px rgba(0,0,0,0.05));
  animation: scFadeIn 0.25s ease;
}
.fcp-detail-header {
  padding: 0.85rem 1rem 0.7rem;
  border-bottom: 1px solid var(--card-border, #e5e8f0);
}
.fcp-detail-day-label { font-size: 0.9rem; font-weight: 800; color: var(--text-primary); margin: 0 0 0.15rem; }

/* Slot card actions */
.fcp-slot-actions { display: flex; align-items: center; gap: 4px; margin-left: auto; }
.fcp-slot-icon-btn {
  width: 26px; height: 26px; background: transparent; border: none;
  border-radius: 6px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--text-muted); transition: background 0.15s, color 0.15s;
}
.fcp-slot-icon-btn:hover { background: rgba(0,0,0,0.06); color: var(--text-primary); }
.fcp-slot-icon-btn.danger:hover { background: #fee2e2; color: #dc2626; }

/* Inline edit form */
.fcp-slot-edit {
  padding: 0.75rem 1rem 0.9rem;
  background: rgba(26,45,90,0.04);
  border-bottom: 1px solid var(--card-border, #e5e8f0);
  display: flex; flex-direction: column; gap: 0.55rem;
}
.fcp-slot-edit-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.5rem; }
.fcp-slot-edit-field { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.fcp-slot-edit-field label {
  font-size: 0.68rem; font-weight: 700; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 0.04em;
}
.fcp-slot-edit-field input,
.fcp-slot-edit-field select {
  width: 100%; padding: 0.4rem 0.55rem;
  border: 1px solid var(--card-border, #e5e8f0); border-radius: 7px;
  font-size: 0.82rem; color: var(--text-primary); background: var(--card-bg, #fff);
  font-family: inherit; outline: none; box-sizing: border-box;
}
.fcp-slot-edit-field input:focus,
.fcp-slot-edit-field select:focus { border-color: #1a2d5a; box-shadow: 0 0 0 2px rgba(26,45,90,0.1); }
.fcp-slot-edit-footer { display: flex; justify-content: flex-end; gap: 0.4rem; margin-top: 0.35rem; }
.fcp-slot-edit-cancel,
.fcp-slot-edit-save {
  padding: 0.35rem 0.9rem; border-radius: 7px;
  font-size: 0.76rem; font-weight: 700; cursor: pointer; font-family: inherit;
  transition: opacity 0.15s, border-color 0.15s;
}
.fcp-slot-edit-cancel { background: transparent; border: 1px solid var(--card-border, #e5e8f0); color: var(--text-secondary); }
.fcp-slot-edit-cancel:hover { border-color: var(--text-primary); color: var(--text-primary); }
.fcp-slot-edit-save { background: #1a2d5a; color: #fff; border: none; }
.fcp-slot-edit-save:hover:not(:disabled) { opacity: 0.9; }
.fcp-slot-edit-save:disabled { opacity: 0.5; cursor: not-allowed; }

/* Slot row */
.fcp-slot-row { padding: 0.6rem 1rem; border-bottom: 1px solid var(--card-border, #e5e8f0); }
.fcp-slot-bar-row { display: flex; align-items: center; gap: 0.6rem; cursor: pointer; }
.fcp-slot-bar { width: 4px; border-radius: 3px; background: #2e4a87; align-self: stretch; flex-shrink: 0; min-height: 32px; }
.fcp-slot-info { flex: 1; min-width: 0; }
.fcp-slot-time-label { font-size: 0.82rem; font-weight: 700; color: var(--text-primary); }
.fcp-slot-meta-row { font-size: 0.75rem; color: var(--text-muted); margin-top: 1px; display: flex; align-items: center; gap: 0.3rem; }

/* Student row */
.fcp-student-row {
  display: flex; align-items: center; gap: 0.55rem;
  padding: 0.55rem 1rem 0.55rem 1.65rem;
  border-bottom: 1px solid var(--card-border, #e5e8f0);
}
.fcp-student-row:last-of-type { border-bottom: none; }
.fcp-student-avatar {
  width: 30px; height: 30px; border-radius: 50%;
  background: #dbeafe; color: #1e3a8a;
  display: flex; align-items: center; justify-content: center;
  font-size: 0.75rem; font-weight: 700; flex-shrink: 0; overflow: hidden;
}
.fcp-student-avatar img { width: 100%; height: 100%; object-fit: cover; }
.fcp-student-name { flex: 1; min-width: 0; font-size: 0.8rem; font-weight: 600; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fcp-appt-badge { font-size: 0.75rem; font-weight: 700; padding: 2px 6px; border-radius: 8px; border: 1px solid; flex-shrink: 0; }
.fcp-view-btn {
  font-size: 0.68rem; font-weight: 600; padding: 0.22rem 0.6rem;
  border-radius: 6px; border: 1px solid var(--border-color, #d1d5db);
  background: transparent; color: var(--text-primary, #1a2d5a);
  cursor: pointer; font-family: inherit; transition: all 0.12s; flex-shrink: 0;
}
.fcp-view-btn:hover { border-color: #1a2d5a; background: rgba(26,45,90,0.06); }
.fcp-student-info { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
.fcp-student-info .fcp-student-name { white-space: normal; overflow-wrap: anywhere; line-height: 1.25; }
.fcp-duration-hint { margin: 0; font-size: 0.7rem; color: #b45309; line-height: 1.4; }

/* Detail actions */
.fcp-detail-actions { display: flex; flex-direction: column; gap: 0.45rem; padding: 0.7rem 1rem; }
.fcp-block-btn {
  width: 100%; padding: 0.5rem; border-radius: 8px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: transparent; color: var(--text-secondary);
  font-size: 0.78rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: all 0.15s;
  display: flex; align-items: center; justify-content: center; gap: 0.4rem;
}
.fcp-block-btn:hover { border-color: #ef4444; color: #ef4444; }
.fcp-add-slot-btn {
  width: 100%; padding: 0.5rem; border-radius: 8px; border: none;
  background: #1a2d5a; color: #fff;
  font-size: 0.78rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: opacity 0.15s;
  display: flex; align-items: center; justify-content: center; gap: 0.4rem;
}
.fcp-add-slot-btn:hover { opacity: 0.88; }

/* No day selected */
.fcp-no-day {
  background: var(--card-bg, #fff); border: 1px solid var(--card-border, #e5e8f0);
  border-radius: 14px; padding: 2rem 1.2rem; text-align: center;
  color: var(--text-muted); font-size: 0.82rem;
  display: flex; flex-direction: column; align-items: center; gap: 0.5rem;
}

/* ── Modal overlay ── */
.fcp-modal-overlay {
  position: fixed; inset: 0; z-index: 2000;
  background: rgba(0,0,0,0.35);
  display: flex; align-items: center; justify-content: center;
  padding: 1rem; animation: fcpOverlayIn 0.18s ease;
}
@keyframes fcpOverlayIn { from { opacity:0; } to { opacity:1; } }

.fcp-modal {
  background: var(--card-bg, #fff); border-radius: 16px;
  box-shadow: 0 24px 60px rgba(0,0,0,0.22);
  width: 100%; max-width: 520px; max-height: 88vh; max-height: 88dvh;
  overflow-y: auto; scrollbar-width: none;
  animation: fcpModalIn 0.2s ease; font-family: 'Outfit', sans-serif;
}
.fcp-modal::-webkit-scrollbar { display: none; }
@keyframes fcpModalIn {
  from { opacity:0; transform: scale(0.96) translateY(10px); }
  to   { opacity:1; transform: scale(1) translateY(0); }
}
.fcp-modal-header { display: flex; align-items: flex-start; justify-content: space-between; padding: 1.4rem 1.5rem 0; }
.fcp-modal-title { font-size: 1.1rem; font-weight: 800; color: var(--text-primary, #1a2d5a); margin: 0 0 0.15rem; }
.fcp-modal-sub { font-size: 0.78rem; color: var(--text-muted); margin: 0; }
.fcp-modal-close { background: none; border: none; cursor: pointer; color: var(--text-muted); padding: 0.1rem; line-height: 1; transition: color 0.12s; flex-shrink: 0; }
.fcp-modal-close:hover { color: var(--text-primary); }
.fcp-modal-body { padding: 1.2rem 1.5rem; }
.fcp-modal-divider { border: none; border-top: 1px solid var(--border-color, #e5e8f0); margin: 0; }
.fcp-modal-footer { display: flex; align-items: center; justify-content: flex-end; gap: 0.65rem; padding: 1rem 1.5rem; border-top: 1px solid var(--border-color, #e5e8f0); }
.fcp-modal-btn-cancel {
  padding: 0.55rem 1.3rem; border-radius: 9px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: transparent; color: var(--text-secondary);
  font-size: 0.88rem; font-weight: 600; cursor: pointer; font-family: inherit; transition: border-color 0.15s;
}
.fcp-modal-btn-cancel:hover { border-color: #1a2d5a; color: #1a2d5a; }
.fcp-modal-btn-primary {
  padding: 0.55rem 1.4rem; border-radius: 9px; border: none;
  background: #1a2d5a; color: #fff;
  font-size: 0.88rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: opacity 0.15s;
}
.fcp-modal-btn-primary:hover { opacity: 0.88; }
.fcp-modal-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

/* ── Weekly Hours modal ── */
.fcp-wh-day-row { display: flex; align-items: center; padding: 0.9rem 0; border-bottom: 1px solid var(--border-color, #e5e8f0); gap: 0.75rem; }
.fcp-wh-day-row:last-child { border-bottom: none; }
.fcp-wh-day-name { font-size: 0.88rem; font-weight: 700; color: var(--text-primary); min-width: 90px; }
.fcp-wh-day-info { flex: 1; font-size: 0.78rem; color: var(--text-muted); }
.fcp-wh-icon-btn { background: none; border: none; cursor: pointer; color: var(--text-muted); padding: 0.25rem; border-radius: 6px; transition: all 0.12s; display: flex; align-items: center; }
.fcp-wh-icon-btn:hover { background: var(--bg-primary, #f0f2f8); color: var(--text-primary); }
.fcp-wh-icon-btn.danger:hover { color: #ef4444; background: #fee2e2; }
.fcp-wh-empty { text-align: center; padding: 1.5rem 0; color: var(--text-muted); font-size: 0.82rem; }
.fcp-wh-form {
  background: var(--bg-primary, #f0f2f8); border-radius: 10px; padding: 1rem; margin-top: 1rem;
  display: flex; flex-direction: column; gap: 0.75rem; border: 1px solid var(--border-color, #e5e8f0);
}
.fcp-wh-form-row { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.fcp-wh-label { font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.25rem; display: block; }
.fcp-wh-select, .fcp-wh-input {
  width: 100%; padding: 0.5rem 0.7rem; border-radius: 8px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: var(--card-bg, #fff); color: var(--text-primary);
  font-family: inherit; font-size: 0.85rem; outline: none;
  transition: border-color 0.15s; box-sizing: border-box;
}
.fcp-wh-select:focus, .fcp-wh-input:focus { border-color: #1a2d5a; }
.fcp-wh-form-field { flex: 1; min-width: 110px; }
.fcp-wh-add-btn {
  width: 100%; padding: 0.5rem; border-radius: 8px; border: none;
  background: #1a2d5a; color: #fff; font-size: 0.82rem; font-weight: 700;
  cursor: pointer; font-family: inherit; transition: opacity 0.15s;
  display: flex; align-items: center; justify-content: center; gap: 0.4rem;
}
.fcp-wh-add-btn:hover { opacity: 0.88; }
.fcp-wh-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.fcp-wh-show-form-btn {
  width: 100%; margin-top: 1rem; padding: 0.5rem; border-radius: 8px;
  border: 1.5px dashed var(--border-color, #d1d5db);
  background: transparent; color: var(--text-muted);
  font-size: 0.82rem; font-weight: 600; cursor: pointer; font-family: inherit;
  transition: all 0.15s; display: flex; align-items: center; justify-content: center; gap: 0.4rem;
}
.fcp-wh-show-form-btn:hover { border-color: #1a2d5a; color: #1a2d5a; }

/* ── Block dates modal ── */
.fcp-bd-row { display: flex; gap: 1rem; flex-wrap: wrap; }
.fcp-bd-field { flex: 1; min-width: 130px; }
.fcp-bd-label { font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.3rem; display: block; }
.fcp-bd-input {
  width: 100%; padding: 0.55rem 0.75rem; border-radius: 8px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: var(--card-bg, #fff); color: var(--text-primary);
  font-family: inherit; font-size: 0.88rem; outline: none;
  transition: border-color 0.15s; box-sizing: border-box;
}
.fcp-bd-input:focus { border-color: #1a2d5a; }
.fcp-bd-select {
  width: 100%; padding: 0.55rem 0.75rem; border-radius: 8px;
  border: 1.5px solid var(--border-color, #d1d5db);
  background: var(--card-bg, #fff); color: var(--text-primary);
  font-family: inherit; font-size: 0.88rem; outline: none;
  cursor: pointer; margin-top: 0.75rem;
  transition: border-color 0.15s; box-sizing: border-box;
}
.fcp-bd-select:focus { border-color: #1a2d5a; }
.fcp-bd-info { margin-top: 0.85rem; padding: 0.7rem 0.9rem; background: #eef3fb; border-radius: 8px; font-size: 0.8rem; color: #2e4a87; font-weight: 500; }
.fcp-bd-info.warning { background: #fef3c7; color: #7c5200; }

/* ── Activity log modal ── */
.fcp-al-item { padding: 0.85rem 0; border-bottom: 1px solid var(--border-color, #e5e8f0); }
.fcp-al-item:last-child { border-bottom: none; }
.fcp-al-desc { font-size: 0.86rem; font-weight: 600; color: var(--text-primary); margin: 0 0 0.2rem; }
.fcp-al-time { font-size: 0.74rem; color: var(--text-muted); margin: 0; }

/* ── Institution calendar (Dean / Program Chair) ── */
.fcp-inst-badges { display: flex; gap: 3px; min-width: 0; overflow: hidden; container-type: inline-size; }
.fcp-inst-badge {
  display: inline-flex; align-items: center; gap: 3px; min-width: 0; flex: 0 1 auto;
  padding: 1px 5px; border-radius: 5px; border: 1px solid;
  font-size: 0.62rem; font-weight: 700; line-height: 1.3; white-space: nowrap; overflow: hidden;
}
.fcp-inst-badge-word { overflow: hidden; text-overflow: ellipsis; }
@container (max-width: 90px) { .fcp-inst-badge-word { display: none; } }
@media (max-width: 600px) { .fcp-inst-badges { display: none; } }
.fcp-inst-filters {
  display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center;
  padding: 0.45rem 1.4rem; border-bottom: 2px solid #94a3b8; background: #f8f9fc;
}
.fcp-inst-select {
  flex: 1 1 150px; min-width: 0; padding: 0.3rem 0.5rem; border-radius: 7px;
  border: 1.5px solid var(--border-color, #d1d5db); background: var(--card-bg, #fff);
  color: var(--text-primary); font-family: inherit; font-size: 0.76rem; outline: none;
}
.fcp-inst-select:focus { border-color: #1a2d5a; }
.fcp-inst-select:focus-visible { outline: 2px solid #6366f1; outline-offset: 1px; }
.fcp-inst-summary { padding: 12px 16px; border-bottom: 1px solid var(--card-border, #e5e8f0); }
.fcp-inst-summary-title { margin: 0 0 8px; font-size: 13px; line-height: 20px; font-weight: 600; color: var(--text-secondary); }
.fcp-inst-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.fcp-inst-chip {
  display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; border-radius: 6px;
  border: 1px solid var(--card-border, #e5e8f0); background: var(--bg-primary, #f0f2f8);
  font-size: 12px; line-height: 16px; color: var(--text-secondary); white-space: nowrap;
}
.fcp-inst-chip-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.fcp-inst-chip-n { font-weight: 600; color: var(--text-primary); }
.fcp-inst-group { border-bottom: 1px solid var(--card-border, #e5e8f0); padding-bottom: 4px; }
.fcp-inst-group:last-child { border-bottom: none; }
.fcp-inst-group-head { display: flex; align-items: center; gap: 8px; padding: 12px 16px 4px; }
.fcp-inst-group-name {
  flex: 1; min-width: 0; font-size: 14px; line-height: 20px; font-weight: 600; color: var(--text-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.fcp-inst-group-count { font-size: 12px; line-height: 16px; color: var(--text-muted); flex-shrink: 0; }
.fcp-inst-row { display: flex; flex-direction: column; gap: 4px; margin: 0 8px; padding: 10px 8px; border-radius: 8px; }
.fcp-inst-row + .fcp-inst-row { border-top: 1px solid var(--card-border, #e5e8f0); border-top-left-radius: 0; border-top-right-radius: 0; }
.fcp-inst-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.fcp-inst-time { font-size: 12px; line-height: 20px; font-weight: 600; color: var(--text-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.fcp-inst-student { font-size: 14px; line-height: 20px; font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
.fcp-inst-meta { font-size: 12px; line-height: 16px; color: var(--text-muted); display: flex; align-items: center; gap: 4px; min-width: 0; }
.fcp-inst-meta svg { flex-shrink: 0; }
.fcp-inst-subject { font-size: 12px; line-height: 16px; color: var(--text-secondary); overflow-wrap: anywhere; }
.fcp-inst-flags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
.fcp-inst-flag { font-size: 12px; line-height: 16px; font-weight: 600; padding: 1px 8px; border-radius: 6px; border: 1px solid; white-space: nowrap; }
.fcp-inst-status {
  display: inline-flex; align-items: center; justify-content: center; min-width: 76px; height: 22px; padding: 0 8px;
  font-size: 12px; line-height: 16px; font-weight: 600; border-radius: 6px; border: 1px solid; white-space: nowrap; flex-shrink: 0; box-sizing: border-box;
}
.fcp-close-mode { display: flex; gap: 0.35rem; margin-bottom: 0.6rem; }
.fcp-close-mode-btn {
  flex: 1; padding: 0.35rem 0.5rem; border-radius: 7px;
  border: 1.5px solid var(--border-color, #d1d5db); background: transparent;
  color: var(--text-secondary); font-size: 0.74rem; font-weight: 700; cursor: pointer; font-family: inherit;
}
.fcp-close-mode-btn.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }
.fcp-close-range-note { margin-top: 0.4rem; font-size: 0.72rem; color: var(--text-muted); }
/* Short or small laptop screens */
@media (pointer: fine) and (min-width: 1201px) and (max-height: 760px) {
  .fcp-layout-wide .sc-day, .fcp-layout-wide .sc-day-empty { min-height: clamp(52px, 8.5vh, 64px); }
}
@media (pointer: fine) and (min-width: 1201px) and (max-width: 1536px) {
  .fcp-layout-wide .sc-left { min-width: clamp(560px, 50vw, 760px); }
}
`;

// ─── Blocked dates helpers ───────────────────────────────────────────────────
const normBlock = (row) => ({ id: row.id, from: row.from_date, to: row.to_date, reason: row.reason || '' });
const findBlock = (list, dateStr) => list.find(b => dateStr >= b.from && dateStr <= b.to) || null;

// Mirrors AdminContent scoping: faculty with no program count as CCS
const facultyInDept = (p, dept) => (p.program ? p.program === dept : dept === 'CCS');

const toMinutes = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); };
const DurationHint = ({ start, end, duration }) => {
  const total = toMinutes(end) - toMinutes(start);
  const d = Number(duration);
  if (!start || !end || !d || total <= 0 || total % d === 0) return null;
  return <p className="fcp-duration-hint">{total} min doesn't divide evenly into {d}-min sessions ({total % d} min left over).</p>;
};
const weekdayFromIso = (iso) => {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' });
};

const fcpBlockedStyles = `
.fcp-blocked-section { border-top: 1px solid var(--border-color, #e5e8f0); }
.fcp-blocked-form { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
.fcp-blocked-form input {
  min-width: 0; padding: 0.5rem 0.7rem; border-radius: 8px;
  border: 1.5px solid var(--border-color); background: var(--bg-primary);
  font-size: 0.82rem; font-family: inherit; color: var(--text-primary); outline: none; box-sizing: border-box;
}
.fcp-blocked-form input[type="date"] { flex: 1 1 130px; }
.fcp-blocked-form input[type="text"] { flex: 2 1 140px; }
.fcp-blocked-form input:focus { border-color: #1a2d5a; }
.fcp-blocked-add-btn {
  flex: 0 0 auto; padding: 0.5rem 1rem; border-radius: 8px; border: none;
  background: #1a2d5a; color: #fff; font-weight: 700; font-size: 0.82rem;
  cursor: pointer; font-family: inherit; transition: opacity 0.15s;
}
.fcp-blocked-add-btn:hover:not(:disabled) { opacity: 0.88; }
.fcp-blocked-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.fcp-blocked-list { display: flex; flex-direction: column; gap: 0.4rem; }
.fcp-blocked-item {
  display: flex; align-items: center; gap: 0.6rem; min-width: 0;
  padding: 0.5rem 0.7rem; border-radius: 10px;
  background: var(--bg-primary); border: 1.5px solid var(--border-color);
}
.fcp-blocked-item-date { font-weight: 700; font-size: 0.78rem; color: #dc2626; white-space: nowrap; }
.fcp-blocked-item-reason {
  flex: 1; min-width: 0; font-size: 0.8rem; color: var(--text-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.fcp-blocked-del-btn {
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: 26px; height: 26px; border-radius: 7px; border: none;
  background: transparent; color: var(--text-muted); cursor: pointer; transition: background 0.15s, color 0.15s;
}
.fcp-blocked-del-btn:hover { background: #fee2e2; color: #dc2626; }
.fcp-blocked-empty { font-size: 0.8rem; color: var(--text-muted); font-style: italic; }
@media (max-width: 480px) {
  .fcp-blocked-form input[type="date"], .fcp-blocked-form input[type="text"] { flex: 1 1 100%; }
  .fcp-blocked-add-btn { flex: 1 1 100%; }
}
@media (pointer: coarse) {
  .fcp-slot-icon-btn, .fcp-blocked-del-btn { min-width: 44px; min-height: 44px; }
  .fcp-wh-icon-btn { min-width: 44px; min-height: 44px; justify-content: center; }
  .fcp-action-btn, .fcp-view-btn { min-height: 44px; }
  .fcp-slot-actions { gap: 8px; }
}
`;

const FacultyCalendarPage = ({ onTabChange, role, mode = 'institution', openBlockModalSignal = 0, onStatusUpdated }) => {
  const { user } = useAuth();
  const userRole = role ?? user?.role;
  const isElevatedRole = userRole === 'dean' || userRole === 'program_chair';
  const [calMode, setCalMode] = useState(mode);
  useEffect(() => { setCalMode(mode); }, [mode]);
  const isPersonal = calMode === 'personal';
  const isDean = !isPersonal && userRole === 'dean';
  const isPC = !isPersonal && userRole === 'program_chair';
  const [rawRequests, setRequests] = useState([]);
  const [allProfiles, setAllProfiles] = useState([]);
  const [viewerProgram, setViewerProgram] = useState(null);
  const [deanProgram, setDeanProgram] = useState('All');
  const [facultyFilter, setFacultyFilter] = useState('All');
  const isInstitutionView = isDean || isPC;
  const institutionScopeProgram = isPC ? viewerProgram : (deanProgram === 'All' ? null : deanProgram);
  const isInstitutionScoped = isPC || institutionScopeProgram !== null;
  const pcWithoutProgram = isPC && !viewerProgram;
  const institutionFacultyProfiles = useMemo(() => {
    if (pcWithoutProgram) return [];
    const scoped = institutionScopeProgram
      ? allProfiles.filter(p => {
          if (p.role === 'faculty') return facultyInDept(p, institutionScopeProgram);
          if (p.role === 'program_chair') return isDean && p.program === institutionScopeProgram;
          return false;
        })
      : allProfiles;
    return scoped.filter(p => p.role === 'faculty' || p.role === 'program_chair' || p.role === 'dean');
  }, [allProfiles, institutionScopeProgram, isDean, pcWithoutProgram]);
  const institutionRequests = useMemo(() => {
    let list = rawRequests;
    if (isInstitutionScoped) {
      const ids = new Set(institutionFacultyProfiles.map(p => p.id));
      list = list.filter(r => ids.has(r.facultyId));
    }
    if (facultyFilter !== 'All') list = list.filter(r => r.facultyId === facultyFilter);
    return list;
  }, [rawRequests, isInstitutionScoped, institutionFacultyProfiles, facultyFilter]);
  const requests = useMemo(
    () => withFollowupEvents(isInstitutionView ? institutionRequests : rawRequests).filter(r => r.status !== 'Pending'),
    [isInstitutionView, institutionRequests, rawRequests]
  );
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [blockedDates, setBlockedDates] = useState([]);
  const [deanBlockedList, setDeanBlockedList] = useState([]);
  const deanBlockedDatesSet = new Set(deanBlockedList.map(d => d.date));
  const deanBlockedDatesMap = Object.fromEntries(deanBlockedList.map(d => [d.date, d.reason]));
  const [newBlockDate, setNewBlockDate] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');
  const [submittingBlock, setSubmittingBlock] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [closeBookingCount, setCloseBookingCount] = useState(null);
  const closeCountDateRef = useRef(null);
  const [popover, setPopover] = useState(null);
  const [modal, setModal] = useState(null);
  const [slotToDelete, setSlotToDelete] = useState(null);
  const [deletingSlot, setDeletingSlot] = useState(false);
  const [facultyDisplayName, setFacultyDisplayName] = useState('');
  const detailsRef = useRef(null);

  // Weekly Hours modal state
  const [showAddForm, setShowAddForm] = useState(false);
  const [whSaving, setWhSaving] = useState(false);
  const [whForm, setWhForm] = useState({ day: 'Monday', start_time: '08:00', end_time: '09:00', max_slots: 3, duration: 30, room: '' });

  // Block dates modal state
  const today2 = new Date();
  const todayIso = `${today2.getFullYear()}-${String(today2.getMonth()+1).padStart(2,'0')}-${String(today2.getDate()).padStart(2,'0')}`;
  const [bdFrom, setBdFrom] = useState(todayIso);
  const [bdTo,   setBdTo]   = useState(todayIso);
  const [bdReason, setBdReason] = useState('');
  const [bdSaving, setBdSaving] = useState(false);

  const [closeMode, setCloseMode] = useState('single');
  const [rangeFrom, setRangeFrom] = useState(todayIso);
  const [rangeTo, setRangeTo] = useState(todayIso);
  const [rangePlan, setRangePlan] = useState(null);
  const [rangeSubmitting, setRangeSubmitting] = useState(false);
  const rangeCheckRef = useRef(0);

  useEffect(() => {
    if (openBlockModalSignal > 0) {
      setCalMode('personal');
      setModal('block');
    }
  }, [openBlockModalSignal]);

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      if (isInstitutionView) {
        const [reqs, profiles, blocks, profile, deanBlocks] = await Promise.all([
          getAllRequestsAdmin(), getAllProfiles(), getBlockedDates(user.id), getProfile(user.id), getDeanBlockedDates(),
        ]);
        setRequests(reqs);
        setAllProfiles(profiles);
        setBlockedDates(blocks.map(normBlock));
        setDeanBlockedList(deanBlocks || []);
        setViewerProgram(profile?.program || profile?.department || null);
        if (profile) {
          const parts = [profile.name_prefix, profile.full_name, profile.name_suffix].filter(Boolean);
          setFacultyDisplayName(parts.join(' ') || 'Faculty');
        }
        setLoading(false);
        return;
      }
      const [reqs, scheds, blocks, profile, deanBlocks] = await Promise.all([
        getFacultyRequests(user.id), getFacultySchedules(user.id), getBlockedDates(user.id), getProfile(user.id), getDeanBlockedDates(),
      ]);
      setRequests(reqs);
      setSchedules(scheds);
      setBlockedDates(blocks.map(normBlock));
      setDeanBlockedList(deanBlocks || []);
      if (profile) {
        const parts = [profile.name_prefix, profile.full_name, profile.name_suffix].filter(Boolean);
        setFacultyDisplayName(parts.join(' ') || 'Faculty');
      }
      setLoading(false);
    };
    fetchData();
    // Patch student avatar/color/name in calendar request rows without a full refetch
    const unsubProfiles = subscribeToStudentProfiles((updated) => {
      setRequests(prev => prev.map(r =>
        r.avatarSeed === updated.id
          ? { ...r, avatarColor: updated.avatar_color || r.avatarColor, avatar: updated.avatar_url ?? r.avatar, name: updated.full_name || r.name }
          : r
      ));
    }, user.id);
    if (isInstitutionView) {
      const unsubAllReqs = subscribeToAllRequests(getAllRequestsAdmin, setRequests, user.id);
      return () => { unsubAllReqs(); unsubProfiles(); };
    }
    const unsubReqs = subscribeToRequests(user.id, 'faculty', setRequests, () => getFacultyRequests(user.id));
    const unsubScheds = subscribeToSchedules(user.id, setSchedules, () => getFacultySchedules(user.id));
    // Refetch schedules (with updated filled counts) whenever a request is inserted/updated/deleted
    const unsubFills = subscribeToSlotFills(user.id, () => getFacultySchedules(user.id), setSchedules);
    return () => { unsubReqs(); unsubScheds(); unsubFills(); unsubProfiles(); };
  }, [user, isInstitutionView]);

  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const startDay  = new Date(year, month, 1).getDay();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday   = () => {
    const t = new Date();
    const ts = `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
    setCurrentDate(t);
    setSelectedDate(ts);
  };

  const today    = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

  useEffect(() => {
    if (!isDean || !selectedDate) return;
    const alreadyBlocked = deanBlockedList.some(d => d.date === selectedDate);
    setNewBlockDate(selectedDate >= todayStr && !alreadyBlocked ? selectedDate : '');
  }, [isDean, selectedDate, deanBlockedList, todayStr]);

  const filteredRequests = statusFilter === 'All' ? requests : requests.filter(r => r.status === statusFilter);

  const getEventsForDate = (dateStr) => {
    const dayName = new Date(...dateStr.split('-').map((v,i) => i===1 ? Number(v)-1 : Number(v)))
      .toLocaleDateString('en-US', { weekday: 'long' });
    const daySchedules = schedules.filter(s =>
      (s.schedule_type === 'recurring' && s.day === dayName) ||
      (s.schedule_type === 'one-time'  && s.specific_date === dateStr)
    );
    const dayRequests = filteredRequests.filter(r => r.date === dateStr);
    return { daySchedules, dayRequests };
  };

  const getDetailForDate = (dateStr) => {
    const dayName = new Date(...dateStr.split('-').map((v,i) => i===1 ? Number(v)-1 : Number(v)))
      .toLocaleDateString('en-US', { weekday: 'long' });
    const daySchedules = schedules.filter(s =>
      (s.schedule_type === 'recurring' && s.day === dayName) ||
      (s.schedule_type === 'one-time'  && s.specific_date === dateStr)
    );
    const dayRequests = requests
      .filter(r => r.date === dateStr)
      .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    return { daySchedules, dayRequests };
  };

  const selectedDayLabel = selectedDate
    ? (() => { const [y,m,d] = selectedDate.split('-').map(Number); return new Date(y,m-1,d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); })()
    : '';

  const handleDayClick = (dateStr) => {
    setSelectedDate(prev => {
      const next = prev === dateStr ? null : dateStr;
      if (next && window.innerWidth < 900) {
        setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      }
      return next;
    });
  };

  const getReqFilter = (status) => {
    if (status === 'Pending') return 'Pending';
    if (status === 'Approved') return 'Approved';
    if (status === 'Follow-up') return 'History';
    return 'History';
  };

  const closePopover = () => setPopover(null);

  useEffect(() => {
    if (!popover) return;
    const handler = (e) => { if (!e.target.closest('.sc-popover')) closePopover(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [popover]);

  useEffect(() => { setShowAddSlotForm(false); }, [selectedDate]);

  const validateSlot = ({ start_time, end_time, max_slots, day, specific_date, schedule_type, excludeId = null }) => {
    if (!start_time || !end_time || toMinutes(end_time) <= toMinutes(start_time)) {
      toast.error('End time must be after start time.');
      return false;
    }
    const slotsNum = Number(max_slots);
    if (!Number.isFinite(slotsNum) || slotsNum < 1 || slotsNum > 20) {
      toast.error('Slots must be between 1 and 20.');
      return false;
    }
    const newStart = toMinutes(start_time);
    const newEnd = toMinutes(end_time);
    const targetDay = day || weekdayFromIso(specific_date);
    const conflict = schedules.find(s => {
      if (excludeId && s.id === excludeId) return false;
      const sType = s.schedule_type || 'recurring';
      const sameDay =
        (schedule_type === 'recurring' && sType === 'recurring' && s.day === targetDay) ||
        (schedule_type === 'one-time' && sType === 'one-time' && s.specific_date === specific_date) ||
        (schedule_type === 'one-time' && sType === 'recurring' && s.day === targetDay) ||
        (schedule_type === 'recurring' && sType === 'one-time' && weekdayFromIso(s.specific_date) === targetDay);
      if (!sameDay) return false;
      return newStart < toMinutes(s.end_time) && newEnd > toMinutes(s.start_time);
    });
    if (conflict) {
      toast.error('This time overlaps with an existing slot.');
      return false;
    }
    return true;
  };

  // Weekly Hours: add a recurring slot
  const handleAddHours = async () => {
    if (!user) return;
    if (!validateSlot({ ...whForm, schedule_type: 'recurring' })) return;
    setWhSaving(true);
    const data = await createSchedule({
      faculty_id: user.id, schedule_type: 'recurring',
      day: whForm.day, start_time: whForm.start_time, end_time: whForm.end_time,
      max_slots: Number(whForm.max_slots), duration: Number(whForm.duration), room: whForm.room || null,
    });
    if (data) {
      setSchedules(prev => [...prev, { ...data, filled: 0 }]);
      setShowAddForm(false);
      setWhForm({ day: 'Monday', start_time: '08:00', end_time: '09:00', max_slots: 3, duration: 30, room: '' });
      toast?.success?.(`${whForm.day} hours added`);
    } else {
      toast?.error?.('Could not save hours. Check your database connection.');
    }
    setWhSaving(false);
  };

  const handleDeleteSchedule = async (id) => {
    const ok = await deleteSchedule(id);
    if (ok) { setSchedules(prev => prev.filter(s => s.id !== id)); toast?.success?.('Slot deleted'); }
    else    { toast?.error?.('Could not delete slot.'); }
    return ok;
  };

  // Inline slot editing
  const [editingSlotId, setEditingSlotId] = useState(null);
  const [editSlotForm, setEditSlotForm]   = useState(null);
  const [editSaving, setEditSaving]       = useState(false);

  const [showAddSlotForm, setShowAddSlotForm] = useState(false);
  const [addSlotForm, setAddSlotForm] = useState({ start_time: '08:00', end_time: '09:00', max_slots: 3, duration: 30, room: '' });
  const [addSlotSaving, setAddSlotSaving] = useState(false);

  const startEditSlot  = (slot) => { setEditingSlotId(slot.id); setEditSlotForm({ start_time: slot.start_time || '08:00', end_time: slot.end_time || '09:00', max_slots: slot.max_slots ?? 3, duration: slot.duration ?? 30, room: slot.room ?? '' }); };
  const cancelEditSlot = () => { setEditingSlotId(null); setEditSlotForm(null); };
  const saveEditSlot   = async (slotId) => {
    if (!editSlotForm) return;
    const existing = schedules.find(s => s.id === slotId);
    if (!validateSlot({
      ...editSlotForm,
      day: existing?.day,
      specific_date: existing?.specific_date,
      schedule_type: existing?.schedule_type || 'recurring',
      excludeId: slotId,
    })) return;
    setEditSaving(true);
    const updates = { start_time: editSlotForm.start_time, end_time: editSlotForm.end_time, max_slots: Number(editSlotForm.max_slots), duration: Number(editSlotForm.duration), room: editSlotForm.room || null };
    const updated = await updateSchedule(slotId, updates);
    setEditSaving(false);
    if (updated) { setSchedules(prev => prev.map(s => s.id === slotId ? { ...s, ...updates } : s)); cancelEditSlot(); toast?.success?.('Slot updated'); }
    else         { toast?.error?.('Could not save changes.'); }
  };

  const handleAddSlot = async () => {
    if (!user || !selectedDate || selectedDayUnbookable) return;
    const dayName = weekdayFromIso(selectedDate);
    if (!validateSlot({ ...addSlotForm, day: dayName, specific_date: selectedDate, schedule_type: 'one-time' })) return;
    setAddSlotSaving(true);
    const row = await createSchedule({
      faculty_id: user.id, schedule_type: 'one-time', specific_date: selectedDate,
      day: dayName, start_time: addSlotForm.start_time, end_time: addSlotForm.end_time,
      max_slots: Number(addSlotForm.max_slots), duration: Number(addSlotForm.duration),
      room: addSlotForm.room || null,
    });
    setAddSlotSaving(false);
    if (row) {
      setSchedules(prev => [...prev, { ...row, filled: 0 }]);
      setShowAddSlotForm(false);
      setAddSlotForm({ start_time: '08:00', end_time: '09:00', max_slots: 3, duration: 30, room: '' });
      toast?.success?.(`Slot added for ${selectedDate}`);
    } else {
      toast?.error?.('Could not add slot.');
    }
  };

  // Group recurring schedules by day
  const recurringByDay = WEEKDAYS.reduce((acc, d) => {
    const full = { Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday' }[d];
    const slots = schedules.filter(s => s.schedule_type === 'recurring' && s.day === full);
    if (slots.length) acc[full] = slots;
    return acc;
  }, {});

  const bdRequestsInRange = bdFrom && bdTo
    ? rawRequests.filter(r => r.date >= bdFrom && r.date <= bdTo && ['Pending','Approved'].includes(r.status))
    : [];

  // Skeleton cells shown while data loads
  const skeletonCells = Array.from({ length: 35 }, (_, i) => (
    <div key={`sk-${i}`} className="sc-day-skel">
      <div className="sc-skel sc-day-skel-num" />
    </div>
  ));

  const handleAddDeanBlock = () => {
    if (!newBlockDate) { toast.error('Please select a date.'); return; }
    if (newBlockDate < todayStr) { toast.error('Cannot block a date in the past.'); return; }
    if (!newBlockReason.trim()) { toast.error('Please enter a reason.'); return; }
    const date = newBlockDate;
    closeCountDateRef.current = date;
    setCloseBookingCount(null);
    setConfirmBlock(true);
    deanCountBookingsOnDate(date).then(n => {
      if (closeCountDateRef.current === date) setCloseBookingCount(n === null ? 'error' : n);
    });
  };

  const confirmAddDeanBlock = async () => {
    setSubmittingBlock(true);
    const createdBy = user?.id;
    const result = await deanCloseDate(newBlockDate, newBlockReason.trim());
    setSubmittingBlock(false);
    setConfirmBlock(false);
    if (result) {
      setDeanBlockedList(prev => [...prev, { id: result.id, date: result.date, reason: result.reason }].sort((a, b) => a.date.localeCompare(b.date)));
      setNewBlockDate('');
      setNewBlockReason('');
      toast.success(result.cancelled > 0
        ? `Date closed. ${result.cancelled} booking${result.cancelled === 1 ? ' was' : 's were'} cancelled and the affected students and faculty were notified.`
        : 'Date closed.');
      notifyAllUsers(
        'institution_closed',
        `The Dean has closed ${formatDate(result.date)} for the whole institution${result.reason ? ` (${result.reason})` : ''}. Consultations cannot be booked on this date.`,
        createdBy
      );
    } else {
      toast.error('Could not block this date. It may already be blocked.');
    }
  };

  const handleRemoveDeanBlock = (id) => {
    const removed = deanBlockedList.find(d => d.id === id);
    return optimistic(
      setDeanBlockedList,
      deanBlockedList,
      deanBlockedList.filter(d => d.id !== id),
      async () => {
        const ok = await removeDeanBlockedDate(id);
        if (ok && removed) {
          notifyAllUsers(
            'institution_reopened',
            `The Dean has reopened ${formatDate(removed.date)}. Consultations can be booked on this date again.`,
            user?.id
          );
        }
        return ok;
      },
      { success: 'Blocked date removed.', error: 'Could not remove blocked date.' }
    );
  };

  const handleReviewRange = () => {
    if (!rangeFrom || !rangeTo) { toast.error('Please select a start and end date.'); return; }
    if (rangeTo < rangeFrom) { toast.error('The end date must be on or after the start date.'); return; }
    if (rangeFrom < todayStr) { toast.error('Cannot close dates in the past.'); return; }
    const reason = newBlockReason.trim();
    if (!reason) { toast.error('Please enter a reason.'); return; }
    const dates = enumerateDateRange(rangeFrom, rangeTo);
    if (dates.length > DEAN_CLOSE_RANGE_MAX_DAYS) { toast.error(`Ranges are limited to ${DEAN_CLOSE_RANGE_MAX_DAYS} days.`); return; }
    const toClose = dates.filter(d => !deanBlockedDatesSet.has(d));
    if (toClose.length === 0) { toast.error('Every date in this range is already closed.'); return; }
    const token = ++rangeCheckRef.current;
    setRangePlan({ dates: toClose, alreadyClosed: dates.length - toClose.length, reason, done: 0, bookings: 0, unknown: 0 });
    (async () => {
      let bookings = 0;
      let unknown = 0;
      for (let i = 0; i < toClose.length; i++) {
        const n = await deanCountBookingsOnDate(toClose[i]);
        if (rangeCheckRef.current !== token) return;
        if (n === null) unknown++; else bookings += n;
        setRangePlan(p => (p ? { ...p, done: i + 1, bookings, unknown } : p));
      }
    })();
  };

  const cancelRangePlan = () => {
    rangeCheckRef.current++;
    setRangePlan(null);
  };

  const confirmCloseRange = async () => {
    if (!rangePlan) return;
    const plan = rangePlan;
    setRangeSubmitting(true);
    const result = await deanCloseDateRange(plan.dates, plan.reason);
    setRangeSubmitting(false);
    setRangePlan(null);
    const closedDates = result.closed.map(c => c.date).sort();
    if (closedDates.length) {
      setDeanBlockedList(prev => [...prev, ...result.closed.map(c => ({ id: c.id, date: c.date, reason: c.reason }))].sort((a, b) => a.date.localeCompare(b.date)));
      setNewBlockReason('');
      const first = formatDate(closedDates[0]);
      const last = formatDate(closedDates[closedDates.length - 1]);
      const span = closedDates.length === 1 ? first : `${first} to ${last}`;
      notifyAllUsers(
        'institution_closed',
        `The Dean has closed ${span} for the whole institution (${plan.reason}). Consultations cannot be booked on ${closedDates.length === 1 ? 'this date' : 'these dates'}.`,
        user?.id
      );
      toast.success(`${closedDates.length} date${closedDates.length === 1 ? '' : 's'} closed. ${result.cancelled} booking${result.cancelled === 1 ? ' was' : 's were'} cancelled.`);
    }
    if (result.skipped.length) toast.warning(`${result.skipped.length} date${result.skipped.length === 1 ? '' : 's'} skipped (already closed, in the past, or beyond the ${DEAN_CLOSE_RANGE_MAX_DAYS}-day limit).`);
    if (result.failed.length) toast.error(`Could not close ${result.failed.length} date${result.failed.length === 1 ? '' : 's'}: ${result.failed.map(formatDate).join(', ')}.`);
    if (!closedDates.length && !result.failed.length) toast.error('No dates were closed.');
  };

  const institutionFilterExtra = isInstitutionView ? (
    <div className="fcp-inst-filters">
      {isDean && (
        <select
          className="fcp-inst-select"
          aria-label="Filter by program"
          value={deanProgram}
          onChange={e => { setDeanProgram(e.target.value); setFacultyFilter('All'); }}
        >
          <option value="All">All programs</option>
          {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
      <select className="fcp-inst-select" aria-label="Filter by faculty" value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)}>
        <option value="All">All faculty</option>
        {institutionFacultyProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
      </select>
    </div>
  ) : null;

  const instBadgeStyle = (status) => STATUS_STYLES[status] || STATUS_STYLES.Cancelled;
  const institutionBadgeStatuses = statusFilter === 'All' ? INSTITUTION_BADGE_STATUSES : [statusFilter];
  const institutionLegend = [
    ...INSTITUTION_BADGE_STATUSES.map(status => ({ color: instBadgeStyle(status).border, label: institutionStatusLabel(status) })),
    ...(statusFilter === INSTITUTION_STATUS.DECLINED || statusFilter === INSTITUTION_STATUS.CANCELLED
      ? [{ color: instBadgeStyle(statusFilter).border, label: institutionStatusLabel(statusFilter) }]
      : []),
    { color: STATUS_COLOR_HEX.InstitutionClosed, label: 'Institution closed' },
  ];

  const renderInstitutionCell = (d) => {
    const dateStr   = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isToday   = dateStr === todayStr;
    const isSelected = dateStr === selectedDate;
    const isPast    = dateStr < todayStr;
    const isDeanBlocked = deanBlockedDatesSet.has(dateStr);
    const block = findBlock(blockedDates, dateStr);
    const dayList = filteredRequests.filter(r => r.date === dateStr && !r.isFollowup);
    const badges = institutionBadgeStatuses
      .map(status => ({ status, n: dayList.filter(r => r.status === status).length }))
      .filter(b => b.n > 0);
    const followupN = filteredRequests.filter(r => r.date === dateStr && r.isFollowup).length;
    const ariaCounts = badges.map(b => `${b.n} ${institutionStatusLabel(b.status).toLowerCase()}`);
    if (followupN > 0) ariaCounts.push(`${followupN} follow-up`);
    return (
      <div
        key={d}
        className={`sc-day${isToday ? ' sc-day-today' : ''}${isSelected ? ' sc-day-selected' : ''}${isDeanBlocked ? ' sc-day-dean-blocked' : ''}${block ? ' fcp-day-blocked' : ''}${isPast ? ' fcp-day-past' : ''}`}
        onClick={() => handleDayClick(dateStr)}
        role="button" tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDayClick(dateStr); }
        }}
        aria-label={`${MONTH_NAMES[month]} ${d}${isDeanBlocked ? ', institution closed' : ''}${block ? ', blocked' : ''}${ariaCounts.length ? `, ${ariaCounts.join(', ')}` : ''}`}
      >
        <span className="sc-day-num">{d}</span>
        {isDeanBlocked && <span className="fcp-slot-badge closed" title={deanBlockedDatesMap[dateStr] || 'Institution closed'}>Closed</span>}
        {!isDeanBlocked && block && (
          block.reason === 'Out of office'
            ? <span className="fcp-slot-badge ooo" title="Out of office">Out of office</span>
            : <span className="fcp-slot-badge blocked" title={block.reason || 'Blocked'}>Blocked</span>
        )}
        {!isDeanBlocked && badges.length > 0 && (
          <>
            <span className="fcp-inst-badges">
              {badges.map(b => {
                const st = instBadgeStyle(b.status);
                return (
                  <span key={b.status} className="fcp-inst-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }} title={`${b.n} ${institutionStatusLabel(b.status)}`}>
                    {b.n}<span className="fcp-inst-badge-word">{institutionStatusLabel(b.status)}</span>
                  </span>
                );
              })}
            </span>
            <span className="sc-mobile-dots">
              {badges.map(b => (
                <React.Fragment key={b.status}>
                  <span className="sc-mobile-dot" style={{ background: instBadgeStyle(b.status).border }} />
                  <span className="sc-mobile-count">{b.n}</span>
                </React.Fragment>
              ))}
            </span>
          </>
        )}
      </div>
    );
  };

  const renderInstitutionDetail = () => {
    if (pcWithoutProgram && !loading) {
      return (
        <div className="fcp-no-day">
          <CalendarDays size={28} strokeWidth={1.5} style={{ opacity: 0.25 }} />
          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>No program assigned</span>
          <span>Your account has no program, so there are no faculty or consultations to show. Ask the Dean to assign one.</span>
        </div>
      );
    }
    if (!selectedDate) {
      return (
        <div className="fcp-no-day">
          <CalendarDays size={28} strokeWidth={1.5} style={{ opacity: 0.25 }} />
          <span>Select a day to see details</span>
        </div>
      );
    }
    const dayList = filteredRequests
      .filter(r => r.date === selectedDate)
      .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    const groupsByFaculty = new Map();
    for (const r of dayList) {
      const key = r.facultyId || r.facultyName || 'unassigned';
      if (!groupsByFaculty.has(key)) groupsByFaculty.set(key, { key, name: r.facultyName || 'Unassigned', rows: [] });
      groupsByFaculty.get(key).rows.push(r);
    }
    const groups = [...groupsByFaculty.values()].sort((a, b) => a.name.localeCompare(b.name));
    const consultations = dayList.filter(r => !r.isFollowup);
    const closedNote = deanBlockedDatesSet.has(selectedDate);
    const personalBlock = findBlock(blockedDates, selectedDate);
    return (
      <div className="fcp-detail-card">
        {personalBlock && (
          <div className="fcp-block-banner">
            <div>
              <strong>{personalBlock.reason === 'Out of office' ? 'Out of office (personal).' : 'Personally blocked.'}</strong>
              {personalBlock.reason && personalBlock.reason !== 'Out of office' && <> — <em>{personalBlock.reason}</em></>}
              <div className="fcp-block-banner-sub">
                {personalBlock.from === personalBlock.to ? 'Single day' : `Range: ${personalBlock.from} to ${personalBlock.to}`}
              </div>
            </div>
            <button
              className="fcp-block-banner-btn"
              onClick={async () => {
                const ok = await deleteBlockedDate(personalBlock.id);
                if (ok) {
                  setBlockedDates(prev => prev.filter(b => b.id !== personalBlock.id));
                  if (personalBlock.reason === 'Out of office' && user?.id) {
                    const restored = await restoreStatusIfNoActiveOoo(user.id);
                    if (restored) onStatusUpdated?.('Available');
                  }
                  toast?.success?.('Date unblocked');
                } else {
                  toast?.error?.('Could not unblock. Try again.');
                }
              }}
            >Unblock</button>
          </div>
        )}
        <div className="fcp-detail-header">
          <p className="fcp-detail-day-label">{selectedDayLabel}</p>
        </div>
        {closedNote && (
          <div style={{ margin: '0.75rem 1rem', padding: '0.7rem 0.85rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderLeft: `4px solid ${STATUS_COLOR_HEX.InstitutionClosed}`, borderRadius: 8, color: STATUS_COLOR_HEX.InstitutionClosed, fontSize: '0.84rem' }}>
            <strong>Institution closed</strong>{deanBlockedDatesMap[selectedDate] && <> · {deanBlockedDatesMap[selectedDate]}</>}
          </div>
        )}
        {consultations.length > 0 && (
          <div className="fcp-inst-summary">
            <p className="fcp-inst-summary-title">{consultations.length} consultation{consultations.length === 1 ? '' : 's'}</p>
            <div className="fcp-inst-chips">
              {[...new Set(consultations.map(r => r.status))].map(status => {
                const chipStyle = STATUS_STYLES[status] || STATUS_STYLES.Cancelled;
                return (
                  <span key={status} className="fcp-inst-chip">
                    <span className="fcp-inst-chip-dot" style={{ background: chipStyle.border }} aria-hidden="true" />
                    {institutionStatusLabel(status)}
                    <span className="fcp-inst-chip-n">{consultations.filter(r => r.status === status).length}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
        {groups.length === 0 ? (
          <div className="fcp-no-day" style={{ border: 'none', borderRadius: 0 }}>
            <span>No consultations on this day.</span>
          </div>
        ) : groups.map(g => (
          <div key={g.key} className="fcp-inst-group">
            <div className="fcp-inst-group-head">
              <span className="fcp-inst-group-name">{g.name}</span>
              <span className="fcp-inst-group-count">{g.rows.length} {g.rows.length === 1 ? 'entry' : 'entries'}</span>
            </div>
            {g.rows.map((r, ri) => {
              const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
              const completion = r.completionStatus === 'no_show_student' || r.completionStatus === 'no_show_faculty'
                ? COMPLETION_STATUSES[r.completionStatus]
                : null;
              return (
                <div key={r.id || ri} className="fcp-inst-row">
                  <div className="fcp-inst-row-top">
                    <span className="fcp-inst-time">{r.startTime ? `${fmt12(r.startTime)} – ${fmt12(r.endTime)}` : (r.isFollowup ? 'Follow-up' : '—')}</span>
                    <span className="fcp-inst-status" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{institutionStatusLabel(r.status)}</span>
                  </div>
                  <span className="fcp-inst-student">{r.studentName || r.name || '—'}</span>
                  <span className="fcp-inst-meta">
                    <MapPin size={12} aria-hidden="true" /><span>{r.room || 'TBA'}</span>
                  </span>
                  {r.subject && <span className="fcp-inst-subject">{r.subject}</span>}
                  {completion && (
                    <span className="fcp-inst-flags">
                      <span className="fcp-inst-flag" style={{ background: completion.bg, color: completion.color, borderColor: completion.border }}>{completion.label}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  // Build calendar cells using sc-* classes
  const cells = [];
  for (let i = 0; i < startDay; i++) {
    cells.push(<div key={`e-${i}`} className="sc-day-empty" />);
  }
  for (let d = 1; d <= totalDays; d++) {
    if (isInstitutionView) { cells.push(renderInstitutionCell(d)); continue; }
    const dateStr   = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isToday    = dateStr === todayStr;
    const isSelected = dateStr === selectedDate;
    const isPast     = dateStr < todayStr;
    const isDeanBlocked = deanBlockedDatesSet.has(dateStr);
    const { daySchedules, dayRequests } = getEventsForDate(dateStr);
    const block = findBlock(blockedDates, dateStr);
    const totalSlots  = daySchedules.reduce((sum,s) => sum + (s.max_slots||0), 0);
    const filledSlots = dayRequests.filter(r => r.status === 'Approved' || r.status === 'Completed').length;
    const hasBooked   = dayRequests.some(r => ['Approved','Completed'].includes(r.status));

    // When a filter is active, only show badge if filtered requests exist for this day
    const isFiltered   = statusFilter !== 'All';
    const showBadge    = isFiltered
      ? dayRequests.length > 0
      : isPast
        ? hasBooked
        : daySchedules.length > 0 || dayRequests.length > 0;

    cells.push(
      <div
        key={d}
        className={`sc-day${isToday ? ' sc-day-today' : ''}${isSelected ? ' sc-day-selected' : ''}${isDeanBlocked ? ' sc-day-dean-blocked' : ''}${block ? ' fcp-day-blocked' : ''}${isPast ? ' fcp-day-past' : ''}`}
        onClick={() => handleDayClick(dateStr)}
        role="button" tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && handleDayClick(dateStr)}
        aria-label={`${MONTH_NAMES[month]} ${d}${isDeanBlocked ? ' (institution closed)' : ''}${block ? ' (blocked)' : ''}`}
      >
        <span className="sc-day-num">{d}</span>
        {isDeanBlocked && <span className="fcp-slot-badge closed" title={deanBlockedDatesMap[dateStr] || 'Institution closed'}>Closed</span>}
        {block && !isDeanBlocked && (
          block.reason === 'Out of office'
            ? <span className="fcp-slot-badge ooo" title="Out of office">Out of office</span>
            : <span className="fcp-slot-badge blocked" title={block.reason || 'Blocked'}>Blocked</span>
        )}
        {!block && !isDeanBlocked && showBadge && (
          <span className="fcp-slot-badge">
            {isFiltered
              ? `${dayRequests.length} ${statusFilter.toLowerCase()}`
              : totalSlots > 0
                ? `${filledSlots} of ${totalSlots}`
                : dayRequests.length > 0
                  ? `${dayRequests.length} req`
                  : `${daySchedules.length} slot${daySchedules.length !== 1 ? 's' : ''}`}
          </span>
        )}
        {dayRequests.some(r => r.isFollowup) && (
          <span className="fcp-slot-badge" style={{ background: STATUS_STYLES['Follow-up'].bg, color: STATUS_STYLES['Follow-up'].color, borderColor: STATUS_STYLES['Follow-up'].border }} title="Follow-up consultation">Follow-up</span>
        )}
      </div>
    );
  }

  const detailData = selectedDate ? getDetailForDate(selectedDate) : null;
  const selectedDayUnbookable = !!selectedDate && (!!findBlock(blockedDates, selectedDate) || deanBlockedDatesSet.has(selectedDate));
  const selectedDayReadOnly = selectedDayUnbookable || (!!selectedDate && selectedDate < todayStr);

  const buildSlotGroups = (daySchedules, dayRequests) =>
    daySchedules.map(s => ({
      schedule: s,
      requests: dayRequests.filter(r => r.startTime && s.start_time && r.startTime >= s.start_time && (s.end_time ? r.startTime < s.end_time : true)),
    }));

  // Header action buttons passed to SharedCalendarGrid via headerExtra
  const headerExtra = (
    <div className="fcp-actions">
      {isElevatedRole && (
        <div role="group" aria-label="Calendar scope" style={{ display: 'inline-flex', padding: 2, borderRadius: 8, background: '#eef2f7', border: '1px solid #cbd5e1' }}>
          <button
            type="button"
            className={`fcp-action-btn${isPersonal ? ' active' : ''}`}
            style={{ border: 'none', padding: '0.26rem 0.65rem' }}
            onClick={() => { setCalMode('personal'); setSelectedDate(null); setStatusFilter('All'); }}
          >
            Personal
          </button>
          <button
            type="button"
            className={`fcp-action-btn${!isPersonal ? ' active' : ''}`}
            style={{ border: 'none', padding: '0.26rem 0.65rem' }}
            onClick={() => { setCalMode('institution'); setSelectedDate(null); setStatusFilter('All'); }}
          >
            {userRole === 'dean' ? 'College' : 'Program'}
          </button>
        </div>
      )}
      {!isInstitutionView && (
        <button
          className={`fcp-action-btn${modal === 'weekly' ? ' active' : ''}`}
          onClick={() => {
            const prefillDay = weekdayFromIso(selectedDate);
            if (prefillDay) { setWhForm(f => ({ ...f, day: prefillDay })); setShowAddForm(true); }
            else             { setShowAddForm(false); }
            setModal('weekly');
          }}
        >
          <Clock size={11} /> Weekly hours
        </button>
      )}
      <button
        className={`fcp-action-btn${modal === 'block' ? ' active' : ''}`}
        onClick={() => {
          if (selectedDate) { setBdFrom(selectedDate); setBdTo(selectedDate); }
          setModal('block');
        }}
      >
        <Ban size={11} /> {isInstitutionView ? 'My block dates' : 'Block dates'}
      </button>
    </div>
  );

  return (
    <>
    <div className="fcp-wrapper">
      <style>{calendarSharedStyles}</style>
      <style>{facultyCalStyles}</style>
      <style>{fcpBlockedStyles}</style>

      <div className={`fcp-layout${isDean ? ' fcp-layout-dean' : ''}${isDean || isPC ? ' fcp-layout-wide' : ''}`}>

        {/* ── Left: SharedCalendarGrid ── */}
        <SharedCalendarGrid
          year={year}
          month={month}
          todayStr={todayStr}
          selectedDate={selectedDate}
          statusFilter={statusFilter}
          filterOptions={isInstitutionView ? INSTITUTION_STATUS_FILTERS : ['All', 'Approved']}
          cells={loading ? skeletonCells : cells}
          legendItems={isInstitutionView ? institutionLegend : [
            { color: STATUS_COLOR_HEX.Approved,          label: 'Approved' },
            { color: STATUS_COLOR_HEX.Completed,         label: 'Closed / Blocked' },
            { color: STATUS_COLOR_HEX.Cancelled,         label: 'Cancelled' },
            { color: STATUS_COLOR_HEX['Follow-up'],      label: 'Follow-up' },
            { color: STATUS_COLOR_HEX.Declined,          label: 'Declined' },
            { color: STATUS_COLOR_HEX.InstitutionClosed, label: 'Institution Closed' },
          ]}
          headerExtra={headerExtra}
          filterExtra={institutionFilterExtra}
          onPrev={prevMonth}
          onNext={nextMonth}
          onToday={goToday}
          onFilterChange={setStatusFilter}
        />

        {/* ── Pill popover ── */}
        {popover && (() => {
          const r  = popover.request;
          const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
          const name = r.studentName || r.name || '—';
          const timeLabel = r.startTime && r.endTime ? `${fmt12(r.startTime)} – ${fmt12(r.endTime)}` : r.time || 'TBD';
          return (
            <>
              <div className="sc-popover-overlay" onClick={closePopover} />
              <div className="sc-popover" style={{ left: popover.x, top: popover.y }}>
                <div className="sc-popover-header">
                  <span className="sc-popover-title">{name}</span>
                  <button className="sc-popover-close" onClick={closePopover}>×</button>
                </div>
                <div className="sc-popover-row">
                  <span className="sc-popover-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{statusLabel(r.status)}</span>
                </div>
                <div className="sc-popover-row">{timeLabel}</div>
                {r.subject && <div className="sc-popover-row" style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>{r.subject}</div>}
                <button className="sc-popover-action" onClick={() => { closePopover(); onTabChange('Requests', getReqFilter(r.status), r.sourceId || r.id); }}>
                  View Details
                </button>
              </div>
            </>
          );
        })()}

        {/* ── Right panel ── */}
        <div className="sc-right" ref={detailsRef}>

          {/* Day detail */}
          {isInstitutionView ? renderInstitutionDetail() : selectedDate && detailData ? (
            <div className="fcp-detail-card">
              {/* Blocked / OOO banner */}
              {(() => {
                const block = findBlock(blockedDates, selectedDate);
                if (!block) return null;
                const isOoo = block.reason === 'Out of office';
                return (
                  <div className="fcp-block-banner">
                    <div>
                      <strong>{isOoo ? 'Out of office.' : 'This date is blocked.'}</strong>
                      {!isOoo && block.reason && <> — <em>{block.reason}</em></>}
                      <div className="fcp-block-banner-sub">
                        {block.from === block.to ? 'Single day' : `Range: ${block.from} to ${block.to}`}
                      </div>
                    </div>
                    <button
                      className="fcp-block-banner-btn"
                      onClick={async () => {
                        const ok = await deleteBlockedDate(block.id);
                        if (ok) {
                          setBlockedDates(prev => prev.filter(b => b.id !== block.id));
                          if (block.reason === 'Out of office' && user?.id) {
                            const restored = await restoreStatusIfNoActiveOoo(user.id);
                            if (restored) onStatusUpdated?.('Available');
                          }
                          toast?.success?.('Date unblocked');
                        }
                        else    { toast?.error?.('Could not unblock. Try again.'); }
                      }}
                    >Unblock</button>
                  </div>
                );
              })()}

              {/* Day header */}
              <div className="fcp-detail-header">
                <p className="fcp-detail-day-label">{selectedDayLabel}</p>
              </div>

              {deanBlockedDatesSet.has(selectedDate) && (
                <div style={{ margin: '0.75rem 1rem', padding: '0.7rem 0.85rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderLeft: `4px solid ${STATUS_COLOR_HEX.InstitutionClosed}`, borderRadius: 8, color: STATUS_COLOR_HEX.InstitutionClosed, fontSize: '0.84rem' }}>
                  <strong>Institution closed.</strong>{deanBlockedDatesMap[selectedDate] && <> — <em>{deanBlockedDatesMap[selectedDate]}</em></>}
                </div>
              )}

              {detailData.daySchedules.length === 0 && detailData.dayRequests.length === 0 ? (
                deanBlockedDatesSet.has(selectedDate) ? null : (
                  <div style={{ padding: '1.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    No events on this day.
                  </div>
                )
              ) : (
                <>
                  {detailData.daySchedules.length > 0
                    ? (() => {
                        const slotGroups = buildSlotGroups(detailData.daySchedules, detailData.dayRequests);
                        const matchedIds = new Set(slotGroups.flatMap(g => g.requests.map(r => r.id)));
                        const unmatched = detailData.dayRequests.filter(r => !matchedIds.has(r.id));
                        const followupReqs = unmatched.filter(r => r.isFollowup || r.status === 'Follow-up');
                        const otherUnmatched = unmatched.filter(r => !r.isFollowup && r.status !== 'Follow-up');
                        return (
                          <>
                            {slotGroups.map((group, gi) => (
                        <React.Fragment key={gi}>
                          <div className={`fcp-slot-row${selectedDayUnbookable ? ' fcp-slot-unbookable' : ''}`}>
                            <div className="fcp-slot-bar-row">
                              <div className="fcp-slot-bar" />
                              <div className="fcp-slot-info">
                                <div className="fcp-slot-time-label">{fmt12(group.schedule.start_time)} to {fmt12(group.schedule.end_time)}</div>
                                <div className="fcp-slot-meta-row">
                                  {group.schedule.max_slots != null && (
                                    <span>{group.requests.filter(r => ['Approved','Completed'].includes(r.status)).length} of {group.schedule.max_slots}</span>
                                  )}
                                  {group.schedule.room && <><span>·</span><MapPin size={9} /><span>{group.schedule.room}</span></>}
                                </div>
                                {selectedDayUnbookable && (
                                  <div className="fcp-slot-meta-row fcp-slot-unbookable-note">Not bookable on this date</div>
                                )}
                              </div>
                              {!selectedDayReadOnly && (
                                <div className="fcp-slot-actions">
                                  <button className="fcp-slot-icon-btn" title="Edit slot" onClick={() => startEditSlot(group.schedule)}><Pencil size={13} /></button>
                                  <button className="fcp-slot-icon-btn danger" title="Delete slot" onClick={() => setSlotToDelete(group.schedule)}><Trash2 size={13} /></button>
                                </div>
                              )}
                            </div>
                          </div>

                          {editingSlotId === group.schedule.id && editSlotForm && !selectedDayReadOnly && (
                            <div className="fcp-slot-edit">
                              <div className="fcp-slot-edit-row">
                                <div className="fcp-slot-edit-field">
                                  <label>Start time</label>
                                  <input type="time" value={editSlotForm.start_time} onChange={e => setEditSlotForm(f => ({ ...f, start_time: e.target.value }))} />
                                </div>
                                <div className="fcp-slot-edit-field">
                                  <label>End time</label>
                                  <input type="time" value={editSlotForm.end_time} onChange={e => setEditSlotForm(f => ({ ...f, end_time: e.target.value }))} />
                                </div>
                              </div>
                              <div className="fcp-slot-edit-row">
                                <div className="fcp-slot-edit-field">
                                  <label>Duration (min)</label>
                                  <select value={editSlotForm.duration} onChange={e => setEditSlotForm(f => ({ ...f, duration: e.target.value }))}>
                                    {[15,20,30,45,60].map(d => <option key={d} value={d}>{d} min</option>)}
                                  </select>
                                </div>
                                <div className="fcp-slot-edit-field">
                                  <label>Slots per time</label>
                                  <input type="number" min={1} max={20} value={editSlotForm.max_slots} onChange={e => setEditSlotForm(f => ({ ...f, max_slots: e.target.value }))} />
                                </div>
                              </div>
                              <DurationHint start={editSlotForm.start_time} end={editSlotForm.end_time} duration={editSlotForm.duration} />
                              <div className="fcp-slot-edit-field">
                                <label>Room</label>
                                <input type="text" placeholder="e.g. Room 510 or TBA" value={editSlotForm.room} onChange={e => setEditSlotForm(f => ({ ...f, room: e.target.value }))} />
                              </div>
                              <div className="fcp-slot-edit-footer">
                                <button className="fcp-slot-edit-cancel" onClick={cancelEditSlot} disabled={editSaving}>Cancel</button>
                                <button className="fcp-slot-edit-save" onClick={() => saveEditSlot(group.schedule.id)} disabled={editSaving || !editSlotForm.start_time || !editSlotForm.end_time}>
                                  <Check size={12} /> {editSaving ? 'Saving…' : 'Save'}
                                </button>
                              </div>
                            </div>
                          )}

                          {group.requests.map((r, ri) => {
                            const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
                            return (
                              <div key={r.id || ri} className="fcp-student-row">
                                <div className="fcp-student-avatar" style={r.avatarColor ? { background: r.avatarColor, color: '#fff' } : {}}>
                                  <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{getInitials(r.name || r.studentName)}</span>
                                </div>
                                <div className="fcp-student-info">
                                  <span className="fcp-student-name">{r.name || r.studentName || '—'}</span>
                                  <span className="fcp-appt-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{statusLabel(r.status)}</span>
                                </div>
                                <button className="fcp-view-btn" onClick={e => { e.stopPropagation(); onTabChange('Requests', getReqFilter(r.status), r.sourceId || r.id); }}>View</button>
                              </div>
                            );
                          })}
                        </React.Fragment>
                            ))}

                            {followupReqs.length > 0 && (
                              <div style={{ marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px dashed rgba(124, 58, 237, 0.35)' }}>
                                <div style={{ padding: '0 1rem 0.35rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#7C3AED' }}>
                                  Follow-up Consultations
                                </div>
                                {followupReqs.map((r, ri) => {
                                  const st = STATUS_STYLES['Follow-up'];
                                  return (
                                    <div key={r.id || ri} className="fcp-student-row" style={{ paddingLeft: '1rem', borderLeft: '3px solid #7C3AED', background: 'rgba(124, 58, 237, 0.04)' }}>
                                      <div className="fcp-student-avatar" style={r.avatarColor ? { background: r.avatarColor, color: '#fff' } : {}}>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{getInitials(r.name || r.studentName)}</span>
                                      </div>
                                      <div className="fcp-student-info">
                                        <span className="fcp-student-name">{r.name || r.studentName || '—'}</span>
                                        {r.subject && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.subject}</span>}
                                        <span className="fcp-appt-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>Follow-up</span>
                                      </div>
                                      <button className="fcp-view-btn" onClick={e => { e.stopPropagation(); onTabChange('Requests', getReqFilter(r.status), r.sourceId || r.id); }}>View</button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {otherUnmatched.length > 0 && (
                              <div style={{ marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px dashed var(--border-color, #e5e8f0)' }}>
                                <div style={{ padding: '0 1rem 0.35rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)' }}>
                                  Other Consultations
                                </div>
                                {otherUnmatched.map((r, ri) => {
                                  const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
                                  return (
                                    <div key={r.id || ri} className="fcp-student-row" style={{ paddingLeft: '1rem' }}>
                                      <div className="fcp-student-avatar" style={r.avatarColor ? { background: r.avatarColor, color: '#fff' } : {}}>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{getInitials(r.name || r.studentName)}</span>
                                      </div>
                                      <div className="fcp-student-info">
                                        <span className="fcp-student-name">{r.name || r.studentName || '—'}</span>
                                        <span className="fcp-appt-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{statusLabel(r.status)}</span>
                                      </div>
                                      <button className="fcp-view-btn" onClick={e => { e.stopPropagation(); onTabChange('Requests', getReqFilter(r.status), r.sourceId || r.id); }}>View</button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        );
                      })()
                    : detailData.dayRequests.map((r, idx) => {
                        const st = STATUS_STYLES[r.status] || STATUS_STYLES.Cancelled;
                        return (
                          <div key={r.id || idx} className="fcp-student-row" style={{ paddingLeft: '1rem' }}>
                            <div className="fcp-student-avatar" style={r.avatarColor ? { background: r.avatarColor, color: '#fff' } : {}}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{getInitials(r.name || r.studentName)}</span>
                            </div>
                            <div className="fcp-student-info">
                              <span className="fcp-student-name">{r.name || r.studentName || '—'}</span>
                              <span className="fcp-appt-badge" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{statusLabel(r.status)}</span>
                            </div>
                            <button className="fcp-view-btn" onClick={e => { e.stopPropagation(); onTabChange('Requests', getReqFilter(r.status), r.sourceId || r.id); }}>View</button>
                          </div>
                        );
                      })
                  }
                </>
              )}

              {/* Add one-time slot — only for today or future dates */}
              {selectedDate && selectedDate < todayStr ? (
                <div style={{ padding: '0.75rem 1rem', fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic', borderTop: '1px solid var(--border-color, #e5e8f0)', marginTop: '0.25rem' }}>
                  This date has already passed.
                </div>
              ) : showAddSlotForm && !selectedDayUnbookable ? (
                <div className="fcp-slot-edit" style={{ margin: '0.75rem 0.9rem 0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                    New slot for {selectedDayLabel}
                  </div>
                  <div className="fcp-slot-edit-row">
                    <div className="fcp-slot-edit-field">
                      <label>Start time</label>
                      <input type="time" value={addSlotForm.start_time} onChange={e => setAddSlotForm(f => ({ ...f, start_time: e.target.value }))} />
                    </div>
                    <div className="fcp-slot-edit-field">
                      <label>End time</label>
                      <input type="time" value={addSlotForm.end_time} onChange={e => setAddSlotForm(f => ({ ...f, end_time: e.target.value }))} />
                    </div>
                  </div>
                  <div className="fcp-slot-edit-row">
                    <div className="fcp-slot-edit-field">
                      <label>Duration (min)</label>
                      <select value={addSlotForm.duration} onChange={e => setAddSlotForm(f => ({ ...f, duration: e.target.value }))}>
                        {[15,20,30,45,60].map(d => <option key={d} value={d}>{d} min</option>)}
                      </select>
                    </div>
                    <div className="fcp-slot-edit-field">
                      <label>Slots</label>
                      <input type="number" min={1} max={20} value={addSlotForm.max_slots} onChange={e => setAddSlotForm(f => ({ ...f, max_slots: e.target.value }))} />
                    </div>
                  </div>
                  <DurationHint start={addSlotForm.start_time} end={addSlotForm.end_time} duration={addSlotForm.duration} />
                  <div className="fcp-slot-edit-field">
                    <label>Room</label>
                    <input type="text" placeholder="e.g. Room 510 or TBA" value={addSlotForm.room} onChange={e => setAddSlotForm(f => ({ ...f, room: e.target.value }))} />
                  </div>
                  <div className="fcp-slot-edit-footer">
                    <button className="fcp-slot-edit-cancel" onClick={() => setShowAddSlotForm(false)} disabled={addSlotSaving}>Cancel</button>
                    <button className="fcp-slot-edit-save" onClick={handleAddSlot} disabled={addSlotSaving || !addSlotForm.start_time || !addSlotForm.end_time}>
                      <Check size={12} /> {addSlotSaving ? 'Saving…' : 'Save slot'}
                    </button>
                  </div>
                </div>
              ) : null}

              {selectedDate && selectedDate >= todayStr && !isPC && !isDean && !selectedDayUnbookable && (
                <div className="fcp-detail-actions">
                  <button
                    className="fcp-block-btn"
                    onClick={() => { if (selectedDate) { setBdFrom(selectedDate); setBdTo(selectedDate); } setBdReason(''); setModal('block'); }}
                  >
                    <Ban size={13} /> Block this date
                  </button>
                  {!isDean && !showAddSlotForm && (
                    <button className="fcp-add-slot-btn" onClick={() => setShowAddSlotForm(true)}>
                      <Plus size={13} /> Add slot
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="fcp-no-day">
              <CalendarDays size={28} strokeWidth={1.5} style={{ opacity: 0.25 }} />
              <span>Select a day to see details</span>
            </div>
          )}

          {isDean && (
            <div className="sc-section fcp-blocked-section">
              <div className="sc-section-title">Block Institution Dates</div>
              <div className="fcp-close-mode" role="group" aria-label="Closure type">
                <button type="button" className={`fcp-close-mode-btn${closeMode === 'single' ? ' active' : ''}`} aria-pressed={closeMode === 'single'} onClick={() => setCloseMode('single')}>Single date</button>
                <button type="button" className={`fcp-close-mode-btn${closeMode === 'range' ? ' active' : ''}`} aria-pressed={closeMode === 'range'} onClick={() => setCloseMode('range')}>Date range</button>
              </div>
              {closeMode === 'single' ? (
                <div className="fcp-blocked-form">
                  <input
                    type="date"
                    aria-label="Closure date"
                    value={newBlockDate}
                    min={todayStr}
                    onChange={e => setNewBlockDate(e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label="Closure reason"
                    placeholder="Reason (e.g. Foundation Day)"
                    value={newBlockReason}
                    onChange={e => setNewBlockReason(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAddDeanBlock()}
                  />
                  <button className="fcp-blocked-add-btn" onClick={handleAddDeanBlock} disabled={submittingBlock}>
                    {submittingBlock ? 'Adding…' : 'Add'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="fcp-blocked-form">
                    <input
                      type="date"
                      aria-label="Closure range start"
                      value={rangeFrom}
                      min={todayStr}
                      onChange={e => { setRangeFrom(e.target.value); if (e.target.value > rangeTo) setRangeTo(e.target.value); }}
                    />
                    <input
                      type="date"
                      aria-label="Closure range end"
                      value={rangeTo}
                      min={rangeFrom || todayStr}
                      onChange={e => setRangeTo(e.target.value)}
                    />
                    <input
                      type="text"
                      aria-label="Closure reason"
                      placeholder="Reason (e.g. Foundation Week)"
                      value={newBlockReason}
                      onChange={e => setNewBlockReason(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleReviewRange()}
                    />
                    <button className="fcp-blocked-add-btn" onClick={handleReviewRange} disabled={rangeSubmitting}>
                      Review range
                    </button>
                  </div>
                  <p className="fcp-close-range-note">Up to {DEAN_CLOSE_RANGE_MAX_DAYS} days per range. Past dates and dates already closed are skipped.</p>
                </>
              )}
            </div>
          )}

          {isDean && selectedDate && deanBlockedDatesSet.has(selectedDate) && (() => {
            const bd = deanBlockedList.find(d => d.date === selectedDate);
            if (!bd) return null;
            return (
              <div className="sc-section">
                <div className="sc-section-title">Institution Closure</div>
                <div className="fcp-blocked-item">
                  <span className="fcp-blocked-item-date">{formatDate(bd.date)}</span>
                  <span className="fcp-blocked-item-reason">{bd.reason}</span>
                  <button className="fcp-blocked-del-btn" onClick={() => handleRemoveDeanBlock(bd.id)} title="Remove blocked date">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })()}

        </div>
      </div>
    </div>

    {slotToDelete && (() => {
      const s = slotToDelete;
      const activeBookings = rawRequests.filter(r => r.schedule_id === s.id && ACTIVE_REQUEST_STATUSES.includes(r.status) && (!r.date || r.date >= todayStr)).length;
      const timeLabel = `${fmt12(s.start_time)}–${fmt12(s.end_time)}`;
      return (
        <div className="fcp-modal-overlay" style={{ zIndex: 2100 }} onClick={() => !deletingSlot && setSlotToDelete(null)}>
          <div className="fcp-modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
            <div className="fcp-modal-header">
              <p className="fcp-modal-title" style={{ color: '#b91c1c' }}>Delete this slot?</p>
              <button className="fcp-modal-close" onClick={() => setSlotToDelete(null)} disabled={deletingSlot} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="fcp-modal-body">
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                {s.schedule_type === 'one-time'
                  ? <>This removes the <strong>{timeLabel}</strong> slot on <strong>{formatDate(s.specific_date)}</strong>.</>
                  : <>This removes the <strong>{s.day} {timeLabel}</strong> slot <strong>every week</strong>, not just this date.</>}
              </p>
              {activeBookings > 0 && (
                <p aria-live="polite" style={{ margin: '0.75rem 0 0', padding: '0.55rem 0.75rem', borderLeft: '3px solid #dc2626', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <strong>{activeBookings} active booking{activeBookings === 1 ? '' : 's'}</strong> use this slot. Cancel or decline {activeBookings === 1 ? 'it' : 'them'} in Requests first.
                </p>
              )}
            </div>
            <div className="fcp-modal-footer">
              <button className="fcp-modal-btn-cancel" onClick={() => setSlotToDelete(null)} disabled={deletingSlot}>Cancel</button>
              <button className="fcp-modal-btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={activeBookings > 0 || deletingSlot}
                onClick={async () => {
                  setDeletingSlot(true);
                  const ok = await handleDeleteSchedule(s.id);
                  setDeletingSlot(false);
                  if (ok) setSlotToDelete(null);
                }}>
                {deletingSlot ? 'Deleting…' : 'Delete slot'}
              </button>
            </div>
          </div>
        </div>
      );
    })()}

    {confirmBlock && (
      <div className="fcp-modal-overlay" onClick={() => !submittingBlock && setConfirmBlock(false)}>
        <div className="fcp-modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
          <div className="fcp-modal-header">
            <p className="fcp-modal-title" style={{ color: '#b91c1c' }}>Close this date?</p>
            <button className="fcp-modal-close" onClick={() => setConfirmBlock(false)} disabled={submittingBlock} aria-label="Close"><X size={18} /></button>
          </div>
          <div className="fcp-modal-body">
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
              <strong>{formatDate(newBlockDate)}</strong> will be closed for the whole institution{newBlockReason.trim() && <> ({newBlockReason.trim()})</>}.
            </p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Students will not be able to book this date. Are you sure?
            </p>
            <p aria-live="polite" style={{ margin: '0.75rem 0 0', padding: '0.55rem 0.75rem', borderLeft: `3px solid ${typeof closeBookingCount === 'number' && closeBookingCount > 0 ? '#dc2626' : 'var(--border-color)'}`, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {closeBookingCount === null
                ? 'Checking existing bookings…'
                : closeBookingCount === 'error'
                  ? "Couldn't check existing bookings. Any bookings on this date will still be cancelled if you continue."
                  : closeBookingCount > 0
                    ? <><strong>{closeBookingCount} existing booking{closeBookingCount === 1 ? '' : 's'}</strong> on this date will be cancelled, and the affected students and faculty will be notified. Reopening the date later does not restore them.</>
                    : 'There are no bookings on this date.'}
            </p>
          </div>
          <div className="fcp-modal-footer">
            <button className="fcp-modal-btn-cancel" onClick={() => setConfirmBlock(false)} disabled={submittingBlock}>Cancel</button>
            <button className="fcp-modal-btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={confirmAddDeanBlock} disabled={submittingBlock || closeBookingCount === null}>
              {submittingBlock ? 'Closing…' : closeBookingCount === null ? 'Checking…' : 'Yes, close date'}
            </button>
          </div>
        </div>
      </div>
    )}

    {rangePlan && (() => {
      const checking = rangePlan.done < rangePlan.dates.length;
      const first = formatDate(rangePlan.dates[0]);
      const last = formatDate(rangePlan.dates[rangePlan.dates.length - 1]);
      const span = rangePlan.dates.length === 1 ? first : `${first} to ${last}`;
      const n = rangePlan.dates.length;
      return (
        <div className="fcp-modal-overlay" onClick={() => !rangeSubmitting && cancelRangePlan()}>
          <div className="fcp-modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div className="fcp-modal-header">
              <p className="fcp-modal-title" style={{ color: '#b91c1c' }}>Close this date range?</p>
              <button className="fcp-modal-close" onClick={cancelRangePlan} disabled={rangeSubmitting} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="fcp-modal-body">
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                <strong>{n} date{n === 1 ? '' : 's'}</strong> ({span}) will be closed for the whole institution ({rangePlan.reason}).
              </p>
              {rangePlan.alreadyClosed > 0 && (
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {rangePlan.alreadyClosed} already-closed date{rangePlan.alreadyClosed === 1 ? '' : 's'} in this range will be skipped.
                </p>
              )}
              <p aria-live="polite" style={{ margin: 0, padding: '0.55rem 0.75rem', borderLeft: `3px solid ${!checking && rangePlan.bookings > 0 ? '#dc2626' : 'var(--border-color)'}`, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {checking
                  ? `Checking existing bookings… (${rangePlan.done} of ${n})`
                  : rangePlan.bookings > 0
                    ? <><strong>{rangePlan.bookings} existing booking{rangePlan.bookings === 1 ? '' : 's'}</strong> in this range will be cancelled, and the affected students and faculty will be notified. Reopening the dates later does not restore them.</>
                    : 'There are no bookings in this range.'}
                {!checking && rangePlan.unknown > 0 && ` Couldn't check ${rangePlan.unknown} date${rangePlan.unknown === 1 ? '' : 's'}; any bookings on ${rangePlan.unknown === 1 ? 'it' : 'them'} will still be cancelled if you continue.`}
              </p>
            </div>
            <div className="fcp-modal-footer">
              <button className="fcp-modal-btn-cancel" onClick={cancelRangePlan} disabled={rangeSubmitting}>Cancel</button>
              <button className="fcp-modal-btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={confirmCloseRange} disabled={rangeSubmitting || checking}>
                {rangeSubmitting ? 'Closing…' : checking ? 'Checking…' : `Yes, close ${n} date${n === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      );
    })()}

    {/* ══════════════════════════════════════
        WEEKLY HOURS MODAL
    ══════════════════════════════════════ */}
    {modal === 'weekly' && (
      <div className="fcp-modal-overlay" onClick={() => setModal(null)}>
        <div className="fcp-modal" onClick={e => e.stopPropagation()}>
          <div className="fcp-modal-header">
            <div>
              <p className="fcp-modal-title">Weekly Hours</p>
              <p className="fcp-modal-sub">Your recurring consultation schedule</p>
            </div>
            <button className="fcp-modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button>
          </div>
          <hr className="fcp-modal-divider" style={{ margin: '1rem 0 0' }} />
          <div className="fcp-modal-body">
            {Object.keys(recurringByDay).length === 0 && !showAddForm ? (
              <div className="fcp-wh-empty">No recurring hours set yet.</div>
            ) : (
              Object.entries(recurringByDay).map(([day, slots]) =>
                slots.map((s, si) => (
                  <div key={s.id || si} className="fcp-wh-day-row">
                    <div style={{ flex: 1 }}>
                      <div className="fcp-wh-day-name">{day}</div>
                      <div className="fcp-wh-day-info">
                        {fmt12(s.start_time)} to {fmt12(s.end_time)}
                        {s.duration  ? ` · ${s.duration} min`      : ''}
                        {s.max_slots ? ` · ${s.max_slots} per slot` : ''}
                        {s.room      ? ` · ${s.room}`               : ' · Room TBA'}
                      </div>
                    </div>
                    <button className="fcp-wh-icon-btn danger" title="Delete" onClick={() => setSlotToDelete(s)}><Trash2 size={15} /></button>
                  </div>
                ))
              )
            )}
            {showAddForm && (
              <div className="fcp-wh-form">
                <div>
                  <label className="fcp-wh-label">Day</label>
                  <select className="fcp-wh-select" value={whForm.day} onChange={e => setWhForm(f => ({ ...f, day: e.target.value }))}>
                    {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="fcp-wh-form-row">
                  <div className="fcp-wh-form-field">
                    <label className="fcp-wh-label">Start time</label>
                    <input className="fcp-wh-input" type="time" value={whForm.start_time} onChange={e => setWhForm(f => ({ ...f, start_time: e.target.value }))} />
                  </div>
                  <div className="fcp-wh-form-field">
                    <label className="fcp-wh-label">End time</label>
                    <input className="fcp-wh-input" type="time" value={whForm.end_time} onChange={e => setWhForm(f => ({ ...f, end_time: e.target.value }))} />
                  </div>
                </div>
                <div className="fcp-wh-form-row">
                  <div className="fcp-wh-form-field">
                    <label className="fcp-wh-label">Duration (min)</label>
                    <select className="fcp-wh-select" value={whForm.duration} onChange={e => setWhForm(f => ({ ...f, duration: e.target.value }))}>
                      {[15,20,30,45,60].map(d => <option key={d} value={d}>{d} min</option>)}
                    </select>
                  </div>
                  <div className="fcp-wh-form-field">
                    <label className="fcp-wh-label">Slots per time</label>
                    <input className="fcp-wh-input" type="number" min={1} max={20} value={whForm.max_slots} onChange={e => setWhForm(f => ({ ...f, max_slots: e.target.value }))} />
                  </div>
                </div>
                <DurationHint start={whForm.start_time} end={whForm.end_time} duration={whForm.duration} />
                <div>
                  <label className="fcp-wh-label">Room (optional)</label>
                  <input className="fcp-wh-input" type="text" placeholder="e.g. Room 510" value={whForm.room} onChange={e => setWhForm(f => ({ ...f, room: e.target.value }))} />
                </div>
                <button className="fcp-wh-add-btn" onClick={handleAddHours} disabled={whSaving || !whForm.start_time || !whForm.end_time}>
                  {whSaving ? 'Saving…' : <><Plus size={13} /> Save hours</>}
                </button>
              </div>
            )}
            {!showAddForm && (
              <button className="fcp-wh-show-form-btn" onClick={() => setShowAddForm(true)}><Plus size={13} /> Add hours</button>
            )}
          </div>
          <div className="fcp-modal-footer">
            <button className="fcp-modal-btn-cancel" onClick={() => setModal(null)}>Close</button>
          </div>
        </div>
      </div>
    )}

    {/* ══════════════════════════════════════
        BLOCK DATES & OUT OF OFFICE MODAL
    ══════════════════════════════════════ */}
    {modal === 'block' && (
      <div className="fcp-modal-overlay" onClick={() => setModal(null)}>
        <div className="fcp-modal" onClick={e => e.stopPropagation()}>
          <div className="fcp-modal-header">
            <div>
              <p className="fcp-modal-title">Block dates</p>
              <p className="fcp-modal-sub">Students won&apos;t be able to book these dates.</p>
            </div>
            <button className="fcp-modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button>
          </div>
          <hr className="fcp-modal-divider" style={{ margin: '1rem 0 0' }} />
          <div className="fcp-modal-body">
            <div className="fcp-bd-row">
              <div className="fcp-bd-field">
                <label className="fcp-bd-label">From</label>
                <input className="fcp-bd-input" type="date" value={bdFrom} onChange={e => { setBdFrom(e.target.value); if (e.target.value > bdTo) setBdTo(e.target.value); }} />
              </div>
              <div className="fcp-bd-field">
                <label className="fcp-bd-label">To</label>
                <input className="fcp-bd-input" type="date" value={bdTo} min={bdFrom} onChange={e => setBdTo(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="fcp-bd-label" style={{ marginTop: '0.85rem', display: 'block' }}>Reason (Optional)</label>
              <select className="fcp-bd-select" value={bdReason} onChange={e => setBdReason(e.target.value)}>
                <option value="">Select a reason</option>
                <option value="Out of office">Out of office (cancels bookings &amp; updates status)</option>
                <option value="Holiday">Holiday</option>
                <option value="Personal">Personal</option>
                <option value="Conference / Event">Conference / Event</option>
                <option value="Other">Other</option>
              </select>
            </div>
            {bdReason === 'Out of office' && (
              <div className="fcp-bd-info warning" style={{ marginTop: '0.6rem' }}>
                Out of office cancels active Pending/Approved bookings in this range, notifies students, and sets your live status if active today.
              </div>
            )}
            {bdFrom && bdTo && (
              <div className={`fcp-bd-info${bdRequestsInRange.length > 0 ? ' warning' : ''}`}>
                {bdRequestsInRange.length > 0 ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <TriangleAlert size={14} aria-hidden="true" />
                    {`${bdRequestsInRange.length} active booking${bdRequestsInRange.length > 1 ? 's' : ''} fall in this range.`}
                  </span>
                ) : 'No bookings fall in this range.'}
              </div>
            )}
            {blockedDates.length > 0 && (
              <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-color, #e5e8f0)' }}>
                <div className="fcp-bd-label" style={{ marginBottom: '0.45rem' }}>Active blocked / Out of office dates</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: 160, overflowY: 'auto' }}>
                  {blockedDates.map(b => (
                    <div key={b.id} className="fcp-blocked-item">
                      <span className="fcp-blocked-item-date">{b.from === b.to ? formatDate(b.from) : `${formatDate(b.from)} – ${formatDate(b.to)}`}</span>
                      <span className="fcp-blocked-item-reason">{b.reason || 'Blocked'}</span>
                      <button
                        type="button"
                        className="fcp-blocked-del-btn"
                        title="Unblock"
                        onClick={async () => {
                          const ok = await deleteBlockedDate(b.id);
                          if (ok) {
                            setBlockedDates(prev => prev.filter(item => item.id !== b.id));
                            if (b.reason === 'Out of office' && user?.id) {
                              const restored = await restoreStatusIfNoActiveOoo(user.id);
                              if (restored) onStatusUpdated?.('Available');
                            }
                            toast?.success?.('Date unblocked');
                          } else {
                            toast?.error?.('Could not unblock. Try again.');
                          }
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="fcp-modal-footer">
            <button className="fcp-modal-btn-cancel" onClick={() => setModal(null)}>Cancel</button>
            <button
              className="fcp-modal-btn-primary"
              disabled={bdSaving || !bdFrom || !bdTo}
              onClick={async () => {
                if (!user) return;
                setBdSaving(true);
                let row = null;
                if (bdReason === 'Out of office') {
                  // Use setOutOfOffice so existing bookings are cancelled and students notified
                  const result = await setOutOfOffice(user.id, bdFrom, bdTo, facultyDisplayName || 'Faculty');
                  row = result?.block || null;
                  if (row) {
                    if (result.statusUpdated) onStatusUpdated?.('Out of office');
                    const n = result.cancelledCount || 0;
                    toast?.success?.(
                      n > 0
                        ? `Out of office set. ${n} appointment${n !== 1 ? 's' : ''} cancelled and students notified.`
                        : `Out of office set for ${bdFrom === bdTo ? bdFrom : `${bdFrom} to ${bdTo}`}.`
                    );
                  }
                } else {
                  row = await createBlockedDate({ faculty_id: user.id, from_date: bdFrom, to_date: bdTo, reason: bdReason || '' });
                  if (row) toast?.success?.(bdFrom === bdTo ? `${bdFrom} blocked` : `${bdFrom} to ${bdTo} blocked`);
                }
                setBdSaving(false);
                if (row) {
                  setBlockedDates(prev => [...prev, normBlock(row)]);
                  setModal(null); setBdReason('');
                } else {
                  toast?.error?.('Could not save block. Check your database connection.');
                }
              }}
            >
              {bdSaving ? 'Saving…' : bdReason === 'Out of office' ? 'Set Out of office' : 'Block dates'}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default FacultyCalendarPage;
