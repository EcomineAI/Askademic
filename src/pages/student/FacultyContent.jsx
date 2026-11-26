import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle, WifiOff, Search, Users, Clock, XCircle, LayoutList, LayoutGrid, Columns, Check, X } from 'lucide-react';
import { getInitials, todayLocal, formatDate, formatTimeRange } from '../../utils/dateUtils';
import { useAuth } from '../../hooks/useAuth';
import { getAllFaculty, getSchedulesForFaculty, submitRequest, checkActiveRequest, checkActiveRequestForSlot, getActiveRequestCount, isDateBlocked, getBlockedDates, isDeanBlockedDate, getDeanBlockedDates } from '../../supabase/api';
import { subscribeToFacultyStatus, subscribeToAllSchedules, subscribeToFacultyProfiles, subscribeToRejections } from '../../supabase/realtime';
import { FacultyCardSkeleton, Bone, toast } from '../../supabase/ux';
import { MAX_ACTIVE_REQUESTS, STATUS_COLOR_HEX, AVAILABILITY_COLORS } from '../../utils/constants';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';

const facultyStyles = `
.faculty-header {
  background: var(--card-bg, #fff);
  border: 1px solid var(--card-border, #e5e8f0);
  border-radius: 16px;
  padding: 1rem 1.4rem;
  margin-bottom: 1.2rem;
  box-shadow: 0 2px 12px rgba(46,74,135,0.08), 0 1px 3px rgba(0,0,0,0.05);
}

.faculty-header p.subtitle {
  color: var(--text-muted);
  font-size: 0.85rem;
  margin: 0;
}

.search-box-faculty {
  position: relative;
  margin-bottom: 1.2rem;
}

.search-icon-faculty {
  position: absolute;
  left: 1rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-box-faculty input {
  width: 100%;
  padding: 0.65rem 1rem 0.65rem 2.6rem;
  background: var(--card-bg, #fff);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  color: var(--text-primary);
  font-size: 0.85rem;
  outline: none;
  transition: border-color 0.2s;
  box-sizing: border-box;
  box-shadow: var(--shadow);
}

.search-box-faculty input:focus {
  border-color: var(--accent, #2e4a87);
}

.faculty-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.85rem;
}

/* ── Layout modes ── */
.faculty-grid.mode-list    { grid-template-columns: 1fr; gap: 0.6rem; }
.faculty-grid.mode-grid    { grid-template-columns: repeat(2, 1fr); gap: 0.85rem; }
.faculty-grid.mode-compact { grid-template-columns: repeat(4, 1fr); gap: 0.6rem; }

/* List mode — ticket layout, no extra card padding */
.faculty-grid.mode-list .faculty-card { padding: 0; }
.faculty-grid.mode-list .faculty-ticket-stub { width: 90px; padding: 1.1rem 0; }
.faculty-grid.mode-list .faculty-ticket-sep::before,
.faculty-grid.mode-list .faculty-ticket-sep::after { display: none; }
.faculty-grid.mode-list .faculty-avatar { width: 58px; height: 58px; font-size: 1.3rem; }
.faculty-grid.mode-list .faculty-name  { font-size: 1rem; }
.faculty-grid.mode-list .faculty-dept  { font-size: 0.78rem; }

/* Compact mode — vertical card, hide sep (collapses in column layout) */
.faculty-grid.mode-compact .faculty-card {
  flex-direction: column; align-items: stretch;
  text-align: center; padding: 0; gap: 0;
}
.faculty-grid.mode-compact .faculty-ticket-sep { display: none; }
.faculty-grid.mode-compact .faculty-ticket-stub {
  width: 100%; flex-direction: row; justify-content: center;
  padding: 0.9rem 0 0.7rem; gap: 0.5rem;
  border-radius: 0;
}
.faculty-grid.mode-compact .faculty-ticket-main {
  align-items: center; padding: 0.4rem 0.6rem 0.8rem;
}
.faculty-grid.mode-compact .faculty-avatar { width: 46px; height: 46px; font-size: 1rem; }
.faculty-grid.mode-compact .faculty-name   { font-size: 0.76rem; white-space: normal; text-align: center; }
.faculty-grid.mode-compact .faculty-dept   { font-size: 0.65rem; }
.faculty-grid.mode-compact .faculty-next-slot { display: none; }
.faculty-grid.mode-compact .request-btn { width: 100%; padding: 0.4rem 0.5rem; font-size: 0.73rem; }

/* Layout toggle row */
.fc-layout-bar {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 0.85rem;
}
.fc-layout-count { font-size: 0.78rem; color: var(--text-muted); font-weight: 500; }
.fc-layout-btns {
  display: flex; gap: 0.25rem;
  background: var(--bg-primary, #f0f2f8);
  padding: 3px; border-radius: 9px;
  border: 1px solid var(--border-color);
}
.fc-layout-btn {
  display: flex; align-items: center; justify-content: center;
  width: 30px; height: 27px; border: none; border-radius: 6px;
  cursor: pointer; transition: all 0.15s;
  background: transparent; color: var(--text-muted);
}
.fc-layout-btn:hover  { color: var(--text-primary); }
.fc-layout-btn.active { background: #1a2d5a; color: #fff; }

@media (max-width: 600px) {
  .fc-layout-btn-grid-only { display: none; }
}

@media (pointer: coarse) {
  .fc-layout-btn { min-width: 44px; min-height: 44px; }
  .fc-layout-btns { gap: 0.5rem; }
  .request-btn, .bk-time-chip, .bk-slot-btn, .bk-submit-btn, .bk-cancel-btn, .bk-dropdown-trigger, .bk-dropdown-item { min-height: 44px; }
  .bk-time-chips { gap: 0.5rem; }
}

@media (max-width: 600px) {
  .faculty-grid.mode-compact { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 768px) {
  .faculty-header { border-radius: 12px; padding: 0.6rem 0.9rem; margin-bottom: 0.75rem; }
  .faculty-header p.subtitle { font-size: 0.7rem; }
  .search-box-faculty { margin-bottom: 0.75rem; }
  .search-icon-faculty { left: 0.75rem; }
  .search-box-faculty input { padding: 0.45rem 0.75rem 0.45rem 2.1rem; font-size: 0.75rem; border-radius: 8px; }
  .fc-layout-bar { margin-bottom: 0.5rem; }
  .fc-layout-count { font-size: 0.68rem; }
  .fc-layout-btns { padding: 2px; border-radius: 7px; }
  .fc-layout-btn { width: 26px; height: 22px; border-radius: 5px; }
  .faculty-grid.mode-list { gap: 0.4rem; }
  .faculty-ticket-stub { width: 68px; padding: 0.7rem 0; gap: 0.3rem; }
  .faculty-ticket-main { padding: 0.6rem 0.75rem; gap: 0.22rem; }
  .faculty-avatar { width: 42px; height: 42px; }
  .faculty-name { font-size: 0.78rem; margin-bottom: 0.05rem; }
  .faculty-dept, .faculty-grid.mode-compact .faculty-dept { font-size: 0.75rem; margin-bottom: 0.2rem; }
  .faculty-next-slot { font-size: 0.75rem; gap: 0.25rem; }
  .faculty-status-row { font-size: 0.75rem; gap: 0.25rem; margin-bottom: 0.1rem; }
  .faculty-status-dot { width: 6px; height: 6px; }
  .request-btn, .faculty-grid.mode-compact .request-btn { padding: 0.28rem 0.75rem; font-size: 0.75rem; border-radius: 7px; }
  .faculty-grid.mode-list .faculty-ticket-stub { width: 72px; padding: 0.75rem 0; }
  .faculty-grid.mode-list .faculty-avatar { width: 44px; height: 44px; font-size: 1rem; }
  .faculty-grid.mode-list .faculty-name { font-size: 0.82rem; }
}

/* ── Ticket-shaped faculty card ── */
.faculty-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--border-color, #e5e8f0);
  border-radius: 14px;
  display: flex;
  align-items: stretch;
  overflow: hidden;
  box-shadow: var(--shadow, 0 1px 6px rgba(0,0,0,0.06));
  transition: box-shadow 0.15s, border-color 0.15s;
  position: relative;
}
.faculty-card:hover {
  box-shadow: 0 4px 18px rgba(0,0,0,0.1);
  border-color: var(--accent, #2e4a87);
}

/* Stub (left section) */
.faculty-ticket-stub {
  width: 82px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 1rem 0;
  background: var(--accent-light, #eef1fa);
}

/* Dashed separator with semicircle notches */
.faculty-ticket-sep {
  width: 1px;
  flex-shrink: 0;
  background: none;
  border-left: 2px dashed var(--border-color, #c7d2fe);
  position: relative;
}
.faculty-ticket-sep::before,
.faculty-ticket-sep::after {
  content: '';
  position: absolute;
  left: 50%; transform: translateX(-50%);
  width: 18px; height: 18px;
  border-radius: 50%;
  background: var(--bg, #f0f2f8);
  border: 1px solid var(--border-color, #e5e8f0);
  z-index: 2;
}
.faculty-ticket-sep::before { top: -9px; }
.faculty-ticket-sep::after  { bottom: -9px; }

/* Main content (right section) */
.faculty-ticket-main {
  flex: 1;
  min-width: 0;
  padding: 0.85rem 1rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35rem;
}

.faculty-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  background: #2e4a87;
}

.faculty-avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.faculty-info {
  flex: 1;
  min-width: 0;
}

.faculty-name {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 0.1rem 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.faculty-dept {
  font-size: 0.72rem;
  color: var(--text-muted);
  margin: 0 0 0.35rem 0;
  font-weight: 500;
}

.faculty-next-slot {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.7rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.faculty-next-slot svg {
  flex-shrink: 0;
  color: var(--text-muted);
}

.faculty-status-row {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.7rem;
  font-weight: 600;
  margin-bottom: 0.2rem;
}

.faculty-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.request-btn {
  padding: 0.4rem 1rem;
  border: none;
  border-radius: 8px;
  background: var(--accent, #2e4a87);
  color: #fff;
  font-weight: 700;
  font-size: 0.78rem;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.1s;
  flex-shrink: 0;
  font-family: inherit;
  white-space: nowrap;
}

.request-btn:hover {
  opacity: 0.88;
  transform: translateY(-1px);
}

.request-btn:disabled {
  background: var(--border-color);
  color: var(--text-muted);
  cursor: not-allowed;
  transform: none;
  opacity: 1;
}

/* ── Booking Modal ── */
.bk-modal {
  background: var(--card-bg, #fff);
  border-radius: 16px;
  width: 90%;
  max-width: 560px;
  max-height: 85vh;
  max-height: 85dvh;
  overflow-y: auto;
  position: relative;
  box-shadow: 0 20px 60px rgba(0,0,0,0.25);
  animation: scPopIn 0.18s ease;
}

.bk-modal-header {
  background: #1a2d5a;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-align: center;
  padding: 1.1rem 2.5rem;
  border-radius: 16px 16px 0 0;
}

.bk-modal-body {
  padding: 1.4rem 1.6rem 1.8rem;
}

.bk-date-label {
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  margin-bottom: 0.8rem;
  text-transform: uppercase;
}

.bk-date-strip {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.2rem;
  overflow-x: auto;
  scrollbar-width: none;
}
.bk-date-strip::-webkit-scrollbar { display: none; }

.bk-date-cell {
  flex: 1;
  min-width: 62px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 0.6rem 0.4rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s;
}
.bk-date-cell:hover { border-color: #3d5fa8; background: #eef2fb; }
.bk-date-cell.selected {
  background: #1a2d5a;
  border-color: #1a2d5a;
  color: #fff;
  font-weight: 800;
}
.bk-date-cell.selected .bk-date-cell-day,
.bk-date-cell.selected .bk-date-cell-num,
.bk-date-cell.selected .bk-date-cell-sub { font-weight: 800 !important; }
.bk-date-cell.no-hours { opacity: 0.55; }

.bk-date-cell-day {
  font-size: 0.75rem;
  font-weight: 600;
  color: inherit;
  opacity: 0.7;
}
.bk-date-cell.selected .bk-date-cell-day { opacity: 0.85; }

.bk-date-cell-num {
  font-size: 1.1rem;
  font-weight: 800;
  color: inherit;
  line-height: 1;
}

.bk-date-cell-sub {
  font-size: 0.75rem;
  font-weight: 700;
  color: inherit;
  opacity: 0.7;
}
.bk-date-cell.selected .bk-date-cell-sub { opacity: 0.85; }

.bk-day-label {
  font-size: 0.82rem;
  font-weight: 700;
  color: #1a2d5a;
  margin-bottom: 0.8rem;
}

.bk-empty {
  font-size: 0.82rem;
  color: var(--text-muted);
  padding: 0.5rem 0;
}

.bk-slot-row {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  background: var(--bg-primary, #f0f2f8);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 0.75rem 1rem;
  margin-bottom: 0.6rem;
  transition: border-color 0.15s;
}
.bk-slot-row:hover { border-color: #1a2d5a; }
.bk-slot-row.full { opacity: 0.55; }
.bk-slot-row:last-child { margin-bottom: 0; }

.bk-slot-info { flex: 1; min-width: 0; }
.bk-slot-time { font-size: 0.88rem; font-weight: 700; color: var(--text-primary); }
.bk-slot-meta { font-size: 0.7rem; color: var(--text-muted); margin-top: 2px; display: flex; gap: 0.4rem; flex-wrap: wrap; }
.bk-slot-tag { background: var(--accent-light); color: #1a2d5a; font-size: 0.6rem; font-weight: 700; padding: 1px 6px; border-radius: 5px; }
.bk-slot-notes { font-size: 0.7rem; color: var(--text-muted); font-style: italic; margin-top: 3px; }

.bk-slot-cap { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; min-width: 60px; }
.bk-slot-cap-text { font-size: 0.7rem; font-weight: 700; color: var(--text-secondary); }
.bk-cap-bar { width: 60px; height: 4px; border-radius: 4px; background: var(--border-color); overflow: hidden; }
.bk-cap-fill { height: 100%; border-radius: 4px; transition: width 0.3s; }

.bk-slot-btn {
  padding: 0.45rem 1rem;
  border: none;
  border-radius: 8px;
  background: #1a2d5a;
  color: #fff;
  font-weight: 700;
  font-size: 0.78rem;
  cursor: pointer;
  font-family: inherit;
  white-space: nowrap;
  transition: opacity 0.15s;
  flex-shrink: 0;
}
.bk-slot-btn:hover { opacity: 0.85; }
.bk-slot-btn:disabled { background: var(--border-color); color: var(--text-muted); cursor: not-allowed; }

.bk-close-btn {
  position: absolute;
  top: 0.75rem;
  right: 1rem;
  background: none;
  border: none;
  color: rgba(255,255,255,0.7);
  font-size: 1.1rem;
  cursor: pointer;
  line-height: 1;
  padding: 0;
}
.bk-close-btn:hover { color: #fff; }
@media (pointer: coarse) {
  .bk-close-btn { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; top: 0.4rem; right: 0.5rem; }
}

.bk-day-sub {
  font-size: 0.75rem;
  color: #1a2d5a;
  font-weight: 600;
  margin-top: -0.5rem;
  margin-bottom: 1rem;
}

.bk-section-label {
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  text-transform: uppercase;
  margin-bottom: 0.55rem;
  margin-top: 1rem;
}

.bk-time-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
}

.bk-time-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 0.55rem 0.9rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s;
  text-align: center;
}
.bk-time-chip:hover:not(:disabled) { border-color: #3d5fa8; background: #eef2fb; }
.bk-time-chip.selected {
  background: #e0e8f7;
  border-color: #1a2d5a;
}
.bk-time-chip.selected .bk-chip-time,
.bk-time-chip.selected .bk-chip-room { font-weight: 800 !important; color: #1a2d5a !important; }
.bk-time-chip.full { opacity: 0.45; cursor: not-allowed; }
.bk-chip-time { font-size: 0.8rem; font-weight: 700; color: var(--text-primary); }
.bk-chip-room { font-size: 0.68rem; color: var(--text-muted); }

.bk-dropdown-wrap { position: relative; margin-bottom: 0.4rem; }
.bk-dropdown-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.65rem 0.9rem;
  border: 1.5px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-primary, #f0f2f8);
  font-size: 0.85rem;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.15s;
  color: var(--text-primary);
}
.bk-dropdown-trigger:hover { border-color: #1a2d5a; }
.bk-dropdown-arrow { font-size: 0.8rem; color: var(--text-muted); }
.bk-dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0; right: 0;
  background: var(--card-bg, #fff);
  border: 1.5px solid var(--border-color);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0,0,0,0.1);
  z-index: 10;
  overflow: hidden;
}
.bk-dropdown-item {
  width: 100%;
  padding: 0.65rem 0.9rem;
  text-align: left;
  background: none;
  border: none;
  font-size: 0.85rem;
  font-family: inherit;
  color: var(--text-primary);
  cursor: pointer;
  transition: background 0.12s;
}
.bk-dropdown-item:hover { background: var(--bg-primary, #f0f2f8); }
.bk-dropdown-item.active { font-weight: 700; color: #1a2d5a; }

.bk-textarea {
  width: 100%;
  min-height: 80px;
  padding: 0.7rem 0.9rem;
  border: 1.5px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  font-size: 0.85rem;
  font-family: inherit;
  resize: vertical;
  outline: none;
  transition: border-color 0.15s;
  box-sizing: border-box;
  margin-bottom: 1rem;
}
.bk-textarea:focus { border-color: #1a2d5a; }

.bk-actions {
  display: flex;
  gap: 0.7rem;
  margin-top: 0.5rem;
}
.bk-submit-btn {
  flex: 1;
  padding: 0.75rem;
  border: none;
  border-radius: 10px;
  background: #1a2d5a;
  color: #fff;
  font-weight: 700;
  font-size: 0.88rem;
  cursor: pointer;
  font-family: inherit;
  transition: opacity 0.15s;
}
.bk-submit-btn:hover { opacity: 0.88; }
.bk-cancel-btn {
  padding: 0.75rem 1.4rem;
  border: 1.5px solid var(--border-color);
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-weight: 600;
  font-size: 0.88rem;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.15s;
}
.bk-cancel-btn:hover { border-color: #1a2d5a; color: #1a2d5a; }

/* Booking view */
.booking-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: transparent;
  border: 1.5px solid var(--accent, #2e4a87);
  color: var(--accent, #2e4a87);
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0.3rem 0.8rem;
  border-radius: 50px;
  margin-bottom: 1.2rem;
  font-family: inherit;
  transition: background 0.18s;
}
.booking-back-btn:hover { background: var(--accent-light); }

.booking-faculty-hero {
  background: var(--card-bg, #fff);
  border: 1px solid var(--border-color);
  border-radius: 16px;
  padding: 1.4rem 1.6rem;
  margin-bottom: 1.4rem;
  display: flex;
  align-items: center;
  gap: 1.1rem;
  box-shadow: var(--shadow);
}
.booking-faculty-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--accent-light);
  color: var(--accent, #2e4a87);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 1.2rem;
  flex-shrink: 0;
  overflow: hidden;
  border: 2.5px solid var(--border-color);
}
.booking-faculty-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.booking-faculty-name {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 0.15rem 0;
}
.booking-faculty-sub {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin: 0;
}

.booking-slots-label {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.booking-slot-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 1.1rem 1.3rem;
  margin-bottom: 0.75rem;
  box-shadow: var(--shadow);
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.booking-slot-card:hover { border-color: var(--accent, #2e4a87); box-shadow: 0 4px 16px rgba(79,70,229,0.1); }
.booking-slot-card.full { opacity: 0.6; }

.booking-slot-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--accent, #2e4a87);
}
.booking-slot-card.full .booking-slot-dot { background: #9ca3af; }

.booking-slot-info { flex: 1; min-width: 0; }
.booking-slot-day {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.15rem;
}
.booking-slot-time {
  font-size: 0.78rem;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.booking-slot-tag {
  font-size: 0.6rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--accent-light);
  color: var(--accent, #2e4a87);
}

.booking-slot-cap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  min-width: 70px;
}
.booking-slot-cap-text {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--text-secondary);
}
.booking-cap-bar {
  width: 70px;
  height: 5px;
  border-radius: 4px;
  background: var(--border-color);
  overflow: hidden;
}
.booking-cap-fill {
  height: 100%;
  border-radius: 4px;
  transition: width 0.3s;
}

.book-slot-btn {
  padding: 0.5rem 1.1rem;
  border: none;
  border-radius: 9px;
  background: var(--accent, #2e4a87);
  color: #fff;
  font-weight: 700;
  font-size: 0.8rem;
  cursor: pointer;
  font-family: inherit;
  transition: opacity 0.15s, transform 0.1s;
  flex-shrink: 0;
  white-space: nowrap;
}
.book-slot-btn:hover { opacity: 0.88; transform: translateY(-1px); }
.book-slot-btn:disabled {
  background: var(--border-color);
  color: var(--text-muted);
  cursor: not-allowed;
  transform: none;
}

.booking-slot-notes {
  margin-top: 0.6rem;
  font-size: 0.76rem;
  color: var(--text-secondary);
  background: var(--bg-primary, #f0f2f8);
  padding: 0.5rem 0.8rem;
  border-radius: 8px;
  border-left: 3px solid var(--accent, #2e4a87);
  font-style: italic;
}

@keyframes checkPop {
  0%   { transform: scale(0) rotate(-15deg); opacity: 0; }
  60%  { transform: scale(1.25) rotate(5deg); opacity: 1; }
  80%  { transform: scale(0.92) rotate(-2deg); }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}
.check-success-icon {
  animation: checkPop 0.55s cubic-bezier(0.34,1.56,0.64,1) both;
  display: inline-flex;
}

/* Confirmation Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
  padding: 1rem;
  box-sizing: border-box;
}

.modal-card {
  background: var(--card-bg, #fff);
  border-radius: 16px;
  padding: 2.5rem;
  max-width: 420px;
  width: 90%;
  max-height: calc(100vh - 2rem);
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
  text-align: center;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3);
  border: 1px solid var(--card-border);
}

.details-modal-card {
  background: var(--card-bg, #fff);
  border-radius: 16px;
  padding: 2.5rem;
  max-width: 450px;
  width: 90%;
  max-height: calc(100vh - 2rem);
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
  text-align: center;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3);
  border: 1px solid var(--card-border);
}

.form-group {
  text-align: left;
  margin-bottom: 1.2rem;
}

.form-label {
  display: block;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.form-input {
  width: 100%;
  padding: 0.8rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  outline: none;
}

.modal-icon {
  color: #22c55e;
  margin-bottom: 0.8rem;
}

.modal-card h2 {
  font-size: 1.4rem;
  color: var(--text-primary);
  font-weight: 700;
  margin: 0 0 0.8rem 0;
}

.modal-card .modal-desc {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 1.2rem;
  line-height: 1.5;
}

.modal-details {
  text-align: left;
  margin-bottom: 1.5rem;
}

.details-modal-card h2 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.details-modal-card .subtitle {
  font-size: 0.9rem;
  color: var(--text-secondary);
  margin-bottom: 1.5rem;
}

.modal-details h4 {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 0.5rem 0;
}

.modal-details ul {
  list-style: disc;
  padding-left: 1.2rem;
  margin: 0;
}

.modal-details li {
  font-size: 0.82rem;
  color: var(--text-secondary);
  margin-bottom: 0.2rem;
}

.modal-done-btn {
  padding: 0.7rem 2.5rem;
  border: 1px solid var(--card-border);
  border-radius: 8px;
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  font-weight: 700;
  font-size: 0.95rem;
  cursor: pointer;
  transition: all 0.2s;
}

.modal-done-btn:hover {
  background: var(--card-border);
}

@media (max-width: 600px) {
  .modal-card { padding: 1.2rem; }
  .faculty-header h1 {
    font-size: 1.5rem;
  }
  
  .status-legend {
    flex-wrap: wrap;
    gap: 0.8rem;
    padding: 0.6rem 1rem;
  }

  .faculty-grid {
    grid-template-columns: 1fr;
    gap: 0.8rem;
  }

  .faculty-card-top {
    padding: 0.8rem;
  }

  .faculty-card-bottom {
    padding: 0.8rem;
  }

  .faculty-avatar {
    width: 40px;
    height: 40px;
  }

  .faculty-name {
    font-size: 0.85rem;
  }

  .faculty-dept {
    font-size: 0.75rem;
  }

  .consult-row {
    padding: 0.3rem 0.5rem;
    font-size: 0.75rem;
  }

.details-modal-card {
    padding: 1.2rem;
    border-radius: 16px;
  }

  .details-modal-card h2 {
    font-size: 1.2rem;
  }

  .form-input, .form-textarea {
    padding: 0.7rem;
    font-size: 0.85rem;
  }

  .cancel-btn, .submit-btn {
    padding: 0.7rem;
    font-size: 0.9rem;
  }
}

.details-info-box {
  background: var(--accent-light);
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1.5rem;
  font-size: 0.9rem;
  color: var(--text-primary);
  text-align: center;
}

.form-textarea {
  width: 100%;
  min-height: 100px;
  padding: 0.8rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  outline: none;
  font-family: inherit;
  resize: vertical;
}

.cancel-btn {
  padding: 0.8rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-weight: 600;
}

.cancel-btn:hover {
  background: var(--border-color);
}

.submit-btn {
  padding: 0.8rem;
  border-radius: 8px;
  border: none;
  background: var(--accent, #2e4a87);
  color: white;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
}

.submit-btn:hover {
  background: #4338ca;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.2);
}

@keyframes facs-circle-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes facs-zoom-out {
  0% { transform: scale(1); opacity: 1; }
  100% { transform: scale(0.58); opacity: 0.9; }
}

@keyframes facs-stamp-pop {
  0% { transform: scale(0); opacity: 0; }
  60% { transform: scale(1.25); opacity: 1; }
  80% { transform: scale(0.9); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}

@keyframes facs-msg-fade {
  0% { opacity: 0; transform: translateY(6px); }
  100% { opacity: 1; transform: translateY(0); }
}

.facs-submit-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.facs-submit-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.4rem;
}

.facs-circle-stage {
  position: relative;
  width: 140px;
  height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.facs-circle-stage.zooming {
  animation: facs-zoom-out 0.7s ease-out forwards;
}

.facs-arc-svg {
  position: absolute;
  inset: 0;
  animation: facs-circle-spin 1s linear infinite;
}

.facs-arc-svg.paused {
  animation-play-state: paused;
}

.facs-stamp-icon {
  position: absolute;
  animation: facs-stamp-pop 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55) both;
}

.facs-submit-msg {
  font-size: 1rem;
  font-weight: 600;
  color: #fff;
  text-align: center;
  animation: facs-msg-fade 0.3s ease both;
  text-shadow: 0 1px 4px rgba(0,0,0,0.4);
}

.facs-retry-btn {
  margin-top: 0.4rem;
  padding: 0.5rem 1.4rem;
  border-radius: 8px;
  border: 1.5px solid #ef4444;
  background: transparent;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
  font-size: 0.88rem;
  transition: background 0.18s, color 0.18s;
}

.facs-retry-btn:hover {
  background: #ef4444;
  color: #fff;
}
`;

const isSlotExpiredToday = (slot, dateStr) => {
  if (!slot?.end_time || dateStr !== todayLocal()) return false;
  const [eh, em] = String(slot.end_time).split(':').map(Number);
  if (isNaN(eh)) return false;
  const now = new Date();
  const slotEnd = new Date(now);
  slotEnd.setHours(eh, em || 0, 0, 0);
  return now >= slotEnd;
};

const FacultyContent = ({ initialFacultyId = null, onInitialFacultyConsumed, onTabChange }) => {
  const { user } = useAuth();
  const [facultyList, setFacultyList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [bookingLoading, setBookingLoading] = useState(false);
  const bookingCache = useRef({});
  const bookingRequestRef = useRef(0);
  const [facultyView, setFacultyView] = useState('list');
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [facultySchedules, setFacultySchedules] = useState([]);
  
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [subject, setSubject] = useState('');
  const [reason, setReason] = useState('');
  const [submittedReqId, setSubmittedReqId] = useState(null);
  const [selectedDateIdx, setSelectedDateIdx] = useState(0);
  const selectedDateIdxRef = useRef(0);
  useEffect(() => {
    selectedDateIdxRef.current = selectedDateIdx;
  }, [selectedDateIdx]);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(null);
  const [facultyBlockedDates, setFacultyBlockedDates] = useState([]);
  const [deanBlockedMap, setDeanBlockedMap] = useState({});
  const [submittedDate, setSubmittedDate] = useState(null);
  const [topicOpen, setTopicOpen] = useState(false);
  const [submitState, setSubmitState] = useState(null);
  const [submitPhase, setSubmitPhase] = useState('spinning');
  const [submitMessage, setSubmitMessage] = useState('');
  const [layoutMode, setLayoutMode] = useState(() => {
    const saved = localStorage.getItem('gcas_faculty_layout');
    if (saved) return saved;
    return window.innerWidth < 600 ? 'list' : 'grid';
  });
  const { isOnline } = useNetworkStatus();

  useEffect(() => {
    const fetchFaculty = async () => {
      const data = await getAllFaculty();

      setFacultyList(data);
      setLoading(false);
      if (initialFacultyId) {
        const target = data.find(f => f.id === initialFacultyId);
        if (target && target.status !== 'Unavailable') {
          handleRequestAppointment(target);
        }
        onInitialFacultyConsumed?.();
      }
    };
    fetchFaculty();

    // Realtime: faculty profile status changes — recompute availability flags
    const unsubStatus = subscribeToFacultyStatus((payload) => {
      const updatedProfile = payload.new;
      setFacultyList(prev => prev.map(f => {
        if (f.id !== updatedProfile.id) return f;
        return {
          ...f,
          status: updatedProfile.status,
          statusColor: updatedProfile.status === 'Available' ? 'green' : updatedProfile.status === 'Busy' ? 'red' : 'gray',
        };
      }));
    }, user?.id);

    // Realtime: any schedule change — full refetch so filled counts + nextSlot stay accurate
    const unsubSchedules = subscribeToAllSchedules(
      getAllFaculty,
      (updated) => setFacultyList(updated),
      user?.id
    );

    // Realtime: rejection frees a slot — refetch so availability reflects immediately
    const unsubRejections = subscribeToRejections(
      getAllFaculty,
      (updated) => setFacultyList(updated),
      user?.id
    );

    // Realtime: faculty name/prefix/suffix/avatar changes — patch directory cards instantly
    const unsubFacultyProfiles = subscribeToFacultyProfiles((updated) => {
      const prefix = updated.name_prefix || '';
      const suffix = updated.name_suffix || '';
      const base   = updated.full_name   || '';
      const displayName = [prefix, base, suffix].filter(Boolean).join(' ');
      setFacultyList(prev => prev.map(f =>
        f.id === updated.id
          ? { ...f, name: displayName || f.name, fullName: base || f.fullName, avatar: updated.avatar_url ?? f.avatar, avatarColor: updated.avatar_color || f.avatarColor }
          : f
      ));
    }, user?.id);

    return () => { unsubStatus(); unsubSchedules(); unsubRejections(); unsubFacultyProfiles(); };
  }, []);

  const filteredFaculty = facultyList.filter(f => 
    (f.name?.toLowerCase() || '').includes(searchTerm.toLowerCase()) || 
    (f.dept?.toLowerCase() || '').includes(searchTerm.toLowerCase())
  );

  const handleRequestAppointment = async (faculty) => {
    if (faculty.status === 'Unavailable' || faculty.status === 'Out of office') {
      toast.error(`${faculty.name} is currently ${faculty.status === 'Out of office' ? 'out of office' : 'unavailable'} and not accepting requests.`);
      return;
    }

    if (faculty.status === 'Busy') {
      toast.warning(`${faculty.name} is currently busy. Your request might take longer to be approved.`);
    }

    setSelectedFaculty(faculty);
    selectedDateIdxRef.current = 0;
    setSelectedDateIdx(0);
    setSelectedSlotIdx(null);
    setSubject('');
    setReason('');
    setTopicOpen(false);
    const cached = bookingCache.current[faculty.id];
    setFacultySchedules(cached?.schedules || []);
    setFacultyBlockedDates(cached?.blocks || []);
    if (cached?.deanMap) setDeanBlockedMap(cached.deanMap);
    setBookingLoading(!cached);
    setFacultyView('booking');

    const requestId = ++bookingRequestRef.current;
    try {
      const [schedules, blocks, deanBlocks] = await Promise.all([
        getSchedulesForFaculty(faculty.id),
        getBlockedDates(faculty.id),
        getDeanBlockedDates(),
      ]);
      const deanMap = Object.fromEntries((deanBlocks || []).map(d => [d.date, d.reason || 'Institution closed']));
      bookingCache.current[faculty.id] = { schedules, blocks: blocks || [], deanMap };
      if (requestId !== bookingRequestRef.current) return;
      setFacultySchedules(schedules);
      setFacultyBlockedDates(blocks || []);
      setDeanBlockedMap(deanMap);
      setSelectedSlotIdx(prev => {
        if (prev === null) return prev;
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + selectedDateIdxRef.current);
        const dayName = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()];
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const isNowBlocked = !!deanMap[dateStr] || (blocks || []).some(b => dateStr >= b.from_date && dateStr <= b.to_date);
        const allSlots = [
          ...schedules.filter(s => s.schedule_type !== 'one-time' && s.day === dayName),
          ...schedules.filter(s => s.schedule_type === 'one-time' && s.specific_date === dateStr),
        ];
        const chosen = allSlots[prev];
        if (isNowBlocked || !chosen || (chosen.filledByDate?.[dateStr] || 0) >= (chosen.max_slots ?? 1) || isSlotExpiredToday(chosen, dateStr)) {
          return null;
        }
        return prev;
      });
    } catch {
      if (requestId === bookingRequestRef.current) toast.error('Could not load time slots. Check your connection and try again.');
    } finally {
      if (requestId === bookingRequestRef.current) setBookingLoading(false);
    }
  };

  const handleBookSlot = async (slot, chosenDate = null) => {
    if (!user || !selectedFaculty) return;

    if (!isOnline) {
      toast.error('You are offline. Please reconnect and try again.');
      return;
    }

    if (user.isActive === false) {
      toast.error('Your account has been deactivated. Please contact your program chair.');
      return;
    }

    setSubmitState('loading');
    setSubmitPhase('spinning');
    setSubmitMessage('');

    const targetDateForDeanCheck =
      chosenDate ||
      (slot.schedule_type === 'one-time' && slot.specific_date) ||
      todayLocal();
    const deanBlocked = await isDeanBlockedDate(targetDateForDeanCheck);
    if (deanBlocked) {
      setSubmitState(null);
      toast.error(`This date is unavailable: ${deanBlocked.reason}`);
      return;
    }

    const activeCount = await getActiveRequestCount(user.id);
    if (activeCount >= MAX_ACTIVE_REQUESTS) {
      setSubmitState(null);
      toast.error(`You already have ${MAX_ACTIVE_REQUESTS} active requests. Complete or cancel one before booking again.`);
      return;
    }

    const slotTaken = await checkActiveRequestForSlot(user.id, slot.id);
    if (slotTaken) {
      setSubmitState(null);
      toast.error('You already have an active request for this specific slot.');
      return;
    }

    const hasActive = await checkActiveRequest(user.id, selectedFaculty.id);
    if (hasActive) {
      setSubmitState(null);
      toast.error('You already have an active request with this faculty member.');
      return;
    }

    if ((slot.filledByDate?.[targetDateForDeanCheck] || 0) >= slot.max_slots) {
      setSubmitState(null);
      toast.error('This consultation slot is already fully booked.');
      return;
    }

    if (selectedFaculty.status === 'Unavailable' || selectedFaculty.status === 'Out of office') {
      setSubmitState(null);
      toast.error(`${selectedFaculty.name} is currently ${selectedFaculty.status === 'Out of office' ? 'out of office' : 'unavailable'} and not accepting requests.`);
      return;
    }

    // Target date: prefer the date the student picked in the booking modal,
    // then the slot's specific_date for one-time slots, else today as a last resort.
    const targetDate =
      chosenDate ||
      (slot.schedule_type === 'one-time' && slot.specific_date) ||
      todayLocal();
    if (isSlotExpiredToday(slot, targetDate)) {
      setSubmitState(null);
      toast.error('This time slot has already ended.');
      return;
    }
    const block = await isDateBlocked(selectedFaculty.id, targetDate);
    if (block) {
      setSubmitState(null);
      const facultyDisplayName = selectedFaculty?.name || 'The faculty';
      toast.error(
        block.reason === 'Out of office'
          ? `${facultyDisplayName} is out of office on this date and is not accepting appointments.`
          : block.reason
            ? `This date is blocked by the faculty (${block.reason}).`
            : 'This date is blocked by the faculty.'
      );
      return;
    }

    const requestData = {
      student_id: user.id,
      faculty_id: selectedFaculty.id,
      schedule_id: slot.id,
      subject: subject,
      details: reason,
      status: 'Pending',
      request_date: targetDate
    };

    const notifContext = {
      facultyId: selectedFaculty.id,
      studentId: user.id,
      studentName: user?.displayName || user?.user_metadata?.full_name || 'A student',
      day: slot.day,
      startTime: slot.start_time,
      endTime: slot.end_time,
    };

    const result = await submitRequest(requestData, notifContext);
    if (result?.error === 'SLOT_FULL') {
      setSubmitState('error');
      setSubmitMessage('Sorry, this slot was just taken by another student.');
      setSubmitPhase('zooming');
      setTimeout(() => setSubmitPhase('stamped'), 700);
      setTimeout(() => setSubmitState(null), 2500);
      setSelectedSlotIdx(null);
      try {
        const updated = await getSchedulesForFaculty(selectedFaculty.id);
        setFacultySchedules(updated);
        const prevCache = bookingCache.current[selectedFaculty.id] || {};
        bookingCache.current[selectedFaculty.id] = {
          ...prevCache,
          schedules: updated,
        };
      } catch { /* ignore transient refresh errors; overlay already dismisses */ }
      getAllFaculty().then(list => setFacultyList(list)).catch(() => {});
    } else if (result?.error) {
      setSubmitState('error');
      setSubmitMessage(
        result.error === 'DATE_CLOSED' ? 'This date is closed by the Dean.'
          : result.error === 'DATE_BLOCKED' ? 'This date is blocked by the faculty.'
          : result.error === 'ALREADY_REQUESTED' ? 'You already have a pending or approved request for this slot.'
          : 'Failed to submit request. Please try again.'
      );
      setSubmitPhase('zooming');
      setTimeout(() => setSubmitPhase('stamped'), 700);
      setTimeout(() => setSubmitState(null), 2500);
    } else if (result?.data) {
      setSubmitState('success');
      setSubmittedReqId(result.data.id);
      setSubmittedDate(targetDate);
      setSelectedSlot(slot);
      setSubmitPhase('zooming');
      setTimeout(() => setSubmitPhase('stamped'), 700);
      setTimeout(() => {
        setSubmitState(null);
        setFacultyView('list');
        setShowConfirmation(true);
        toast.success('Request sent! Awaiting faculty approval');
      }, 2500);
    }
  };

  const handleDone = () => {
    setShowConfirmation(false);
    setSelectedSlot(null);
    setSelectedFaculty(null);
    setSubmittedDate(null);
    setSubject('');
    setReason('');
    setFacultyView('list');
    if (onTabChange) onTabChange('Appointments', 'Pending');
  };

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', width: '100%' }}>
      <style>{facultyStyles}</style>

      {/* #44: Offline banner */}
      {!isOnline && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 1rem', background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '10px', marginBottom: '1rem', fontSize: '0.85rem', color: '#b91c1c', fontWeight: 600 }}>
          <WifiOff size={16} /> You're offline. Bookings won't save until you reconnect.
        </div>
      )}

      {facultyView === 'list' && (
        <>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', margin: '0 0 0.6rem', fontWeight: 500 }}>
            View real-time availability and book a consultation slot
          </p>
          <div className="search-box-faculty">
            <Search size={17} className="search-icon-faculty" />
            <input
              type="text"
              placeholder="Search instructor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search faculty"
              style={{ padding: '0.8rem 1rem 0.8rem 2.8rem', fontSize: '0.92rem', borderRadius: 12 }}
            />
          </div>

          {/* Layout toggle */}
          {!loading && (
            <div className="fc-layout-bar">
              <span className="fc-layout-count">{filteredFaculty.length} faculty member{filteredFaculty.length !== 1 ? 's' : ''}</span>
              <div className="fc-layout-btns">
                {[
                  { mode: 'list',    Icon: LayoutList,  label: 'List' },
                  { mode: 'grid',    Icon: LayoutGrid,  label: 'Grid' },
                  { mode: 'compact', Icon: Columns,     label: 'Compact' },
                ].map(({ mode, Icon, label }) => (
                  <button
                    key={mode}
                    title={label}
                    className={`fc-layout-btn${layoutMode === mode ? ' active' : ''}${mode === 'grid' ? ' fc-layout-btn-grid-only' : ''}`}
                    onClick={() => { setLayoutMode(mode); localStorage.setItem('gcas_faculty_layout', mode); }}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={`faculty-grid mode-${layoutMode}`}>
            {loading ? (
              <FacultyCardSkeleton count={6} />
            ) : filteredFaculty.length === 0 ? (
              <div
                style={{
                  gridColumn: '1 / -1',
                  textAlign: 'center',
                  padding: '5rem 2rem',
                  color: 'var(--text-muted)',
                  background: 'var(--card-bg, #fff)',
                  borderRadius: '16px',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '1rem'
                }}
              >
                <Users size={40} strokeWidth={1.5} />
                <div>
                  <h3 style={{ margin: '0 0 0.4rem 0', color: 'var(--text-primary)', fontSize: '1.1rem' }}>
                    {searchTerm ? 'No matches found' : 'No Faculty Found'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>
                    {searchTerm ? `No results for "${searchTerm}"` : 'No faculty members available.'}
                  </p>
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm('')}
                      style={{ marginTop: '0.8rem', background: 'transparent', border: '1.5px solid var(--accent, #2e4a87)', color: 'var(--accent, #2e4a87)', fontWeight: 600, cursor: 'pointer', padding: '0.3rem 0.8rem', borderRadius: '50px', fontSize: '0.82rem', fontFamily: 'inherit' }}
                    >
                      Clear search
                    </button>
                  )}
                </div>
              </div>
            ) : filteredFaculty.map((faculty, idx) => {
              const isOoo = faculty.status === 'Out of office';
              const isUnavailable = faculty.status === 'Unavailable' || isOoo;
              const isBusy = faculty.status === 'Busy';
              const isInMeeting = faculty.status === 'In a meeting';
              const statusColor = AVAILABILITY_COLORS[faculty.status] || AVAILABILITY_COLORS.Available;

              return (
                <div className="faculty-card" key={idx}>
                  {/* Stub: avatar + status dot */}
                  <div className="faculty-ticket-stub">
                    <div className="faculty-avatar" style={faculty.avatarColor ? { background: faculty.avatarColor } : {}}>
                      <span style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>
                        {getInitials(faculty.name)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.62rem', fontWeight: 700, color: statusColor }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor, flexShrink: 0, display: 'inline-block' }} />
                      {isOoo ? 'Out of office' : isUnavailable ? 'N/A' : isBusy ? 'Busy' : isInMeeting ? 'Meeting' : 'Available'}
                    </div>
                  </div>

                  {/* Dashed separator with notches */}
                  <div className="faculty-ticket-sep" />

                  {/* Main: name, dept, slot, button */}
                  <div className="faculty-ticket-main">
                    <div className="faculty-info">
                      <p className="faculty-name">{faculty.name}</p>
                      <p className="faculty-dept" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{faculty.dept}</span>
                        {(faculty.role === 'dean' || faculty.role === 'program_chair') && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '1px 6px', borderRadius: 999, background: faculty.role === 'dean' ? '#ede9fe' : '#e0f2fe', color: faculty.role === 'dean' ? '#6d28d9' : '#0369a1' }}>
                            {faculty.role === 'dean' ? 'Dean' : 'Program Chair'}
                          </span>
                        )}
                      </p>
                      {faculty.nextSlot ? (
                        <div className="faculty-next-slot">
                          <Clock size={11} />
                          Next: {faculty.nextSlot}
                        </div>
                      ) : (
                        <div className="faculty-next-slot" style={{ color: 'var(--text-muted)' }}>
                          <Clock size={11} />
                          No schedule set
                        </div>
                      )}
                    </div>
                    <button
                      className="request-btn"
                      onClick={() => handleRequestAppointment(faculty)}
                      disabled={isUnavailable || !faculty.nextSlot}
                      title={!faculty.nextSlot ? 'No schedule set' : undefined}
                      style={{ alignSelf: 'flex-start', marginTop: '0.1rem', ...(!faculty.nextSlot ? { background: '#e5e7eb', color: '#9ca3af', borderColor: '#e5e7eb', cursor: 'not-allowed' } : {}) }}
                    >
                      Book
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {facultyView === 'booking' && selectedFaculty && (() => {
        const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        const TOPICS = ['Subject concern', 'Grades concern', 'Others (specify below)'];
        const today = new Date();
        today.setHours(0,0,0,0);

        const findBlock = (blocks, dateStr) =>
          blocks.find(b => dateStr >= b.from_date && dateStr <= b.to_date) || null;

        const dateCells = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(today);
          d.setDate(today.getDate() + i);
          const dayName = DAY_NAMES[d.getDay()];
          const dateNum = d.getDate();
          const month = d.getMonth();
          const year = d.getFullYear();
          const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(dateNum).padStart(2,'0')}`;
          const daySlots = facultySchedules.filter(s => s.schedule_type !== 'one-time' && s.day === dayName);
          const oneTimeSlots = facultySchedules.filter(s => s.schedule_type === 'one-time' && s.specific_date === dateStr);
          const allSlots = [...daySlots, ...oneTimeSlots];
          const totalLeft = allSlots.reduce((sum, s) => (
            isSlotExpiredToday(s, dateStr) ? sum : sum + Math.max(0, s.max_slots - (s.filledByDate?.[dateStr] || 0))
          ), 0);
          const allExpired = allSlots.length > 0 && allSlots.every(s => isSlotExpiredToday(s, dateStr));
          const block = findBlock(facultyBlockedDates, dateStr);
          const deanReason = deanBlockedMap[dateStr] || null;
          const isDeanBlocked = !!deanReason;
          const isBlocked = !!block || isDeanBlocked;
          const isOoo = !isDeanBlocked && block?.reason === 'Out of office';
          return { d, dayName, dateNum, dateStr, allSlots, totalLeft, allExpired, hasSlots: allSlots.length > 0, isToday: i === 0, isBlocked, isDeanBlocked, isOoo, blockReason: deanReason || block?.reason || null };
        });

        const selected = dateCells[selectedDateIdx];
        const selectedLabel = selected.d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
        const chosenSlot = selectedSlotIdx !== null ? selected.allSlots[selectedSlotIdx] : null;

        const handleInlineSubmit = async (e) => {
          e.preventDefault();
          if (selected.isBlocked) { toast.error(selected.isOoo ? 'Faculty is out of office on this date.' : 'This date is blocked.'); return; }
          if (!chosenSlot) { toast.error('Please select a time slot.'); return; }
          if (!subject) { toast.error('Please select a consultation topic.'); return; }
          await handleBookSlot(chosenSlot, selected.dateStr);
        };

        return (
          <div className="modal-overlay" onClick={() => setFacultyView('list')}>
            <div className="bk-modal" onClick={e => e.stopPropagation()}>
              <div className="bk-modal-header">
                REQUEST APPOINTMENT WITH <span style={{ color: '#7fb3ff' }}>{selectedFaculty.name?.toUpperCase()}</span>
              </div>
              <button className="bk-close-btn" onClick={() => setFacultyView('list')}>✕</button>

              <div className="bk-modal-body">
                {/* Date strip */}
                <div className="bk-date-label">SELECT DATE</div>
                <div className="bk-date-strip">
                  {dateCells.map((cell, i) => {
                    const isSelected = i === selectedDateIdx;
                    let sub;
                    if (bookingLoading) sub = '…';
                    else if (cell.isDeanBlocked) sub = 'Closed';
                    else if (cell.isOoo) sub = 'Out of office';
                    else if (cell.isBlocked) sub = 'Blocked';
                    else if (!cell.hasSlots) sub = 'No Hours';
                    else if (cell.allExpired) sub = 'Ended';
                    else sub = cell.totalLeft === 0 ? 'Full' : `${cell.totalLeft} Left`;
                    return (
                      <button
                        key={i}
                        className={`bk-date-cell${isSelected && !cell.isBlocked ? ' selected' : ''}${cell.isBlocked ? ' blocked no-hours' : !cell.hasSlots && !bookingLoading ? ' no-hours' : ''}`}
                        onClick={() => { if (!cell.isBlocked) { selectedDateIdxRef.current = i; setSelectedDateIdx(i); setSelectedSlotIdx(null); } }}
                        disabled={cell.isBlocked}
                        style={cell.isBlocked ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                      >
                        <span className="bk-date-cell-day">{cell.isToday ? 'Today' : cell.dayName.slice(0,3)}</span>
                        <span className="bk-date-cell-num">{cell.dateNum}</span>
                        <span className="bk-date-cell-sub">{sub}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Day label */}
                <div className="bk-day-label">{selected.isToday ? 'Today, ' : ''}{selectedLabel}</div>
                {selected.isBlocked ? (
                  <div className="bk-day-sub" style={{ color: selected.isDeanBlocked ? STATUS_COLOR_HEX.InstitutionClosed : '#475569' }}>
                    {selected.isDeanBlocked
                      ? `Institution closed${selected.blockReason ? ` — ${selected.blockReason}` : ''}`
                      : selected.isOoo ? 'Faculty is out of office on this date' : 'This date is blocked by the faculty'}
                  </div>
                ) : selected.allSlots.length > 0 && (
                  <div className="bk-day-sub" style={{ color: selected.totalLeft === 0 ? STATUS_COLOR_HEX.Declined : selected.totalLeft <= 2 ? STATUS_COLOR_HEX.Pending : STATUS_COLOR_HEX.Approved }}>
                    {selected.totalLeft === 0
                      ? `No slots remaining for ${selected.dayName}`
                      : `${selected.totalLeft} slot${selected.totalLeft !== 1 ? 's' : ''} remaining for ${selected.dayName}`}
                  </div>
                )}

                {bookingLoading ? (
                  <div className="bk-time-chips" aria-busy="true" aria-label="Loading time slots">
                    {[0, 1, 2].map(i => <Bone key={i} height="46px" style={{ borderRadius: 10 }} />)}
                  </div>
                ) : selected.isBlocked ? (
                  <div className="bk-empty">
                    {selected.isOoo ? `${selectedFaculty.name} is out of office on this date. Please select another date.` : 'This date is unavailable. Please select another date.'}
                  </div>
                ) : selected.allSlots.length === 0 ? (
                  <div className="bk-empty">No available schedule for this day</div>
                ) : (
                  <form onSubmit={handleInlineSubmit}>
                    {/* Time slot chips */}
                    <div className="bk-section-label">SELECT TIME SLOT</div>
                    <div className="bk-time-chips">
                      {selected.allSlots.map((slot, i) => {
                        const isFull = (slot.filledByDate?.[selected.dateStr] || 0) >= slot.max_slots;
                        const isExpired = isSlotExpiredToday(slot, selected.dateStr);
                        const isSlotDisabled = isFull || isExpired;
                        const isChosen = selectedSlotIdx === i;
                        return (
                          <button
                            key={i}
                            type="button"
                            className={`bk-time-chip${isChosen ? ' selected' : ''}${isSlotDisabled ? ' full' : ''}`}
                            onClick={() => !isSlotDisabled && setSelectedSlotIdx(i)}
                            disabled={isSlotDisabled}
                            title={isExpired ? 'Time slot has ended' : isFull ? 'Fully booked' : undefined}
                          >
                            <span className="bk-chip-time">{formatTimeRange(slot.start_time, slot.end_time)}</span>
                            {isExpired ? <span className="bk-chip-room">Ended</span> : isFull ? <span className="bk-chip-room">Full</span> : slot.room && <span className="bk-chip-room">Rm. {slot.room}</span>}
                          </button>
                        );
                      })}
                    </div>

                    {/* Topic dropdown */}
                    <div className="bk-section-label">CONSULTATION TOPIC</div>
                    <div className="bk-dropdown-wrap">
                      <button
                        type="button"
                        className="bk-dropdown-trigger"
                        onClick={() => setTopicOpen(v => !v)}
                      >
                        <span style={{ color: subject ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {subject || 'Specify topic'}
                        </span>
                        <span className="bk-dropdown-arrow">▾</span>
                      </button>
                      {topicOpen && (
                        <div className="bk-dropdown-menu">
                          {TOPICS.map(t => (
                            <button
                              key={t}
                              type="button"
                              className={`bk-dropdown-item${subject === t ? ' active' : ''}`}
                              onClick={() => { setSubject(t); setTopicOpen(false); }}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Notes */}
                    <div className="bk-section-label">OPTIONAL MESSAGES/NOTES</div>
                    <textarea
                      className="bk-textarea"
                      placeholder="Add any additional details..."
                      value={reason}
                      onChange={e => setReason(e.target.value)}
                      rows={3}
                    />

                    {!isOnline && (
                      <div style={{ fontSize: '0.78rem', color: '#ef4444', fontWeight: 600, marginBottom: '0.6rem' }}>
                        ⚠️ You're offline — submission will fail
                      </div>
                    )}

                    {/* Actions */}
                    <div className="bk-actions">
                      <button type="submit" className="bk-submit-btn" disabled={submitState === 'loading'}>
                        {submitState === 'loading' ? 'Submitting...' : 'Submit Request'}
                      </button>
                      <button type="button" className="bk-cancel-btn" onClick={() => setFacultyView('list')}>Cancel</button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        );
      })()}


      {submitState !== null && (
        <div className="facs-submit-overlay" onClick={submitState === 'error' && submitPhase === 'stamped' ? () => setSubmitState(null) : undefined}>
          <div className="facs-submit-card" onClick={e => e.stopPropagation()}>
            <div className={`facs-circle-stage${submitPhase === 'zooming' || submitPhase === 'stamped' ? ' zooming' : ''}`}>
              <svg className={`facs-arc-svg${submitPhase === 'stamped' ? ' paused' : ''}`} viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="70" cy="70" r="60" stroke={submitState === 'success' ? '#22c55e' : submitState === 'error' ? '#ef4444' : '#3b82f6'} strokeWidth="8" strokeOpacity="0.18" />
                <path
                  d="M70 10 A60 60 0 0 1 130 70"
                  stroke={submitState === 'success' ? '#22c55e' : submitState === 'error' ? '#ef4444' : '#3b82f6'}
                  strokeWidth="8"
                  strokeLinecap="round"
                />
              </svg>
              {submitPhase === 'stamped' && submitState === 'success' && (
                <Check size={52} className="facs-stamp-icon" style={{ color: '#22c55e' }} />
              )}
              {submitPhase === 'stamped' && submitState === 'error' && (
                <X size={52} className="facs-stamp-icon" style={{ color: '#ef4444' }} />
              )}
            </div>
            <span className="facs-submit-msg" key={submitState + submitPhase}>
              {submitState === 'loading' && 'Submitting your request…'}
              {submitState === 'success' && submitPhase === 'stamped' && 'Request sent!'}
              {submitState === 'error' && submitPhase === 'stamped' && (submitMessage || 'Something went wrong.')}
            </span>
            {submitState === 'error' && submitPhase === 'stamped' && (
              <button className="facs-retry-btn" onClick={() => setSubmitState(null)}>
                Try Again
              </button>
            )}
          </div>
        </div>
      )}

      {showConfirmation && selectedSlot && selectedFaculty && (
        <div
          className="modal-overlay"
          onClick={() => setShowConfirmation(false)}
          onKeyDown={e => { if (e.key === 'Escape') setShowConfirmation(false); }}
          tabIndex={-1}
        >
          <div className="modal-card" style={{ textAlign: 'left', maxWidth: '460px', position: 'relative' }} onClick={e => e.stopPropagation()}>
            <button
              type="button"
              aria-label="Close confirmation"
              onClick={() => setShowConfirmation(false)}
              style={{
                position: 'absolute', top: '0.9rem', right: '0.9rem',
                width: 30, height: 30, borderRadius: '50%',
                border: '1px solid var(--border-color, #e5e8f0)',
                background: 'var(--bg-primary, #f8fafc)', color: 'var(--text-muted, #64748b)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >×</button>
            {/* Receipt header */}
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ color: '#22c55e', marginBottom: '0.5rem' }}><span className="check-success-icon"><CheckCircle size={48} /></span></div>
              <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text-primary)' }}>Request Submitted!</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.3rem' }}>
                Your request is now pending faculty approval.
              </p>
            </div>

            {/* Receipt body */}
            <div style={{ background: 'var(--bg-primary, #f0f2f8)', borderRadius: '12px', padding: '1.2rem', border: '1px solid var(--border-color)', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.8rem', paddingBottom: '0.8rem', borderBottom: '1px dashed var(--border-color)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Reference No.</span>
                <span style={{ fontFamily: 'monospace', fontSize: '0.9rem', fontWeight: 700, color: 'var(--accent, #2e4a87)' }}>
                  REQ-{submittedReqId ? submittedReqId.slice(0, 8).toUpperCase() : '--------'}
                </span>
              </div>
              {[
                ['Faculty', selectedFaculty.name],
                ['Date', submittedDate ? formatDate(submittedDate) : (selectedSlot.day || 'TBD')],
                ['Time', formatTimeRange(selectedSlot.start_time, selectedSlot.end_time)],
                ['Room', `Room ${selectedSlot.room || 'TBA'}`],
                ['Topic', subject],
                ['Submitted', new Date().toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })],
              ].map(([label, value]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{label}</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600, textAlign: 'right', maxWidth: '55%' }}>{value}</span>
                </div>
              ))}
            </div>

            <button
              className="submit-btn"
              style={{ width: '100%', padding: '0.9rem' }}
              onClick={handleDone}
            >
              View in My Appointments →
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default FacultyContent;
