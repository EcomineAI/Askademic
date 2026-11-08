import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const ProtectedRoute = ({ children, allowedRole }) => {
  const { user, loading } = useAuth();
  const { isOnline } = useNetworkStatus();

  if (loading) {
    return (
      <div style={{
        position: 'fixed', inset: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1.2rem',
        background: '#f0f2f8',
      }}>
        <style>{`
          @keyframes pr-spin { to { transform: rotate(360deg); } }
          .pr-spinner {
            width: 80px; height: 80px;
            border-radius: 50%;
            border: 7px solid rgba(26,45,90,0.15);
            border-top-color: #1a2d5a;
            animation: pr-spin 0.8s linear infinite;
          }
        `}</style>
        <div className="pr-spinner" />
        {!isOnline && (
          <p role="status" style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: '#1a2d5a', textAlign: 'center', padding: '0 1rem' }}>
            No connection. Reconnecting… you'll stay signed in.
          </p>
        )}
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (user.role !== allowedRole) {
    const dest = user.role === 'student' ? '/student'
      : user.role === 'dean' ? '/dean'
      : user.role === 'program_chair' ? '/program-chair'
      : '/faculty';
    return <Navigate to={dest} replace />;
  }

  return children;
};

export default ProtectedRoute;
