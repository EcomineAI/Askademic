import { useState, useEffect, useMemo, createContext, useContext, createElement } from 'react';
import { supabase } from '../supabase/supabase';
import { formatNameFromEmail } from '../utils/authUtils';
import { ALL_ROLES } from '../utils/constants';

export const markManualLogout = () => {
  try { sessionStorage.setItem('askademic_logout_reason', 'manual'); } catch { /* ignore */ }
};

// Clear per-role UI state when the signed-in user changes
const clearStaleTabState = (currentUserId) => {
  const lastUid = localStorage.getItem('askademic_last_uid');
  if (lastUid && lastUid !== currentUserId) {
    localStorage.removeItem('gcas_student_tab');
    localStorage.removeItem('gcas_faculty_tab');
  }
  if (currentUserId) localStorage.setItem('askademic_last_uid', currentUserId);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROFILE_TIMEOUT_MS = 10000;
const RETRY_WHILE_WAITING_MS = 5000;
const RETRY_IN_BACKGROUND_MS = 20000;

// Last known profile per user, so a weak connection never logs anyone out or changes their role.
// Only used for routing and display; every data read and write is still checked by the database.
const cacheKey = (uid) => `askademic_profile_${uid}`;
const readCachedProfile = (uid) => {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    const cached = raw ? JSON.parse(raw) : null;
    return cached && ALL_ROLES.includes(cached.role) ? cached : null;
  } catch {
    return null;
  }
};
const removeCachedProfile = (uid) => {
  try { if (uid) localStorage.removeItem(cacheKey(uid)); } catch { /* ignore */ }
};
const writeCachedProfile = (uid, profile) => {
  try {
    localStorage.setItem(cacheKey(uid), JSON.stringify({
      role: profile.role,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url,
      is_active: profile.is_active,
    }));
  } catch { /* storage full or blocked: the live profile still works */ }
};

const hasStoredSession = () => {
  try {
    return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k));
  } catch {
    return false;
  }
};

const isNetworkError = (error) =>
  !navigator.onLine ||
  [0, 502, 503, 504].includes(error?.status) ||
  /fetch|network|timeout|load failed|connection/i.test(`${error?.message || ''} ${error?.details || ''}`);

// failed = we could not reach Supabase (timeout or network error), which is different from "no profile row".
// Any other error (for example a revoked login) is reported as `error` so it is not retried forever.
const fetchProfile = async (userId) => {
  if (!userId || !UUID_RE.test(userId)) return { profile: null, failed: false };
  try {
    const query = supabase
      .from('profiles')
      .select('role, full_name, avatar_url, is_active')
      .eq('id', userId)
      .maybeSingle();

    const timeout = new Promise(resolve =>
      setTimeout(() => resolve({ data: null, error: { message: 'timeout' } }), PROFILE_TIMEOUT_MS)
    );

    const res = await Promise.race([query, timeout]);
    if (res?.error) return isNetworkError(res.error) ? { profile: null, failed: true } : { profile: null, failed: false, error: res.error };
    return { profile: res?.data || null, failed: false };
  } catch {
    return { profile: null, failed: true };
  }
};

const buildUser = (sessionUser, profile) => {
  const meta = sessionUser.user_metadata || {};
  const oauthAvatar = meta.avatar_url || meta.picture || null;
  return {
    ...sessionUser,
    role: profile?.role || 'student', // only reached when the profile row really does not exist
    displayName: profile?.full_name || formatNameFromEmail(sessionUser.email),
    avatarUrl: oauthAvatar || profile?.avatar_url || null,
    isActive: profile?.is_active !== false,
  };
};

const processUser = async (sessionUser) => {
  if (!sessionUser) return null;
  const { profile, failed, error } = await fetchProfile(sessionUser.id);

  if (error) {
    const cached = readCachedProfile(sessionUser.id);
    if (cached) return { ...buildUser(sessionUser, cached), fromCache: true };
    throw error;
  }

  if (failed) {
    const cached = readCachedProfile(sessionUser.id);
    if (cached) return { ...buildUser(sessionUser, cached), fromCache: true };
    const err = new Error('profile unavailable');
    err.code = 'PROFILE_UNAVAILABLE';
    throw err;
  }

  if (profile) writeCachedProfile(sessionUser.id, profile);
  return buildUser(sessionUser, profile);
};

const useAuthState = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let latestToken = 0; // monotonically increases, so stale resolves lose
    let currentUserId = null; // track the active user so token-refresh SIGNED_IN events don't wipe state
    let settled = false;
    let retryTimer = null;
    let pendingRetry = null; // { sessionUser, source } waiting for the connection to come back

    const sameUser = (a, b) =>
      !!a && !!b && a.id === b.id && a.role === b.role && a.displayName === b.displayName &&
      a.avatarUrl === b.avatarUrl && a.isActive === b.isActive && !!a.fromCache === !!b.fromCache;

    const finishLoading = () => {
      settled = true;
      setLoading(false);
    };

    const scheduleRetry = (sessionUser, source, delay) => {
      clearTimeout(retryTimer);
      pendingRetry = { sessionUser, source };
      retryTimer = setTimeout(() => {
        if (cancelled) return;
        pendingRetry = null;
        if (currentUserId && sessionUser?.id !== currentUserId) return;
        applyUser(sessionUser, source);
      }, delay);
    };

    const applyUser = async (sessionUser, source) => {
      const myToken = ++latestToken;
      clearTimeout(retryTimer);
      pendingRetry = null;
      try {
        const processed = sessionUser ? await processUser(sessionUser) : null;
        if (cancelled || myToken !== latestToken) return;
        clearStaleTabState(processed?.id ?? null);
        currentUserId = processed?.id ?? null;
        setUser(prev => (sameUser(prev, processed) ? prev : processed));
        finishLoading();
        if (processed?.fromCache) scheduleRetry(sessionUser, 'refresh', RETRY_IN_BACKGROUND_MS);
      } catch (e) {
        if (cancelled || myToken !== latestToken) return;
        if (e?.code === 'PROFILE_UNAVAILABLE') {
          // Weak or no connection and nothing cached yet: keep waiting and retrying, never sign out
          scheduleRetry(sessionUser, source, RETRY_WHILE_WAITING_MS);
          return;
        }
        console.error(`[useAuth] (${source}) error`, e);
        finishLoading();
      }
    };

    // Retry immediately when the browser says the connection is back
    const handleOnline = () => {
      if (cancelled || !pendingRetry) return;
      clearTimeout(retryTimer);
      const { sessionUser, source } = pendingRetry;
      pendingRetry = null;
      applyUser(sessionUser, source);
    };
    window.addEventListener('online', handleOnline);

    // Safety net only for visitors with no saved login: never send a logged-in user to the login page on a slow network
    const hardTimeout = setTimeout(() => {
      if (!cancelled && !settled && !hasStoredSession()) {
        console.warn('[useAuth] hard timeout — forcing loading=false');
        finishLoading();
      }
    }, PROFILE_TIMEOUT_MS);

    // Initial session check. An error here means the token could not be refreshed over the network,
    // so wait and try again instead of treating it as logged out.
    let initialRetry = null;
    const loadInitial = () => {
      supabase.auth.getSession().then(({ data: { session }, error }) => {
        if (cancelled) return;
        if (error && !session && hasStoredSession()) {
          initialRetry = setTimeout(loadInitial, RETRY_WHILE_WAITING_MS);
          return;
        }
        applyUser(session?.user ?? null, 'initial');
      }).catch(() => {
        if (!cancelled) initialRetry = setTimeout(loadInitial, RETRY_WHILE_WAITING_MS);
      });
    };
    loadInitial();

    // Auth state subscription (handles login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled || event === 'INITIAL_SESSION') return;
      if (event === 'SIGNED_OUT') {
        latestToken++;
        clearTimeout(retryTimer);
        pendingRetry = null;
        try {
          if (currentUserId && sessionStorage.getItem('askademic_logout_reason') !== 'manual') {
            sessionStorage.setItem('askademic_logout_reason', 'session_expired');
          }
        } catch { /* ignore */ }
        removeCachedProfile(currentUserId);
        currentUserId = null;
        clearStaleTabState(null);
        setUser(null);
        finishLoading();
        return;
      }
      if (event === 'SIGNED_IN') {
        const incomingId = session?.user?.id ?? null;
        // Only wipe state when the user actually changed (real account switch).
        // Token refreshes fire SIGNED_IN for the same user — don't blank the UI for those.
        if (incomingId && incomingId !== currentUserId) {
          clearTimeout(retryTimer);
          pendingRetry = null;
          setUser(null);
          setLoading(true);
        } else {
          applyUser(session?.user ?? null, event);
          return;
        }
      }
      applyUser(session?.user ?? null, event);
    });

    return () => {
      cancelled = true;
      clearTimeout(hardTimeout);
      clearTimeout(retryTimer);
      clearTimeout(initialRetry);
      window.removeEventListener('online', handleOnline);
      subscription.unsubscribe();
    };
  }, []);

  return useMemo(() => ({ user, loading }), [user, loading]);
};

// One shared login state for the whole app, so switching tabs never re-checks the session or profile
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) =>
  createElement(AuthContext.Provider, { value: useAuthState() }, children);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};
