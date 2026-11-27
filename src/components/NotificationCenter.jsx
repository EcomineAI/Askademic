import React, { useState, useEffect, useRef } from 'react';
import { Bell, X, Check, Calendar, AlertTriangle, Clock, Trash2 } from 'lucide-react';
import { supabase } from '../supabase/supabase';
import { formatTimeAgo, getInitials } from '../utils/dateUtils';
import { toast, logError } from '../supabase/ux';
import { STATUS_COLOR_HEX } from '../utils/constants';

const TYPE_META = {
  approved:             { label: 'Request approved',         icon: <Check  size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Approved },
  declined:             { label: 'Request declined',         icon: <X      size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Declined },
  cancelled:            { label: 'Appointment cancelled',    icon: <X      size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Cancelled },
  new_request:          { label: 'New consultation request', icon: <Calendar size={14} color="#fff" />, iconBg: '#2e4a87' },
  completed:            { label: 'Consultation closed',      icon: <Check  size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Completed },
  follow_up:            { label: 'Follow-up scheduled',      icon: <Calendar size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX['Follow-up'] },
  expired:              { label: 'Request expired',          icon: <Clock  size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Expired },
  pc_report:            { label: 'Concern flagged',          icon: <AlertTriangle size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Pending },
  dean_intervention:    { label: 'Dean intervention note',   icon: <Check size={14} color="#fff" />, iconBg: '#2e4a87' },
  institution_closed:   { label: 'Institution closed',       icon: <AlertTriangle size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.InstitutionClosed },
  institution_reopened: { label: 'Institution reopened',     icon: <Check size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Approved },
};

const getTypeMeta = (type) =>
  TYPE_META[type] || { label: 'Notification', icon: <AlertTriangle size={14} color="#fff" />, iconBg: STATUS_COLOR_HEX.Pending };

// Extract the person's name from the notification message
// e.g. "Your consultation request with Dr. Riya Labitan has been approved!" → "Dr. Riya Labitan"
// e.g. "John Doe requested a consultation on Monday at 8:00" → "John Doe"
const extractNameFromMessage = (msg = '') => {
  let m = msg.match(/with\s+([A-Za-z][A-Za-z.\s]+?)\s+(has been|was declined|has been marked)/);
  if (m) return m[1].trim();
  m = msg.match(/^([A-Za-z][A-Za-z.\s]+?)\s+requested/);
  if (m) return m[1].trim();
  m = msg.match(/^([A-Za-z][A-Za-z.\s]+?)\s+cancelled/);
  if (m) return m[1].trim();
  return null;
};

const AVATAR_COLORS = ['#2e4a87','#7c3aed','#0891b2','#0d9488','#d97706','#db2777','#059669','#dc2626'];
const nameToColor = (name = '') => AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];

const requestPushPermission = () => {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
};

const showOsNotification = (notif) => {
  if (!('serviceWorker' in navigator) || Notification.permission !== 'granted') return;
  navigator.serviceWorker.ready.then(reg => {
    reg.showNotification(getTypeMeta(notif.type).label, {
      body: notif.message,
      icon: '/logo.png',
      badge: '/logo.png',
    });
  }).catch(() => {});
};

const playNotifSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    [[660, 0, 0.18], [880, 0.13, 0.22]].forEach(([freq, delay, dur]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(0.22, now + delay + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* ignore */ }
};

const NotificationCenter = ({ userId, isOpen, onClose, role = 'Student', onNotificationClick, onUnreadChange }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading]             = useState(true);
  const [filter, setFilter]               = useState('All');
  const [confirmClear, setConfirmClear]   = useState(false);
  const [clearing, setClearing]           = useState(false);
  const seenNotifIdsRef                   = useRef(new Set());
  const onNotificationClickRef            = useRef(onNotificationClick);
  const onUnreadChangeRef                 = useRef(onUnreadChange);

  useEffect(() => {
    onNotificationClickRef.current = onNotificationClick;
  }, [onNotificationClick]);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
  }, [onUnreadChange]);

  useEffect(() => { if (!isOpen) setConfirmClear(false); }, [isOpen]);

  useEffect(() => {
    if (!userId) return;
    requestPushPermission();
    const pushChannel = supabase
      .channel(`push-notif-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        async (payload) => {
          const n = payload.new;
          showOsNotification(n);
          playNotifSound();
          if (n?.id && !seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            const meta = getTypeMeta(n.type);
            const toastFn =
              n.type === 'approved' || n.type === 'institution_reopened'
                ? toast.success
                : n.type === 'declined' || n.type === 'cancelled' || n.type === 'institution_closed'
                  ? toast.error
                  : n.type === 'pc_report' || n.type === 'expired'
                    ? toast.warning
                    : toast.info;
            toastFn(meta.label, {
              description: n.message,
              duration: 6000,
              action: {
                label: 'View',
                onClick: () => {
                  markAsRead(n.id);
                  onNotificationClickRef.current?.(n);
                },
              },
            });
          }
          let senderProfile = null;
          if (n.sender_id) {
            const { data } = await supabase.from('profiles').select('id, avatar_url, avatar_color, full_name').eq('id', n.sender_id).single();
            senderProfile = data || null;
          }
          setNotifications(prev => [{ ...n, senderProfile }, ...prev]);
          if (!n?.is_read) {
            onUnreadChangeRef.current?.(c => (typeof c === 'number' ? c + 1 : 1));
          }
        })
      .subscribe();
    return () => { supabase.removeChannel(pushChannel); };
  }, [userId]);

  useEffect(() => {
    if (!isOpen || !userId) return;
    const fetch = async () => {
      const { data, error } = await supabase
        .from('notifications').select('*').eq('user_id', userId)
        .order('created_at', { ascending: false }).limit(20);
      if (!error && data) {
        const senderIds = [...new Set(data.map(n => n.sender_id).filter(Boolean))];
        let profileMap = {};
        if (senderIds.length > 0) {
          const { data: profiles } = await supabase
            .from('profiles').select('id, avatar_url, avatar_color, full_name').in('id', senderIds);
          (profiles || []).forEach(p => { profileMap[p.id] = p; });
        }
        setNotifications(data.map(n => ({ ...n, senderProfile: profileMap[n.sender_id] || null })));
        if (data.length === 0) {
          onUnreadChangeRef.current?.(0);
        } else if (data.length < 20) {
          onUnreadChangeRef.current?.(data.filter(n => !n.is_read).length);
        }
      }
      setLoading(false);
    };
    fetch();
  }, [isOpen, userId]);

  const markAsRead = async (id) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications(prev => {
      const target = prev.find(n => n.id === id);
      if (target && !target.is_read) {
        onUnreadChangeRef.current?.(c => Math.max(0, (typeof c === 'number' ? c : 0) - 1));
      }
      return prev.map(n => n.id === id ? { ...n, is_read: true } : n);
    });
  };

  const markAllAsRead = async () => {
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    onUnreadChangeRef.current?.(0);
  };

  const clearAll = async () => {
    setClearing(true);
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
    const { error } = await supabase.from('notifications').delete().eq('user_id', userId);
    setClearing(false);
    setConfirmClear(false);
    if (error) { logError('[notif] clear failed:', error); toast.error('Could not clear notifications.'); return; }
    setNotifications([]);
    onUnreadChangeRef.current?.(0);
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter(n => !n.is_read).length;
  const displayed   = filter === 'Unread' ? notifications.filter(n => !n.is_read) : notifications;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent', zIndex: 1500 }} onClick={onClose}>
      <style>{`
        @keyframes ncSlideIn {
          from { transform: translateY(-8px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }

        /* ── Panel (mobile-first) ── */
        .nc-panel {
          position: fixed;
          top: calc(58px + env(safe-area-inset-top, 0px)); left: 0.75rem; right: 0.75rem;
          width: auto; max-height: 310px; max-height: min(70dvh, 480px);
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #e5e8f0);
          border-radius: 14px;
          box-shadow: 0 8px 40px rgba(0,0,0,0.18);
          display: flex; flex-direction: column;
          overflow: hidden;
          animation: ncSlideIn 0.2s ease;
          font-family: 'Outfit', sans-serif;
        }

        /* Header */
        .nc-header { padding: 0.55rem 0.75rem 0 0.75rem; background: var(--card-bg, #fff); }
        .nc-title { font-size: 0.75rem; font-weight: 800; color: var(--text-primary, #1a2d5a); margin: 0 0 0.3rem 0; }
        .nc-title-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
        .nc-icon-btn { display: flex; align-items: center; justify-content: center; padding: 4px; margin: -0.3rem -0.2rem 0 0; border: none; border-radius: 6px; background: none; color: var(--text-muted, #9ca3af); cursor: pointer; transition: color 0.15s, background 0.15s; }
        .nc-icon-btn:hover { color: #dc2626; background: rgba(220,38,38,0.08); }
        .nc-confirm-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 0.6rem; padding: 0.35rem 0.55rem; margin-bottom: 0.4rem; border-radius: 8px; background: rgba(220,38,38,0.06); }
        .nc-tabs { display: flex; align-items: center; gap: 0.3rem; padding-bottom: 0.4rem; border-bottom: 1px solid var(--border-color, #e5e8f0); }
        .nc-mark-all-top { margin-left: auto; color: #2e4a87; }
        .nc-tab { padding: 0.12rem 0.55rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700; cursor: pointer; border: 1.5px solid transparent; font-family: inherit; transition: all 0.15s; }
        .nc-tab.active { background: #1a2d5a; color: #fff; border-color: #1a2d5a; }
        .nc-tab.inactive { background: transparent; color: var(--text-primary, #1a2d5a); border-color: var(--border-color, #d1d5db); }
        .nc-tab.inactive:hover { border-color: #1a2d5a; }

        /* List */
        .nc-list { flex: 1; overflow-y: auto; scrollbar-width: none; }
        .nc-list::-webkit-scrollbar { display: none; }
        .nc-item {
          display: flex; align-items: center; gap: 0.5rem;
          padding: 0.45rem 0.75rem;
          border-bottom: 1px solid var(--border-color, #e5e8f0);
          cursor: pointer; transition: background 0.15s;
          background: var(--card-bg, #fff);
        }
        .nc-item:last-child { border-bottom: none; }
        .nc-item:hover { background: var(--bg-primary, #f0f2f8); }
        .nc-item.unread { background: #eef3fb; }

        /* Avatar */
        .nc-avatar { width: 28px; height: 28px; border-radius: 50%; background: #b2e0e0; flex-shrink: 0; position: relative; display: flex; align-items: center; justify-content: center; }
        .nc-avatar-icon { width: 12px; height: 12px; border-radius: 50%; position: absolute; bottom: 0; right: 0; display: flex; align-items: center; justify-content: center; border: 1px solid var(--card-bg, #fff); }

        /* Content */
        .nc-body { flex: 1; min-width: 0; }
        .nc-label { font-size: 0.75rem; font-weight: 700; color: var(--text-primary, #1a2d5a); margin: 0 0 0.08rem 0; }
        .nc-msg { font-size: 0.75rem; color: var(--text-secondary, #4b5563); line-height: 1.35; margin: 0 0 0.08rem 0; white-space: normal; overflow-wrap: anywhere; }
        .nc-time { font-size: 0.75rem; color: var(--text-muted, #9ca3af); margin: 0; }

        /* Unread dot */
        .nc-dot { width: 6px; height: 6px; border-radius: 50%; background: #1a2d5a; flex-shrink: 0; }

        /* Footer */
        .nc-footer {
          padding: 0.5rem;
          border-top: 1px solid var(--border-color, #e5e8f0);
          background: var(--card-bg, #fff);
          display: flex; align-items: center; justify-content: center;
          gap: 1rem;
        }
        .nc-view-all { font-size: 0.75rem; font-weight: 700; color: #1a2d5a; background: none; border: none; cursor: pointer; font-family: inherit; text-decoration: none; }
        .nc-view-all:hover { text-decoration: underline; }
        .nc-mark-all { font-size: 0.75rem; font-weight: 600; color: var(--text-muted, #9ca3af); background: none; border: none; cursor: pointer; font-family: inherit; }
        .nc-mark-all:hover { color: var(--text-primary, #1a2d5a); }
        .nc-clear-confirm { font-size: 0.75rem; font-weight: 600; color: var(--text-secondary, #6b7280); }
        .nc-clear-yes { font-size: 0.75rem; font-weight: 700; color: #dc2626; background: none; border: none; cursor: pointer; font-family: inherit; }
        .nc-clear-yes:disabled { opacity: 0.5; cursor: default; }
        .nc-empty { padding: 1.5rem 1rem; text-align: center; color: var(--text-muted, #6b7280); font-size: 0.75rem; }
        @media (pointer: coarse) {
          .nc-icon-btn { min-width: 44px; min-height: 44px; margin: -0.5rem -0.5rem 0 0; }
          .nc-tab, .nc-mark-all, .nc-clear-yes, .nc-view-all { min-height: 44px; }
          .nc-tab, .nc-mark-all, .nc-clear-yes { padding-left: 0.9rem; padding-right: 0.9rem; }
          .nc-tabs, .nc-confirm-bar, .nc-footer { gap: 0.5rem; }
        }

        /* ── Desktop overrides ── */
        @media (min-width: 769px) {
          .nc-panel { top: 72px; left: auto; right: 80px; width: 380px; max-height: 560px; border-radius: 18px; }
          .nc-header { padding: 1.1rem 1.2rem 0 1.2rem; }
          .nc-title { font-size: 1.15rem; margin-bottom: 0.8rem; }
          .nc-tabs { padding-bottom: 0.85rem; gap: 0.5rem; }
          .nc-tab { padding: 0.3rem 1.1rem; font-size: 0.82rem; }
          .nc-item { padding: 0.9rem 1.2rem; gap: 0.85rem; align-items: flex-start; }
          .nc-avatar { width: 46px; height: 46px; }
          .nc-avatar-icon { width: 20px; height: 20px; border-width: 2px; }
          .nc-label { font-size: 0.88rem; margin-bottom: 0.2rem; }
          .nc-msg { font-size: 0.78rem; line-height: 1.45; white-space: normal; }
          .nc-time { font-size: 0.7rem; }
          .nc-dot { width: 10px; height: 10px; margin-top: 4px; }
          .nc-footer { padding: 0.9rem; }
          .nc-view-all { font-size: 0.9rem; }
          .nc-mark-all { font-size: 0.78rem; }
          .nc-clear-confirm, .nc-clear-yes { font-size: 0.78rem; }
          .nc-empty { padding: 3rem 1rem; font-size: 0.85rem; }
        }
        @media (pointer: fine) and (min-width: 769px) and (max-height: 760px) {
          .nc-panel { top: 64px; max-height: min(560px, calc(100vh - 80px)); }
        }
      `}</style>

      <div className="nc-panel" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="nc-header">
          <div className="nc-title-row">
            <p className="nc-title">{role} Notifications</p>
            {notifications.length > 0 && !confirmClear && (
              <button className="nc-icon-btn" onClick={() => setConfirmClear(true)} title="Clear all" aria-label="Clear all notifications">
                <Trash2 size={15} />
              </button>
            )}
          </div>
          {confirmClear && (
            <div className="nc-confirm-bar" role="alert">
              <span className="nc-clear-confirm">Clear all your notifications?</span>
              <button className="nc-clear-yes" onClick={clearAll} disabled={clearing}>{clearing ? 'Clearing…' : 'Yes, clear'}</button>
              <button className="nc-mark-all" onClick={() => setConfirmClear(false)} disabled={clearing}>Cancel</button>
            </div>
          )}
          <div className="nc-tabs">
            <button className={`nc-tab ${filter === 'All' ? 'active' : 'inactive'}`} onClick={() => setFilter('All')}>All</button>
            <button className={`nc-tab ${filter === 'Unread' ? 'active' : 'inactive'}`} onClick={() => setFilter('Unread')}>
              Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
            {unreadCount > 0 && <button className="nc-mark-all nc-mark-all-top" onClick={markAllAsRead}>Mark all as read</button>}
          </div>
        </div>

        {/* List */}
        <div className="nc-list">
          {loading ? (
            <div className="nc-empty">Loading…</div>
          ) : displayed.length === 0 ? (
            <div className="nc-empty">
              <Bell size={36} style={{ opacity: 0.2, marginBottom: '0.75rem', display: 'block', margin: '0 auto 0.75rem' }} />
              {filter === 'Unread' ? 'No unread notifications' : 'No notifications yet'}
            </div>
          ) : (
            displayed.map(notif => {
              const meta = getTypeMeta(notif.type);
              return (
                <div
                  key={notif.id}
                  className={`nc-item${!notif.is_read ? ' unread' : ''}`}
                  style={{ cursor: notif.request_id && onNotificationClick ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (!notif.is_read) markAsRead(notif.id);
                    if (onNotificationClick) {
                      onNotificationClick(notif);
                      if (onClose) onClose();
                    }
                  }}
                >
                  {(() => {
                    const senderName = notif.senderProfile?.full_name || extractNameFromMessage(notif.message);
                    const savedColor = notif.senderProfile?.avatar_color || null;
                    const avatarColor = savedColor || nameToColor(senderName || '');
                    return (
                      <div className="nc-avatar" style={{ background: avatarColor }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#fff' }}>
                          {senderName ? getInitials(senderName.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s*/i, '').trim()) : '?'}
                        </span>
                        <div className="nc-avatar-icon" style={{ background: meta.iconBg }}>
                          {meta.icon}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="nc-body">
                    <p className="nc-label">{meta.label}</p>
                    <p className="nc-msg">{notif.message}</p>
                    <p className="nc-time">{formatTimeAgo(notif.created_at)}</p>
                  </div>

                  {!notif.is_read && <div className="nc-dot" />}
                </div>
              );
            })
          )}
        </div>


      </div>
    </div>
  );
};

export default NotificationCenter;
