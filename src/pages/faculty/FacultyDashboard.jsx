import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, ensureProfile } from '../../supabase/supabase';
import { updateProfile, updateFacultyStatus } from '../../supabase/api';
import { toast } from '../../supabase/ux';
import { Layout, LayoutGrid, Calendar, CalendarCheck, CalendarDays, Clock, Bell, User, ChevronDown, CheckCircle, AlertCircle, XCircle, Settings, Menu, X as CloseIcon, Info, LogOut, FileText, Star, MessageSquare, BarChart2 } from 'lucide-react';
import { getInitials } from '../../utils/dateUtils';
import { AVAILABILITY_COLORS } from '../../utils/constants';
import FacultyDashboardContent from './FacultyDashboardContent';

import FacultyRequestsContent from './FacultyRequestsContent';
import FacultyAboutContent from './FacultyAboutContent';
import ArchiveContent from '../shared/components/ArchiveContent';
import FacultyCalendarPage from './FacultyCalendarPage';
import TermsModal from '../../components/TermsModal';
import { useAuth, markManualLogout } from '../../hooks/useAuth';
import { useProfile } from '../../hooks/useProfile';
import logo from '../logo.png';
import SharedSettingsContent from '../../components/SharedSettingsContent';
import NotificationCenter from '../../components/NotificationCenter';
import ProfileEditModal from '../../components/ProfileEditModal';
import LogoutConfirm from '../../components/LogoutConfirm';
import ErrorBoundary from '../../components/ErrorBoundary';
import AdminContent from '../admin/AdminContent';

const facultyDashStyles = `
/* ── Faculty dashboard token bridge ── */
.faculty-dashboard-wrapper {
  --fac-header-h: 82px;
  --sidebar-bg:     #00004e;
  --sidebar-hover:  rgba(255,255,255,0.07);
  --sidebar-active: #1e3a6e;
  --sidebar-text:   rgba(255,255,255,0.80);
  --sidebar-label:  rgba(255,255,255,0.38);
  --sidebar-border: rgba(255,255,255,0.1);
  --sidebar-width:  270px;

  --main-bg:        #f0f2f8;
  --topbar-bg:      #ffffff;
  --topbar-border:  #e5e8f0;
  --card-bg:        #ffffff;
  --card-border:    #e5e8f0;
  --card-shadow:    0 1px 8px rgba(0,0,0,0.06);

  --text-primary:   #1a2d5a;
  --text-secondary: #374151;
  --text-muted:     #6b7280;
  --accent:         #2e4a87;
  --accent-light:   #eef1fa;
  --accent-main:    #2e4a87;
  --accent-orange:  #2e4a87;

  --border-color:   #e5e8f0;
  --bg-primary:     #f0f2f8;
  --bg-secondary:   #ffffff;
  --shadow:         0 1px 8px rgba(0,0,0,0.06);
}


.prefix-suffix-toggle-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.3rem;
}

.toggle-chip {
  padding: 0.35rem 0.8rem;
  border-radius: 20px;
  background: var(--bg-primary, #f0f2f8);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-chip:hover {
  border-color: var(--accent, #2e4a87);
}

.toggle-chip.active {
  background: var(--accent-light);
  color: var(--accent, #2e4a87);
  border-color: var(--accent, #2e4a87);
}

.toggle-chip-more {
  padding: 0.35rem 0.5rem;
  border-radius: 20px;
  background: transparent;
  border: 1px dashed var(--border-color);
  color: var(--text-muted);
  font-size: 0.75rem;
  cursor: pointer;
  outline: none;
}


.faculty-dashboard-wrapper.text-small { font-size: 0.85rem !important; }
.faculty-dashboard-wrapper.text-medium { font-size: 1rem !important; }
.faculty-dashboard-wrapper.text-large { font-size: 1.15rem !important; }

/* Headers scaling */
.faculty-dashboard-wrapper.text-small h1,
.faculty-dashboard-wrapper.text-small h2 { font-size: 1.4rem !important; }
.faculty-dashboard-wrapper.text-large h1,
.faculty-dashboard-wrapper.text-large h2 { font-size: 2.5rem !important; }

/* Subtext scaling */
.faculty-dashboard-wrapper.text-small p,
.faculty-dashboard-wrapper.text-small .requests-header p { font-size: 0.75rem !important; }
.faculty-dashboard-wrapper.text-large p,
.faculty-dashboard-wrapper.text-large .requests-header p { font-size: 1rem !important; }

/* Metrics scaling */
.faculty-dashboard-wrapper.text-small .metric-num { font-size: 1.5rem !important; }
.faculty-dashboard-wrapper.text-large .metric-num { font-size: 2.2rem !important; }

/* Navigation scaling */
.faculty-dashboard-wrapper.text-small .nav-link { font-size: 0.8rem !important; }
.faculty-dashboard-wrapper.text-large .nav-link { font-size: 1.1rem !important; }

/* Card and Label scaling */
.faculty-dashboard-wrapper.text-small h3,
.faculty-dashboard-wrapper.text-small h4,
.faculty-dashboard-wrapper.text-small .metric-title,
.faculty-dashboard-wrapper.text-small .metric-sub,
.faculty-dashboard-wrapper.text-small .status-pill-small,
.faculty-dashboard-wrapper.text-small .brand-text-full,
.faculty-dashboard-wrapper.text-small .brand-text-mobile,
.faculty-dashboard-wrapper.text-small .filter-chip { font-size: 0.7rem !important; }

.faculty-dashboard-wrapper.text-large h3,
.faculty-dashboard-wrapper.text-large h4,
.faculty-dashboard-wrapper.text-large .metric-title,
.faculty-dashboard-wrapper.text-large .metric-sub,
.faculty-dashboard-wrapper.text-large .status-pill-small,
.faculty-dashboard-wrapper.text-large .brand-text-full,
.faculty-dashboard-wrapper.text-large .brand-text-mobile,
.faculty-dashboard-wrapper.text-large .filter-chip { font-size: 1.1rem !important; }

/* Accessibility Classes */
.faculty-dashboard-wrapper.reduced-motion * {
  animation: none !important;
  transition: none !important;
}

@font-face {
  font-family: 'OpenDyslexic';
  src: url('https://cdn.jsdelivr.net/npm/opendyslexic@1.0.3/OpenDyslexic-Regular.otf');
}

.faculty-dashboard-wrapper.dyslexic-font {
  font-family: 'OpenDyslexic', sans-serif !important;
}

.faculty-dashboard-wrapper.dyslexic-font h1,
.faculty-dashboard-wrapper.dyslexic-font h2,
.faculty-dashboard-wrapper.dyslexic-font h3,
.faculty-dashboard-wrapper.dyslexic-font p,
.faculty-dashboard-wrapper.dyslexic-font span,
.faculty-dashboard-wrapper.dyslexic-font button,
.faculty-dashboard-wrapper.dyslexic-font input,
.faculty-dashboard-wrapper.dyslexic-font textarea,
.faculty-dashboard-wrapper.dyslexic-font select {
  font-family: 'OpenDyslexic', sans-serif !important;
}


.faculty-dashboard-wrapper {
  --fac-header-h: 82px;
  position: fixed;
  inset: 0;
  background: var(--main-bg, #f0f2f8);
  z-index: 50;
  display: flex;
  font-family: 'Outfit', 'Inter', sans-serif;
  color: var(--text-primary);
  overflow: hidden;
}

.dashboard-bg-layer, .dashboard-overlay { display: none; }

/* ── Sidebar ── */
.fac-sidebar {
  position: absolute;
  top: 0; left: 0; bottom: 0;
  z-index: 100;
  width: 68px;
  background: var(--sidebar-bg, #1a2d5a);
  display: flex;
  flex-direction: column;
  padding: 0;
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  transition: width 0.22s cubic-bezier(0.4,0,0.2,1);
}
.fac-sidebar:hover { width: 270px; }
.fac-sidebar::-webkit-scrollbar { display: none; }

.fac-sidebar-brand {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  height: var(--fac-header-h);
  min-height: var(--fac-header-h);
  box-sizing: border-box;
  padding: 0 1.3rem;
  border-bottom: 1px solid var(--sidebar-border, rgba(255,255,255,0.1));
  margin-bottom: 0.7rem;
  flex-shrink: 0;
}
.fac-sidebar-brand img { width: 38px; height: auto; filter: none; opacity: 1; }
.fac-sidebar-brand-name {
  font-family: 'Outfit', sans-serif;
  font-weight: 900;
  font-size: 1.55rem;
  color: #ffffff;
  letter-spacing: -0.3px;
}
.fac-sidebar-brand-sub {
  font-size: 0.68rem; color: rgba(255,255,255,0.45);
  font-weight: 500; letter-spacing: 0.02em;
  display: block; margin-top: 2px;
}

.fac-section-label {
  font-size: 0.7rem; font-weight: 700; letter-spacing: 0.12em;
  text-transform: uppercase; color: rgba(255,255,255,0.72);
  padding: 0.7rem 1.3rem 0.35rem 1.3rem;
  flex-shrink: 0;
  min-height: fit-content;
  line-height: 1.3;
}

.fac-nav-item {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.75rem 1.2rem; margin: 0.1rem 0.6rem;
  border-radius: 10px; border: none;
  background: transparent;
  color: var(--sidebar-text, rgba(255,255,255,0.80));
  font-family: 'Outfit', sans-serif;
  font-weight: 600;
  font-size: 1.05rem;
  cursor: pointer;
  transition: all 0.15s;
  width: calc(100% - 1.2rem);
  text-align: left;
  flex-shrink: 0;
}
.fac-nav-item:hover { background: var(--sidebar-hover, rgba(255,255,255,0.08)); color: #ffffff; }
.fac-nav-item.active { background: var(--sidebar-active, #2e4a87); color: #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.2); }

.fac-sidebar-bottom {
  margin-top: auto;
  border-top: 1px solid var(--sidebar-border, rgba(255,255,255,0.1));
  padding-top: 0.7rem;
}

/* ── Sidebar collapsed (default) ── */
.fac-sidebar .fac-sidebar-brand {
  padding: 0 0 0 calc((68px - 36px) / 2);
  gap: 0.8rem;
  transition: padding 0.28s cubic-bezier(0.4,0,0.2,1);
}
.fac-sidebar .fac-sidebar-brand img { width: 36px; height: 36px; object-fit: contain; flex-shrink: 0; display: block; }
.fac-sidebar:hover .fac-sidebar-brand {
  padding: 0 1.3rem;
}

.fac-sidebar .fac-sidebar-brand-text,
.fac-sidebar .fac-nav-label,
.fac-sidebar .fac-section-label {
  max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;
  transition: max-width 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.2s ease;
}
.fac-sidebar:hover .fac-sidebar-brand-text,
.fac-sidebar:hover .fac-nav-label,
.fac-sidebar:hover .fac-section-label {
  max-width: 220px; opacity: 1;
}

.fac-sidebar .fac-section-label {
  padding-left: 0; transition: max-width 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.2s ease, padding-left 0.28s;
}
.fac-sidebar:hover .fac-section-label { padding-left: 1.3rem; }

.fac-sidebar .fac-nav-item {
  display: flex; align-items: center;
  gap: 0;
  padding: 0.75rem 0;
  width: 100%; margin: 0.1rem 0;
  border-radius: 0;
  transition: background 0.15s, color 0.15s, width 0.28s cubic-bezier(0.4,0,0.2,1), margin 0.28s cubic-bezier(0.4,0,0.2,1), border-radius 0.28s cubic-bezier(0.4,0,0.2,1);
}
.fac-sidebar .fac-nav-item .fac-nav-icon {
  width: 68px; min-width: 68px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
}
.fac-sidebar .fac-nav-item svg { width: 22px; height: 22px; flex-shrink: 0; }
.fac-sidebar:hover .fac-nav-item {
  width: calc(100% - 1.2rem);
  margin: 0.1rem 0.6rem;
  border-radius: 10px;
}

/* User chip at sidebar bottom (matches Student sidebar profile chip) */
.fac-user-chip {
  display: flex; align-items: center; gap: 0.7rem;
  padding: 0.75rem calc((68px - 36px) / 2);
  border-top: 1px solid var(--sidebar-border, rgba(255,255,255,0.12));
  margin-top: 0.35rem; cursor: pointer;
  transition: background 0.15s, padding 0.28s cubic-bezier(0.4,0,0.2,1);
}
.fac-sidebar:hover .fac-user-chip { padding: 0.8rem 1rem; }
.fac-user-chip:hover { background: var(--sidebar-hover, rgba(255,255,255,0.08)); }
.fac-user-avatar {
  width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
  border: 2px solid rgba(255,255,255,0.35);
  display: flex; align-items: center; justify-content: center;
  font-size: 0.8rem; font-weight: 800; color: #fff;
}
.fac-user-chip-text {
  min-width: 0; max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;
  transition: max-width 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.2s ease;
}
.fac-sidebar:hover .fac-user-chip-text { max-width: 175px; opacity: 1; }
.fac-user-name {
  margin: 0; font-weight: 700; font-size: 0.86rem; color: #fff;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.fac-user-role {
  margin: 1px 0 0; font-size: 0.72rem; color: rgba(255,255,255,0.55);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

/* ── Hover-expandable dual-section dark-navy sidebar for Dean & Program Chair ── */
.fac-sidebar.fac-sidebar-expanded {
  width: 68px;
  background: #0c1b3a;
  scrollbar-width: none;
}
.fac-sidebar.fac-sidebar-expanded:hover {
  width: 272px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255,255,255,0.22) transparent;
}
.fac-sidebar.fac-sidebar-expanded::-webkit-scrollbar { display: none; }
.fac-sidebar.fac-sidebar-expanded:hover::-webkit-scrollbar { display: block; width: 5px; }
.fac-sidebar.fac-sidebar-expanded:hover::-webkit-scrollbar-track { background: transparent; }
.fac-sidebar.fac-sidebar-expanded:hover::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.22); border-radius: 999px; }
.fac-sidebar.fac-sidebar-expanded:hover::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.36); }
.fac-sidebar.fac-sidebar-expanded .fac-section-label {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  color: rgba(255,255,255,0.72);
  padding-top: 0.75rem;
  padding-bottom: 0.3rem;
}
.fac-sidebar.fac-sidebar-expanded:hover .fac-section-label {
  max-width: 100%;
  opacity: 1;
  padding: 0.8rem 1.1rem 0.35rem;
}
.fac-sidebar.fac-sidebar-expanded .fac-nav-item {
  font-size: 0.94rem;
  padding-top: 0.62rem;
  padding-bottom: 0.62rem;
}
.fac-sidebar.fac-sidebar-expanded:hover .fac-nav-item {
  padding: 0.62rem 0.9rem;
  margin: 0.14rem 0.6rem;
}
.fac-sidebar.fac-sidebar-expanded .fac-nav-item.active {
  background: rgba(255,255,255,0.14);
  box-shadow: none;
}
.fac-sidebar.fac-sidebar-expanded .fac-sidebar-bottom {
  flex-shrink: 0;
}
.fac-nav-badge {
  margin-left: auto;
  background: #ef4444;
  color: #fff;
  font-size: 0.68rem;
  font-weight: 800;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  max-width: 0;
  overflow: hidden;
  transition: opacity 0.18s ease, max-width 0.22s ease;
}
.fac-sidebar:hover .fac-nav-badge {
  opacity: 1;
  max-width: 36px;
}
.fac-callout-card {
  max-height: 0;
  opacity: 0;
  overflow: hidden;
  margin: 0 0.75rem;
  padding: 0 0.95rem;
  border-radius: 12px;
  background: rgba(255,255,255,0.07);
  border: 0 solid rgba(255,255,255,0.12);
  flex-shrink: 0;
  transition: max-height 0.25s ease, opacity 0.2s ease, margin 0.25s ease, padding 0.25s ease, border-width 0.25s ease;
}
.fac-sidebar.fac-sidebar-expanded:hover .fac-callout-card {
  max-height: 160px;
  opacity: 1;
  margin: 0.95rem 0.75rem 0.65rem;
  padding: 0.85rem 0.95rem;
  border-width: 1px;
}
.fac-callout-title {
  margin: 0 0 0.25rem;
  font-size: 0.82rem;
  font-weight: 700;
  color: #fff;
}
.fac-callout-body {
  margin: 0;
  font-size: 0.74rem;
  line-height: 1.45;
  color: rgba(255,255,255,0.7);
}

/* ── Main area ── */
.fac-main-area {
  position: relative;
  isolation: isolate;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: transparent;
  padding-left: 68px;
  min-height: 0;
}
.fac-main-area.fac-main-admin {
  background: #f4f7fb;
}
.fac-main-area.fac-main-admin::before {
  display: none;
}
.fac-main-area::before {
  content: '';
  position: fixed;
  inset: 0;
  background-image: linear-gradient(rgba(255,255,255,0.72), rgba(255,255,255,0.72)), url('/BG.jpg');
  background-size: cover;
  background-position: center;
  filter: blur(8px);
  transform: scale(1.04);
  z-index: -1;
  pointer-events: none;
}

.fac-topbar {
  position: relative;
  z-index: 20;
  height: var(--fac-header-h);
  min-height: var(--fac-header-h);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2rem;
  background: var(--topbar-bg, #ffffff);
  border-bottom: 1px solid var(--topbar-border, #e5e8f0);
  flex-shrink: 0;
  gap: 0.8rem;
  transition: padding-left 0.22s cubic-bezier(0.4,0,0.2,1);
}
.fac-sidebar:hover ~ .fac-main-area .fac-topbar {
  padding-left: calc(270px - 68px + 2rem);
}
.fac-sidebar.fac-sidebar-expanded:hover ~ .fac-main-area .fac-topbar {
  padding-left: calc(272px - 68px + 2rem);
}
.fac-topbar.fac-topbar-compact {
  padding: 0 2rem;
  height: var(--fac-header-h);
  min-height: var(--fac-header-h);
}
.fac-breadcrumb {
  font-size: 0.8rem;
  color: #64748b;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.fac-breadcrumb-current {
  color: #0f172a;
  font-weight: 600;
}

.fac-topbar-icon-btn {
  width: 44px; height: 44px; border-radius: 50%;
  border: none; background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  position: relative;
  transition: background 0.15s, color 0.15s;
}
.fac-topbar-icon-btn:hover { background: var(--accent-light); color: var(--accent, #2e4a87); }

.faculty-main-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1.6rem 2rem;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.faculty-main-content.fac-content-admin {
  zoom: 1 !important;
  padding: 1.5rem 2rem 2rem;
}

.fac-mode-switch {
  display: flex;
  gap: 4px;
  margin: 0.25rem 0.6rem 0.45rem;
  padding: 3px;
  border-radius: 10px;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.12);
  opacity: 0;
  max-height: 0;
  overflow: hidden;
  transition: opacity 0.18s ease, max-height 0.18s ease;
}
.fac-sidebar:hover .fac-mode-switch {
  opacity: 1;
  max-height: 44px;
}
.fac-mode-btn {
  flex: 1;
  border: none;
  border-radius: 7px;
  padding: 0.36rem 0.5rem;
  font-family: 'Outfit', sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  background: transparent;
  color: rgba(255,255,255,0.65);
  transition: all 0.15s;
  white-space: nowrap;
}
.fac-mode-btn.active {
  background: #ffffff;
  color: #00004e;
  box-shadow: 0 2px 6px rgba(0,0,0,0.18);
}
@media (min-width: 769px) {
  .faculty-main-content { zoom: 1.18; }
}
.faculty-main-content::-webkit-scrollbar { display: none; }

/* ── Legacy classes (kept for child component compatibility) ── */
.faculty-navbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 1.5rem;
  background: var(--card-bg, #fff);
  border-bottom: 1px solid var(--border-color);
  position: sticky;
  top: 0;
  z-index: 100;
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
}

.nav-brand img {
  width: 32px;
  height: auto;
}

.brand-text-full {
  font-weight: 600;
  font-size: 0.9rem;
  color: var(--text-muted);
}

.nav-links {
  display: flex;
  gap: 1rem;
  justify-content: center;
  flex: 1;
}

.nav-link {
  padding: 0.4rem 0.9rem;
  border-radius: 20px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}

.nav-link:hover {
  background: var(--accent-light);
  color: var(--accent, #2e4a87);
}

.nav-link.active {
  background: var(--accent, #2e4a87);
  color: #fff;
  border-color: var(--accent, #2e4a87);
}

.nav-user-section {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  justify-content: flex-end;
  flex: 1;
}

.user-profile-badge {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  cursor: pointer;
}

.prof-info {
  text-align: right;
}

.prof-role {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin: 0;
  max-width: 150px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prof-avatar {
  width: 34px;
  height: 34px;
  background: var(--prof-avatar-color, #2e4a87);
  border: 2px solid rgba(255,255,255,0.35);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 800;
  font-size: 0.78rem;
  transition: border-color 0.3s ease;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0,0,0,0.15);
}

.prof-avatar.available { border-color: #15803D; animation: pulse-available 2s infinite; }
.prof-avatar.busy { border-color: #DC2626; animation: pulse-busy 2s infinite; }
.prof-avatar.in-a-meeting { border-color: #A16207; animation: pulse-meeting 2s infinite; }
.prof-avatar.out-of-office { border-color: #475569; }
.prof-avatar.unavailable { border-color: #BE185D; }

@keyframes pulse-available {
  0% { box-shadow: 0 0 0 0 rgba(21, 128, 61, 0.4); }
  70% { box-shadow: 0 0 0 6px rgba(21, 128, 61, 0); }
  100% { box-shadow: 0 0 0 0 rgba(21, 128, 61, 0); }
}

@keyframes pulse-busy {
  0% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.4); }
  70% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0); }
  100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0); }
}

@keyframes pulse-meeting {
  0% { box-shadow: 0 0 0 0 rgba(161, 98, 7, 0.4); }
  70% { box-shadow: 0 0 0 6px rgba(161, 98, 7, 0); }
  100% { box-shadow: 0 0 0 0 rgba(161, 98, 7, 0); }
}

.faculty-main-content.fac-calendar-tab {
  zoom: 1 !important;
  padding: 1.6rem 2rem;
  overflow-y: auto;
}
@media (max-width: 1024px) {
  .faculty-main-content.fac-calendar-tab { padding: 1.2rem 1.5rem; }
}
@media (max-width: 768px) {
  .faculty-main-content.fac-calendar-tab { padding: 1rem; }
}
@media (max-width: 430px) {
  .faculty-main-content.fac-calendar-tab { padding: 0.8rem 0.75rem; }
}
@media (min-width: 1440px) {
  .faculty-main-content.fac-calendar-tab { padding: 2rem 2.5rem; }
}

.edit-profile-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0.4rem;
  border-radius: 50%;
  transition: all 0.2s;
  display: flex;
  align-items: center;
}

.edit-profile-btn:hover {
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
}

.avatar-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.8rem;
  margin-bottom: 1.5rem;
  max-height: 120px;
  overflow-y: auto;
  padding-right: 12px;
}

.avatar-grid::-webkit-scrollbar {
  width: 5px;
}

.avatar-grid::-webkit-scrollbar-track {
  background: transparent;
}

.avatar-grid::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 10px;
}

.avatar-option {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: all 0.2s;
  background: var(--bg-primary, #f0f2f8);
  overflow: hidden;
}

.avatar-option:hover {
  transform: scale(1.1);
}

.avatar-option.selected {
  border-color: var(--accent-main);
  box-shadow: 0 0 0 2px var(--accent-light);
}

.modal-label {
  display: block;
  text-align: left;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.profile-input {
  width: 100%;
  padding: 0.8rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-primary, #f0f2f8);
  color: var(--text-primary);
  margin-bottom: 1.5rem;
  font-family: inherit;
}

@media (max-width: 768px) {
  .faculty-navbar {
    padding: 0.6rem 1rem;
    justify-content: space-between;
  }
  .brand-text-full { display: none; }
  .nav-links { display: none; }
  .mobile-menu-btn { display: flex !important; }
  
  .desktop-only { display: none; }
  .prof-info { display: none; }
  .nav-logout-btn { display: none; }
  
  .faculty-main-content {
    padding: 1rem;
  }
}


.mobile-menu-btn {
  display: none;
  background: none;
  border: none;
  color: var(--text-primary);
  cursor: pointer;
  padding: 0.5rem;
  align-items: center;
  justify-content: center;
}

.mobile-drawer {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--bg-primary, #f0f2f8);
  z-index: 1001;
  display: flex;
  flex-direction: column;
  padding: 2rem;
  animation: slideInLeft 0.3s ease;
}

@keyframes slideInLeft {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 3rem;
}

.drawer-links {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.drawer-link {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  background: none;
  border: none;
  text-align: left;
  padding: 0.5rem 0;
  cursor: pointer;
}

.drawer-link.active {
  color: var(--accent, #2e4a87);
}

.mobile-profile-section {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.5rem;
  background: var(--bg-primary, #f0f2f8);
  border-radius: 16px;
  margin-bottom: 2rem;
  border: 1px solid var(--border-color);
}

.brand-text-mobile { display: none; }

/* ── prof-avatar (shared) ── */
.prof-avatar {
  width: 36px; height: 36px;
  background: var(--prof-avatar-color, #2e4a87);
  border: 2px solid rgba(255,255,255,0.35);
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 800; font-size: 0.78rem;
  transition: border-color 0.3s ease;
  overflow: hidden; flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(0,0,0,0.15);
}
.prof-avatar.available { border-color: #15803D; animation: pulse-available 2s infinite; }
.prof-avatar.busy { border-color: #DC2626; animation: pulse-busy 2s infinite; }
.prof-avatar.in-a-meeting { border-color: #A16207; animation: pulse-meeting 2s infinite; }
.prof-avatar.out-of-office { border-color: #475569; }
.prof-avatar.unavailable { border-color: #BE185D; }
@keyframes pulse-available { 0% { box-shadow: 0 0 0 0 rgba(21,128,61,0.4); } 70% { box-shadow: 0 0 0 6px rgba(21,128,61,0); } 100% { box-shadow: 0 0 0 0 rgba(21,128,61,0); } }
@keyframes pulse-busy { 0% { box-shadow: 0 0 0 0 rgba(220,38,38,0.4); } 70% { box-shadow: 0 0 0 6px rgba(220,38,38,0); } 100% { box-shadow: 0 0 0 0 rgba(220,38,38,0); } }
@keyframes pulse-meeting { 0% { box-shadow: 0 0 0 0 rgba(161,98,7,0.4); } 70% { box-shadow: 0 0 0 6px rgba(161,98,7,0); } 100% { box-shadow: 0 0 0 0 rgba(161,98,7,0); } }

/* ── Mobile topbar + drawer ── */
.fac-mobile-topbar {
  position: relative;
  z-index: 20;
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: calc(0.18rem + env(safe-area-inset-top, 0px)) 0.75rem 0.18rem;
  background: var(--nav-bg);
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}
.mobile-menu-btn { display: none; background: none; border: none; color: var(--text-primary); cursor: pointer; padding: 0.2rem; align-items: center; justify-content: center; }
.fac-notif-badge { position: absolute; background: #ef4444; color: #fff; font-size: 0.55rem; font-weight: 700; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; line-height: 1; box-sizing: border-box; }
@media (max-width: 768px) {
  .fac-topbar-icon-btn { width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; }
  .fac-notif-badge { font-size: 0.75rem; min-width: 18px; height: 18px; border-radius: 9px; }
}
@media (pointer: coarse) {
  .fac-topbar-icon-btn { min-width: 44px; min-height: 44px; }
  .fac-mobile-topbar .mobile-menu-btn, .mobile-drawer-close { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
  .fac-mobile-topbar { gap: 0.5rem; }
}
@keyframes facOverlayIn  { from { opacity: 0; } to { opacity: 1; } }
@keyframes drawerInFac   { from { transform: translateX(-100%); } to { transform: translateX(0); } }
@keyframes drawerOutFac  { from { transform: translateX(0); } to { transform: translateX(-100%); } }
.mobile-drawer-overlay.closing { animation: facOverlayOut 0.28s ease forwards; }
.mobile-drawer.closing { animation: drawerOutFac 0.28s cubic-bezier(0.4,0,0.2,1) forwards; }
@keyframes facOverlayOut { from { opacity: 1; } to { opacity: 0; } }
.mobile-drawer-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.45); backdrop-filter: blur(3px); z-index: 1000; animation: facOverlayIn 0.2s ease; }
.mobile-drawer { position: fixed; top: 0; left: 0; bottom: 0; width: 300px; max-width: 82vw; background: #00004e; z-index: 1001; display: flex; flex-direction: column; padding: calc(1.5rem + env(safe-area-inset-top, 0px)) 1.5rem calc(1.5rem + env(safe-area-inset-bottom, 0px)); overflow-y: auto; scrollbar-width: none; animation: drawerInFac 0.28s cubic-bezier(0.4,0,0.2,1); box-shadow: 4px 0 24px rgba(0,0,0,0.35); }
.mobile-drawer::-webkit-scrollbar { display: none; }
.drawer-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2rem; }
.drawer-links { display: flex; flex-direction: column; gap: 0; }
.drawer-link { font-family: 'Outfit', sans-serif; font-size: 1rem; font-weight: 600; color: rgba(255,255,255,0.6); background: none; border: none; text-align: left; padding: 0.75rem 0.8rem; border-radius: 10px; cursor: pointer; transition: background 0.12s, color 0.12s; margin-bottom: 0.2rem; display: flex; align-items: center; gap: 1rem; width: 100%; }
.drawer-link:hover { background: rgba(255,255,255,0.07); color: #fff; }
.drawer-link.active { background: rgba(255,255,255,0.1); color: #fff; }
.mobile-profile-section { display: flex; align-items: center; gap: 0.8rem; padding: 1rem; background: rgba(255,255,255,0.07); border-radius: 12px; margin-bottom: 1.5rem; }

.bottom-nav { display: none; flex-shrink: 0; margin: 0 12px calc(12px + env(safe-area-inset-bottom, 0px)) 12px; background: var(--card-bg, #fff); border: 1px solid var(--border-color, #e5e8f0); border-radius: 22px; padding: 0.4rem 0.5rem; justify-content: space-around; align-items: center; box-shadow: 0 4px 20px rgba(0,0,0,0.12); }
.bottom-nav-item { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 0.4rem; flex: 1; transition: color 0.15s; font-family: 'Outfit', sans-serif; }
.bottom-nav-item.active { color: var(--accent, #2e4a87); }
.bottom-nav-text { font-size: 0.75rem; font-weight: 600; }

/* iPad landscape + small laptops */
@media (max-width: 1024px) {
  .faculty-main-content { padding: 1.2rem 1.5rem; }
}

/* iPad portrait + mobile */
@media (max-width: 768px) {
  .fac-sidebar { display: none !important; }
  .fac-topbar { display: none !important; }
  .fac-main-area { padding-left: 0 !important; }
  .fac-mobile-topbar { display: flex; }
  .mobile-menu-btn { display: flex; }
  .bottom-nav { display: flex; }
  .faculty-main-content { padding: 1rem; }
}

/* iPhone */
@media (max-width: 430px) {
  .faculty-main-content { padding: 0.8rem 0.75rem; }
}

/* Large monitors */
@media (min-width: 1440px) {
  .faculty-main-content { padding: 2rem 2.5rem; }
}
/* Small laptop screens (1080p at 125% / 150% Windows scaling) */
@media (pointer: fine) and (min-width: 769px) and (max-width: 1536px), (pointer: fine) and (min-width: 769px) and (max-height: 760px) {
  .faculty-main-content { zoom: 1.08; }
  .fac-topbar-icon-btn { width: 40px; height: 40px; }
}
@media (pointer: fine) and (min-width: 769px) and (max-width: 1280px), (pointer: fine) and (min-width: 769px) and (max-height: 640px) {
  .faculty-main-content { zoom: 1; }
}
@media (pointer: fine) and (min-width: 769px) and (max-height: 760px) {
  .fac-sidebar .fac-nav-item,
  .fac-sidebar.fac-sidebar-expanded .fac-nav-item { padding-top: 0.48rem; padding-bottom: 0.48rem; margin-top: 0.05rem; margin-bottom: 0.05rem; }
  .fac-sidebar .fac-sidebar-brand, .fac-sidebar:hover .fac-sidebar-brand { margin-bottom: 0.35rem; }
  .fac-sidebar:hover .fac-nav-item,
  .fac-sidebar.fac-sidebar-expanded:hover .fac-nav-item { padding-top: 0.48rem; padding-bottom: 0.48rem; margin-top: 0.05rem; margin-bottom: 0.05rem; }
  .fac-section-label,
  .fac-sidebar.fac-sidebar-expanded .fac-section-label,
  .fac-sidebar.fac-sidebar-expanded:hover .fac-section-label { padding-top: 0.45rem; padding-bottom: 0.25rem; }
  .fac-user-chip,
  .fac-sidebar:hover .fac-user-chip { padding-top: 0.45rem; padding-bottom: 0.45rem; }
}
`;

const computeResetDeadline = (label) => {
  const now = new Date();
  if (label === '30 min') return now.getTime() + 30 * 60 * 1000;
  if (label === '1 hour') return now.getTime() + 60 * 60 * 1000;
  if (label === '2 hours') return now.getTime() + 2 * 60 * 60 * 1000;
  if (label === 'End of day') {
    const eod = new Date(now);
    eod.setHours(23, 59, 59, 999);
    return eod.getTime();
  }
  return null;
};

const FacultyDashboard = () => {
  const [activeTab, setActiveTab] = useState(() => {
    const role = sessionStorage.getItem('askademic_role') || '';
    if (role === 'dean' || role === 'program_chair') return 'Overview';
    return localStorage.getItem('gcas_faculty_tab') || 'Dashboard';
  });
  const [unresolvedFlagsCount, setUnresolvedFlagsCount] = useState(0);
  const [initialApptStatus, setInitialApptStatus] = useState(null);
  const [calendarViewMode, setCalendarViewMode] = useState('personal');

  const handleActiveTabSet = (tab) => {
    setActiveTab(tab);
    localStorage.setItem('gcas_faculty_tab', tab);
  };
  const [textSize, setTextSize] = useState(() => localStorage.getItem('gcas_faculty_text_size') || 'medium');
  const [accessibilityPrefs, setAccessibilityPrefs] = useState({ reducedMotion: false, dyslexicFont: false });
  const [requestFilter, setRequestFilter] = useState('Pending');
  const { user } = useAuth();
  const { profileData, setProfileData, displayName: profileName, namePrefix: profilePrefix, nameSuffix: profileSuffix, avatarColor: facAvatarColor } = useProfile();
  const navigate = useNavigate();

  const profileDept   = profileData?.department  || 'General';
  const [profileStatus, setProfileStatus] = useState('Available');
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [resetTimer, setResetTimer] = useState(null);
  const [openBlockModalSignal, setOpenBlockModalSignal] = useState(0);
  const saveStatus = (uid, s) => updateFacultyStatus(uid, s);

  const resetKey = user?.id ? `askademic_status_reset_${user.id}` : null;

  const clearResetTimer = () => {
    setResetTimer(null);
    if (resetKey) localStorage.removeItem(resetKey);
  };

  const handleSelectResetTimer = (label) => {
    if (!user?.id || !resetKey) return;
    if (resetTimer === label) {
      clearResetTimer();
      toast.success('Auto-reset cancelled');
      return;
    }
    const resetAt = computeResetDeadline(label);
    if (!resetAt) return;
    localStorage.setItem(resetKey, JSON.stringify({ label, resetAt }));
    setResetTimer(label);
    toast.success(`Status will reset to Available (${label.toLowerCase()})`);
  };

  useEffect(() => {
    if (!user?.id || !resetKey) return;
    let stored = null;
    try {
      const raw = localStorage.getItem(resetKey);
      stored = raw ? JSON.parse(raw) : null;
    } catch {
      stored = null;
    }
    if (!stored?.resetAt || !stored?.label) return;
    if (resetTimer !== stored.label) {
      setResetTimer(stored.label);
    }
    const delay = Math.max(0, stored.resetAt - Date.now());
    const timerId = setTimeout(async () => {
      localStorage.removeItem(resetKey);
      setResetTimer(null);
      setProfileStatus('Available');
      await saveStatus(user.id, 'Available');
      toast.success('Status automatically reset to Available');
    }, delay);
    return () => clearTimeout(timerId);
  }, [user?.id, resetKey, resetTimer]);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDrawerClosing, setIsDrawerClosing] = useState(false);
  const [isDrawerAdvOpen, setIsDrawerAdvOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [focusRequestId, setFocusRequestId] = useState(null);
  const [showTerms, setShowTerms] = useState(false);
  const [termsReadOnly, setTermsReadOnly] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    window.history.pushState({ dashboardGuard: true }, '');
    const onPop = () => {
      window.history.pushState({ dashboardGuard: true }, '');
      setShowLogoutConfirm(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Persistence Effects
  useEffect(() => {
    localStorage.setItem('gcas_faculty_text_size', textSize);
  }, [textSize]);

  useEffect(() => {
    localStorage.removeItem('gcas_faculty_high_contrast');
  }, []);

  useEffect(() => {
    if (user?.role === 'dean' || user?.role === 'program_chair' || user?.id === 'admin-bypass') {
      setActiveTab('Overview');
    }
  }, [user?.role, user?.id]);

  useEffect(() => {
    if (!user) return;
    document.documentElement.className = '';
    ensureProfile();
  }, [user]);

  // Sync status, accessibility prefs, and terms gate from profileData (managed by ProfileContext)
  useEffect(() => {
    if (!profileData || !user) return;
    if (profileData.status) setProfileStatus(profileData.status);
    if (profileData.accessibility_prefs) setAccessibilityPrefs(profileData.accessibility_prefs);
    if (!profileData.tnc_accepted && !localStorage.getItem(`gcas_tnc_${user.id}`)) {
      setTermsReadOnly(false); setShowTerms(true);
    }
  }, [profileData, user]);

  // Notification Listener for unread count
  useEffect(() => {
    if (!user) return;

    const fetchUnread = async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if (!error) setUnreadCount(count || 0);
    };
    fetchUnread();

    const channel = supabase
      .channel('fac-notif-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, () => {
        fetchUnread();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, isNotifOpen]);

  const openProfileModal = () => setShowProfileModal(true);

  const handleProfileSaved = (saved) => {
    // ProfileContext already applied the optimistic update; just merge into local profileData copy
    setProfileData(prev => ({ ...prev, ...saved }));
    setShowProfileModal(false);
  };

  const updateAccessibilityPref = async (key, value) => {
    const newPrefs = { ...accessibilityPrefs, [key]: value };
    setAccessibilityPrefs(newPrefs);
    if (user?.id) {
      await updateProfile(user.id, { accessibility_prefs: newPrefs });
    }
  };

  const closeDrawer = () => {
    setIsDrawerClosing(true);
    setTimeout(() => { setIsMobileMenuOpen(false); setIsDrawerClosing(false); }, 280);
  };

  const handleLogout = () => setShowLogoutConfirm(true);

  const confirmLogout = async () => {
    setLoggingOut(true);
    markManualLogout();
    localStorage.removeItem('gcas_faculty_tab');
    localStorage.removeItem('gcas_student_tab');
    localStorage.removeItem('askademic_last_uid');
    if (user?.id) localStorage.removeItem(`askademic_avatar_color_${user.id}`);
    if (user?.id) localStorage.removeItem(`askademic_status_reset_${user.id}`);
    sessionStorage.removeItem('askademic_role');
    sessionStorage.removeItem('askademic_portal_mode');
    if (user?.id) localStorage.removeItem(`askademic_profile_${user.id}`);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) await supabase.auth.signOut({ scope: 'local' });
    navigate('/');
  };

  const handleTabChange = (tab, filter = null, focusId = null) => {
    setActiveTab(tab);
    if (filter) setRequestFilter(filter);
    if (focusId) setFocusRequestId(focusId);
  };

  const renderContent = () => {
    const isDeanRole = user?.role === 'dean' || user?.id === 'admin-bypass';
    const isPCRole = user?.role === 'program_chair';
    const isElevatedRole = isDeanRole || isPCRole;
    const rawProg = profileData?.program || profileData?.department || null;
    const pcProgram = rawProg ? ((rawProg.match(/\(([^)]+)\)/) || [])[1] || rawProg) : null;

    // While auth is still resolving, show nothing to avoid flashing wrong skeleton
    if (!user) return null;

    if (isElevatedRole && ['Overview', 'Appointments', 'Reports', 'Ratings', 'Feedback'].includes(activeTab)) {
      return (
        <AdminContent
          viewerRole={user?.role || 'dean'}
          viewerProgram={pcProgram}
          activeSection={activeTab.toLowerCase()}
          onSectionChange={(sec, opts) => {
            const map = { overview: 'Overview', appointments: 'Appointments', reports: 'Reports', ratings: 'Ratings', feedback: 'Feedback' };
            if (opts?.apptStatus) setInitialApptStatus(opts.apptStatus);
            handleActiveTabSet(map[sec] || 'Overview');
          }}
          initialApptStatus={initialApptStatus}
          onClearInitialApptStatus={() => setInitialApptStatus(null)}
          onUnresolvedFlagsChange={setUnresolvedFlagsCount}
          focusRequestId={focusRequestId}
          onFocusHandled={() => setFocusRequestId(null)}
        />
      );
    }

    switch (activeTab) {
      case 'Dashboard':
        return <FacultyDashboardContent onTabChange={handleTabChange} />;
      case 'Calendar':
      case 'Schedule':
        return (
          <FacultyCalendarPage
            onTabChange={handleTabChange}
            role={user?.role}
            mode={isElevatedRole ? calendarViewMode : 'personal'}
            openBlockModalSignal={openBlockModalSignal}
            onStatusUpdated={setProfileStatus}
          />
        );
      case 'Requests':
        return <FacultyRequestsContent
          initialFilter={requestFilter}
          focusRequestId={focusRequestId}
          onFocusHandled={() => setFocusRequestId(null)}
        />;
      case 'About':
        return <FacultyAboutContent />;
      case 'Archive':
        return <ArchiveContent role="faculty" />;
      case 'Settings':
        return (
          <SharedSettingsContent
            role={isDeanRole ? 'dean' : isPCRole ? 'program_chair' : 'faculty'}
            profileData={profileData}
            userId={user?.id}
            userEmail={user?.email}
            textSize={textSize} setTextSize={setTextSize}
            accessibilityPrefs={accessibilityPrefs} updateAccessibilityPref={updateAccessibilityPref}
            onProfileSaved={handleProfileSaved}
            onTabChange={handleActiveTabSet}
          />
        );
      default:
        return isElevatedRole
          ? <AdminContent viewerRole={user?.role || 'dean'} viewerProgram={pcProgram} activeSection="overview" onSectionChange={(sec) => handleActiveTabSet(sec.charAt(0).toUpperCase() + sec.slice(1))} onUnresolvedFlagsChange={setUnresolvedFlagsCount} />
          : <FacultyDashboardContent onTabChange={handleTabChange} />;
    }
  };

  const isDeanRole = user?.role === 'dean' || user?.id === 'admin-bypass';
  const isPCRole = user?.role === 'program_chair';
  const isElevatedRole = isDeanRole || isPCRole;
  const isAdminSection = isElevatedRole && ['Overview', 'Appointments', 'Reports', 'Ratings', 'Feedback'].includes(activeTab);

  const mgmtNavItems = [
    { id: 'Overview',     icon: LayoutGrid,    label: 'Overview' },
    { id: 'Appointments', icon: CalendarCheck, label: 'Appointments' },
    { id: 'Reports',      icon: BarChart2,     label: 'Reports' },
    { id: 'Ratings',      icon: Star,          label: 'Ratings', badge: unresolvedFlagsCount },
    ...(isPCRole ? [{ id: 'Feedback', icon: MessageSquare, label: 'Feedback' }] : []),
  ];
  const teachingNavItems = [
    { id: 'Dashboard', icon: Layout,       label: 'Dashboard' },
    { id: 'Calendar',  icon: CalendarDays, label: 'Calendar' },
    { id: 'Requests',  icon: Clock,        label: 'Requests' },
  ];
  const navItems = isElevatedRole
    ? [...mgmtNavItems, ...teachingNavItems]
    : [
        { id: 'Dashboard', icon: Layout,       label: 'Dashboard' },
        { id: 'Calendar',  icon: CalendarDays, label: 'Calendar' },
        { id: 'Requests',  icon: Clock,        label: 'Requests' },
        { id: 'About',     icon: Info,         label: 'About' },
      ];

  const fullFormattedName = `${profilePrefix ? `${profilePrefix} ` : ''}${profileName || 'Faculty'}${profileSuffix ? `, ${profileSuffix}` : ''}`;
  const sidebarRoleSubtitle = isDeanRole ? 'Dean · Instructor' : isPCRole ? 'Program Chair · Instructor' : `${profileDept} Faculty`;
  const breadcrumbRoot = isAdminSection
    ? (isDeanRole ? 'College management' : 'Program management')
    : 'My teaching';

  return (
    <div className={`faculty-dashboard-wrapper text-${textSize} ${accessibilityPrefs.reducedMotion ? 'reduced-motion' : ''} ${accessibilityPrefs.dyslexicFont ? 'dyslexic-font' : ''}`}>
      <style>{facultyDashStyles}</style>

      {/* ── Sidebar ── */}
      <aside className={`fac-sidebar${isElevatedRole ? ' fac-sidebar-expanded' : ''}`}>
        <div className="fac-sidebar-brand">
          <img src={logo} alt="Askademic" />
          <div className="fac-sidebar-brand-text">
            <span className="fac-sidebar-brand-name">Askademic</span>
            <span className="fac-sidebar-brand-sub">Faculty &amp; Consultation System</span>
          </div>
        </div>

        {isElevatedRole ? (
          <>
            <div className="fac-section-label">
              {isDeanRole ? 'College management' : 'Program management'}
            </div>
            {mgmtNavItems.map(({ id, icon: Icon, label, badge }) => (
              <button
                key={id}
                data-label={label}
                className={`fac-nav-item ${activeTab === id ? 'active' : ''}`}
                onClick={() => handleActiveTabSet(id)}
              >
                <span className="fac-nav-icon"><Icon size={17} /></span>
                <span className="fac-nav-label">{label}</span>
                {badge > 0 && <span className="fac-nav-badge">{badge}</span>}
              </button>
            ))}

            <div className="fac-section-label" style={{ marginTop: '0.55rem' }}>
              Your instructor workplace
            </div>
            {teachingNavItems.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                data-label={label}
                className={`fac-nav-item ${activeTab === id ? 'active' : ''}`}
                onClick={() => handleActiveTabSet(id)}
              >
                <span className="fac-nav-icon"><Icon size={17} /></span>
                <span className="fac-nav-label">{label}</span>
              </button>
            ))}

            <div className="fac-callout-card">
              <p className="fac-callout-title">One account. Two roles.</p>
              <p className="fac-callout-body">
                {isDeanRole
                  ? 'Manage your college or your own consultations from here.'
                  : 'Manage your program or your own consultations from here.'}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="fac-section-label">Faculty Workplace</div>
            {navItems.map(({ id, icon: Icon }) => (
              <button
                key={id}
                data-label={id}
                className={`fac-nav-item ${activeTab === id ? 'active' : ''}`}
                onClick={() => handleActiveTabSet(id)}
              >
                <span className="fac-nav-icon"><Icon size={18} /></span>
                <span className="fac-nav-label">{id}</span>
              </button>
            ))}
          </>
        )}

        <div className="fac-sidebar-bottom">
          {isElevatedRole && (
            <button data-label="About" className={`fac-nav-item ${activeTab === 'About' ? 'active' : ''}`} onClick={() => handleActiveTabSet('About')}>
              <span className="fac-nav-icon"><Info size={17} /></span>
              <span className="fac-nav-label">About</span>
            </button>
          )}
          <button data-label="Terms & Policy" className="fac-nav-item" onClick={() => { setTermsReadOnly(true); setShowTerms(true); }}>
            <span className="fac-nav-icon"><FileText size={17} /></span>
            <span className="fac-nav-label">Terms &amp; Policy</span>
          </button>
          <button data-label="Settings" className={`fac-nav-item ${activeTab === 'Settings' ? 'active' : ''}`} onClick={() => handleActiveTabSet('Settings')}>
            <span className="fac-nav-icon"><Settings size={17} /></span>
            <span className="fac-nav-label">Settings</span>
          </button>
          <button data-label="Log Out" className="fac-nav-item" onClick={handleLogout} style={{ color: '#f87171' }}>
            <span className="fac-nav-icon"><LogOut size={17} /></span>
            <span className="fac-nav-label">Log Out</span>
          </button>

          <div className="fac-user-chip" onClick={openProfileModal} title="Edit Profile" role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && openProfileModal()}>
            <div className="fac-user-avatar" style={{ background: facAvatarColor }}>
              {getInitials(profileName)}
            </div>
            <div className="fac-user-chip-text">
              <p className="fac-user-name">{fullFormattedName}</p>
              <p className="fac-user-role">{sidebarRoleSubtitle}</p>
            </div>
          </div>
        </div>

      </aside>

      {/* ── Main area ── */}
      <div className={`fac-main-area${isAdminSection ? ' fac-main-admin' : ''}`}>

        {/* Desktop topbar */}
        <div className={`fac-topbar${isAdminSection ? ' fac-topbar-compact' : ''}`}>
          <div>
            {isAdminSection ? (
              <div className="fac-breadcrumb">
                <span>{breadcrumbRoot}</span>
                <span>/</span>
                <span className="fac-breadcrumb-current">{activeTab}</span>
              </div>
            ) : (
              <>
                <span style={{ fontWeight: 800, fontSize: '1.5rem', color: 'var(--text-primary)', letterSpacing: '-0.3px', lineHeight: 1.2 }}>
                  {activeTab === 'Dashboard'
                    ? `${(() => { const h = new Date().getHours(); return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'; })()}, ${profilePrefix ? `${profilePrefix} ` : ''}${(() => {
                        const n = (profileName || '').trim();
                        if (!n) return 'Faculty';
                        if (/program chair/i.test(n)) return 'Program Chair';
                        if (n.includes(',')) return (n.split(',')[1] || '').trim().split(' ')[0] || 'Faculty';
                        return n.split(' ')[0];
                      })()}!`
                    : activeTab === 'Terms' ? 'Terms & Policy' : activeTab}
                </span>
                <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px' }}>
                  {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                </div>
              </>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button className="fac-topbar-icon-btn" aria-label="Notifications" onClick={() => setIsNotifOpen(!isNotifOpen)} title="Notifications" style={{ position: 'relative' }}>
              <Bell size={22} />
              {unreadCount > 0 && (
                <span className="fac-notif-badge" style={{ top: 2, right: 2 }}>{unreadCount}</span>
              )}
            </button>
            {!isAdminSection && <div style={{ position: 'relative' }}>
              <button
                onClick={() => setIsStatusOpen(v => !v)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', padding: '0.55rem 1.1rem', borderRadius: 20, border: '1.5px solid var(--topbar-border, #e5e8f0)', background: 'var(--card-bg, #fff)', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer', fontFamily: 'inherit', transition: 'background 0.15s' }}
              >
                <span style={{ width: 11, height: 11, borderRadius: '50%', flexShrink: 0, display: 'inline-block', background: AVAILABILITY_COLORS[profileStatus] || AVAILABILITY_COLORS['Out of office'] }} />
                {profileStatus}
                <ChevronDown size={16} />
              </button>

              {isStatusOpen && (
                <>
                  {/* backdrop */}
                  <div onClick={() => setIsStatusOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 299 }} />
                  <div style={{
                    position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                    background: 'var(--card-bg,#fff)', border: '1.5px solid var(--border-color,#e5e8f0)',
                    borderRadius: 14, boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
                    zIndex: 300, width: 290, padding: '1rem 1.1rem 1rem',
                    fontFamily: 'inherit',
                  }}>
                    {/* Students see */}
                    <p style={{ margin: '0 0 0.25rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Students currently see</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: AVAILABILITY_COLORS[profileStatus] || AVAILABILITY_COLORS['Out of office'], flexShrink: 0 }} />
                      <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>{profileStatus}</span>
                    </div>

                    {/* Status options */}
                    <p style={{ margin: '0 0 0.45rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Your status (today only)</p>
                    {[
                      { label: 'Available',     color: AVAILABILITY_COLORS.Available },
                      { label: 'Busy',          color: AVAILABILITY_COLORS.Busy },
                      { label: 'In a meeting',  color: AVAILABILITY_COLORS['In a meeting'] },
                      { label: 'Out of office', color: AVAILABILITY_COLORS['Out of office'] },
                    ].map(opt => (
                      <div key={opt.label}
                        onClick={() => { setProfileStatus(opt.label); saveStatus(user?.id, opt.label); if (opt.label === 'Available') clearResetTimer(); toast.success(`Status set to ${opt.label}`); }}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem 0.3rem', cursor: 'pointer', borderRadius: 8, transition: 'background 0.12s' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-primary,#f0f2f8)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: opt.color, flexShrink: 0 }} />
                        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', flex: 1 }}>{opt.label}</span>
                        {profileStatus === opt.label && <span style={{ fontSize: '0.8rem', color: opt.color, fontWeight: 700 }}>✓</span>}
                      </div>
                    ))}

                    {/* Reset timer */}
                    <div style={{ height: 1, background: 'var(--border-color,#e5e8f0)', margin: '0.8rem 0' }} />
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Reset to available after</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', marginBottom: '0.9rem' }}>
                      {['End of day', '30 min', '1 hour', '2 hours'].map(t => (
                        <button key={t} onClick={() => handleSelectResetTimer(t)}
                          style={{ padding: '0.55rem 0.5rem', borderRadius: 10, border: '1.5px solid var(--border-color,#e5e8f0)', fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', background: resetTimer === t ? '#1a2d5a' : 'transparent', color: resetTimer === t ? '#fff' : 'var(--text-primary)' }}
                        >{t}</button>
                      ))}
                    </div>

                    {/* Out of office / Block dates shortcut */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsStatusOpen(false);
                        setCalendarViewMode('personal');
                        handleActiveTabSet('Calendar');
                        setOpenBlockModalSignal(s => s + 1);
                      }}
                      style={{
                        width: '100%', padding: '0.55rem 0.75rem', borderRadius: 9,
                        border: '1.5px solid var(--border-color,#e5e8f0)', background: 'var(--bg-primary,#f0f2f8)',
                        fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 700,
                        color: 'var(--text-primary)', cursor: 'pointer', marginBottom: '0.65rem', textAlign: 'left',
                      }}
                    >
                      Out of office / Block dates →
                    </button>

                    <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      Status only affects today. Future dates follow your weekly hours and blocked dates.
                    </p>
                  </div>
                </>
              )}
            </div>}
          </div>
        </div>

        {/* Mobile topbar */}
        <div className="fac-mobile-topbar">
          <button className="mobile-menu-btn" aria-label="Open menu" onClick={() => setIsMobileMenuOpen(true)} style={{ display: 'flex', padding: '0.2rem' }}>
            <Menu size={18} />
          </button>
          <span style={{ fontWeight: 900, fontSize: '0.88rem', color: 'var(--accent, #2e4a87)' }}>Askademic</span>
          <div style={{ display: 'flex', gap: '0.2rem', alignItems: 'center' }}>
            <button className="fac-topbar-icon-btn" aria-label="Notifications" onClick={() => setIsNotifOpen(!isNotifOpen)} style={{ position: 'relative' }}>
              <Bell size={16} />
              {unreadCount > 0 && <span className="fac-notif-badge" style={{ top: 0, right: 0 }}>{unreadCount}</span>}
            </button>
          </div>
        </div>

        {/* Scrollable content */}
        <main className={`faculty-main-content${activeTab === 'Calendar' ? ' fac-calendar-tab' : ''}${isAdminSection ? ' fac-content-admin' : ''}`}>
          <ErrorBoundary key={activeTab}>
            {renderContent()}
          </ErrorBoundary>
        </main>

        <div className="bottom-nav">
          {(isElevatedRole
            ? [{ id: 'Overview', icon: LayoutGrid }, { id: 'Appointments', icon: CalendarCheck }, { id: 'Dashboard', icon: Layout }, { id: 'Calendar', icon: CalendarDays }]
            : [{ id: 'Dashboard', icon: Layout }, { id: 'Calendar', icon: CalendarDays }, { id: 'Requests', icon: Clock }]
          ).map((item) => (
            <button key={item.id} className={`bottom-nav-item ${activeTab === item.id ? 'active' : ''}`} onClick={() => handleActiveTabSet(item.id)}>
              <item.icon size={20} />
              <span className="bottom-nav-text">{item.id}</span>
            </button>
          ))}
        </div>
      </div>

      {user?.id && (
        <NotificationCenter
          userId={user?.id}
          isOpen={isNotifOpen}
          onClose={() => setIsNotifOpen(false)}
          onUnreadChange={setUnreadCount}
          role={isDeanRole ? 'Dean' : isPCRole ? 'Program Chair' : 'Faculty'}
          onNotificationClick={(notif) => {
            if (notif.request_id) {
              setFocusRequestId(notif.request_id);
              const isTeachingNotif = ['new_request', 'cancelled', 'rescheduled'].includes(notif.type);
              if (isElevatedRole && isTeachingNotif) {
                handleActiveTabSet('Requests');
              } else if (isElevatedRole) {
                handleActiveTabSet('Ratings');
              } else {
                handleActiveTabSet('Requests');
              }
            }
          }}
        />
      )}

      <ProfileEditModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        onSaved={handleProfileSaved}
        role={isDeanRole ? 'dean' : isPCRole ? 'program_chair' : 'faculty'}
        userId={user?.id}
        initialData={profileData}
        forceComplete={false}
      />

      {showTerms && user?.id && (
        <TermsModal
          userId={user.id}
          readOnly={termsReadOnly}
          onAccepted={async () => {
            setShowTerms(false);
            if (!termsReadOnly) {
              localStorage.setItem(`gcas_tnc_${user.id}`, '1');
              try {
                await supabase.from('profiles').update({ tnc_accepted: true }).eq('id', user.id);
              } catch {/* DB column may not exist yet — localStorage flag still protects */}
            }
          }}
        />
      )}

      {showLogoutConfirm && (
        <LogoutConfirm
          onConfirm={confirmLogout}
          onCancel={() => !loggingOut && setShowLogoutConfirm(false)}
          loading={loggingOut}
        />
      )}

      {(isMobileMenuOpen || isDrawerClosing) && (
        <>
          <div className={`mobile-drawer-overlay${isDrawerClosing ? ' closing' : ''}`} onClick={closeDrawer} />
          <div className={`mobile-drawer${isDrawerClosing ? ' closing' : ''}`} onClick={e => e.stopPropagation()}>
            <div className="drawer-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <img src={logo} alt="Askademic" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                <span style={{ fontWeight: 900, fontSize: '1.2rem', color: '#fff' }}>Askademic</span>
              </div>
              <button className="mobile-drawer-close" aria-label="Close menu" onClick={closeDrawer} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer' }}>
                <CloseIcon size={26} />
              </button>
            </div>
            <div className="mobile-profile-section">
              <div style={{ width: 50, height: 50, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', overflow: 'hidden', background: facAvatarColor, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: '1.2rem', flexShrink: 0 }}>
                {getInitials(profileName)}
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem', color: '#fff' }}>
                  {fullFormattedName}
                </p>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)' }}>
                  {sidebarRoleSubtitle}
                </p>
              </div>
            </div>
            {/* Availability status picker */}
            <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: '0.75rem 1rem', marginBottom: '1.25rem' }}>
              <p style={{ margin: '0 0 0.5rem', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)' }}>Availability</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                {[
                  { label: 'Available',     color: AVAILABILITY_COLORS.Available },
                  { label: 'Busy',          color: AVAILABILITY_COLORS.Busy },
                  { label: 'In a meeting',  color: AVAILABILITY_COLORS['In a meeting'] },
                  { label: 'Out of office', color: AVAILABILITY_COLORS['Out of office'] },
                ].map(opt => (
                  <button key={opt.label}
                    onClick={() => { setProfileStatus(opt.label); saveStatus(user?.id, opt.label); if (opt.label === 'Available') clearResetTimer(); toast.success(`Status set to ${opt.label}`); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', background: profileStatus === opt.label ? 'rgba(255,255,255,0.12)' : 'none', border: 'none', borderRadius: 8, padding: '0.45rem 0.5rem', cursor: 'pointer', width: '100%', fontFamily: 'Outfit, sans-serif' }}
                  >
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: opt.color, flexShrink: 0 }} />
                    <span style={{ fontSize: '0.88rem', fontWeight: 600, color: profileStatus === opt.label ? '#fff' : 'rgba(255,255,255,0.6)', flex: 1, textAlign: 'left' }}>{opt.label}</span>
                    {profileStatus === opt.label && <span style={{ fontSize: '0.75rem', color: opt.color, fontWeight: 700 }}>✓</span>}
                  </button>
                ))}
              </div>

              {/* Advanced settings toggle */}
              <button
                onClick={() => setIsDrawerAdvOpen(v => !v)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(255,255,255,0.1)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'Outfit, sans-serif' }}
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(255,255,255,0.45)', letterSpacing: '0.04em' }}>Advanced settings</span>
                <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.35)', transition: 'transform 0.2s', display: 'inline-block', transform: isDrawerAdvOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
              </button>

              {isDrawerAdvOpen && (
                <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {/* Reset timer */}
                  <div>
                    <p style={{ margin: '0 0 0.4rem', fontSize: '0.7rem', color: 'rgba(255,255,255,0.45)', fontWeight: 600 }}>Reset to available after</p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                      {['End of day', '30 min', '1 hour', '2 hours'].map(t => (
                        <button key={t} onClick={() => handleSelectResetTimer(t)}
                          style={{ padding: '0.45rem 0.3rem', borderRadius: 8, border: '1.5px solid rgba(255,255,255,0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', background: resetTimer === t ? 'rgba(255,255,255,0.18)' : 'transparent', color: resetTimer === t ? '#fff' : 'rgba(255,255,255,0.5)' }}
                        >{t}</button>
                      ))}
                    </div>
                  </div>
                  {/* Out of office / Block dates shortcut */}
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarViewMode('personal');
                      handleActiveTabSet('Calendar');
                      setOpenBlockModalSignal(s => s + 1);
                      closeDrawer();
                    }}
                    style={{ width: '100%', padding: '0.5rem 0.65rem', borderRadius: 8, border: '1.5px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', color: '#fff', textAlign: 'left' }}
                  >
                    Out of office / Block dates →
                  </button>
                </div>
              )}
            </div>
            <div className="drawer-links">
              {navItems.map(({ id, icon: Icon }) => (
                <button key={id} className={`drawer-link ${activeTab === id ? 'active' : ''}`} onClick={() => { handleActiveTabSet(id); closeDrawer(); }}>
                  <Icon size={20} /> <span>{id}</span>
                </button>
              ))}
              <button className="drawer-link" onClick={() => { handleActiveTabSet('Settings'); closeDrawer(); }}>
                <Settings size={20} /> <span>Settings</span>
              </button>
              <button className="drawer-link" onClick={() => { openProfileModal(); closeDrawer(); }}>
                <User size={20} /> <span>Edit Profile</span>
              </button>
              <button className="drawer-link" onClick={() => { setTermsReadOnly(true); setShowTerms(true); closeDrawer(); }}>
                <FileText size={20} /> <span>Terms &amp; Policy</span>
              </button>
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', marginTop: '1rem', paddingTop: '1rem' }}>
              <button onClick={handleLogout}
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', width: '100%', background: 'none', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', padding: '0.75rem 0.8rem', borderRadius: '10px', cursor: 'pointer', fontSize: '1rem', fontWeight: 600, fontFamily: 'Outfit, sans-serif', marginTop: '0.5rem' }}>
                <LogOut size={20} /> Log Out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default FacultyDashboard;
