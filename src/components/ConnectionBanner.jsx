import React, { useEffect, useRef } from 'react';
import { WifiOff } from 'lucide-react';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { toast } from '../supabase/ux';

const ConnectionBanner = () => {
  const { isOnline } = useNetworkStatus();
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      toast.success('Connection restored — syncing latest data.');
    }
  }, [isOnline]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        background: '#fef3c7',
        color: '#92400e',
        borderBottom: '1px solid #fde68a',
        padding: '0.55rem 1rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        fontSize: '0.84rem',
        fontWeight: 700,
        fontFamily: "'Outfit', system-ui, sans-serif",
        boxShadow: '0 2px 10px rgba(0,0,0,0.08)',
      }}
    >
      <WifiOff size={16} aria-hidden="true" />
      <span>No internet connection — reconnecting automatically. You&apos;ll stay signed in.</span>
    </div>
  );
};

export default ConnectionBanner;
