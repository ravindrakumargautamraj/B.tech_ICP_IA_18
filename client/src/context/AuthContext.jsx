import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import {
  clearAuthToken,
  getAuthToken,
  getMe,
  loginUser,
  logoutUser,
  registerUser,
  setAuthToken
} from '../services/api.js';
import { navigateTo } from '../utils/router.js';

const AuthContext = createContext(null);

function consumeOAuthHashToken() {
  if (typeof window === 'undefined') return '';
  const hash = window.location.hash || '';
  if (!hash.startsWith('#token=')) return '';
  let oauthToken = '';
  try {
    oauthToken = decodeURIComponent(hash.slice('#token='.length)).trim();
  } catch {
    oauthToken = hash.slice('#token='.length).trim();
  }
  if (oauthToken) {
    setAuthToken(oauthToken);
    window.history.replaceState(null, '', window.location.pathname || '/');
  }
  return oauthToken;
}

function readInitialToken() {
  return consumeOAuthHashToken() || getAuthToken();
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => readInitialToken());
  const [loading, setLoading] = useState(() => Boolean(token));
  const [authError, setAuthError] = useState('');

  const refreshUser = useCallback(async () => {
    const hashToken = consumeOAuthHashToken();
    const activeToken = hashToken || getAuthToken();
    if (!activeToken) {
      setToken('');
      setUser(null);
      setAuthError('');
      setLoading(false);
      return null;
    }
    setLoading(true);
    setAuthError('');
    try {
      const me = await getMe();
      setToken(activeToken);
      setUser(me);
      return me;
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        clearAuthToken();
        setToken('');
      }
      setUser(null);
      setAuthError(err?.message || 'Unable to verify your session.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setAuthError('');
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload);
    setAuthError('');
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setAuthError('');
    setToken('');
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      authError,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'ADMIN',
      login,
      register,
      logout,
      refreshUser
    }),
    [token, user, loading, authError, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function ProtectedRoute({ requiredRole, children }) {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return (
      <div className="state-card" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <h3>Restoring your session…</h3>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="guard-card" role="region" aria-label="Authentication required">
        <div className="guard-icon">
          <Lock size={24} aria-hidden="true" />
        </div>
        <h2>Sign in required</h2>
        <p>Sign in with your creator or admin account to access this workspace.</p>
        <div className="guard-actions">
          <button type="button" className="btn-primary" onClick={() => navigateTo('/login')}>
            Go to Sign In
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/signup')}>
            Create Account
          </button>
        </div>
      </section>
    );
  }

  if (requiredRole && user?.role !== requiredRole) {
    return (
      <section className="guard-card" role="alert">
        <div className="guard-icon guard-icon-warn">
          <ShieldAlert size={24} aria-hidden="true" />
        </div>
        <h2>Access restricted</h2>
        <p>
          This page requires <strong>{requiredRole}</strong> permissions. Your account role is{' '}
          <strong>{user?.role || 'CREATOR'}</strong>.
        </p>
        <div className="guard-actions">
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/app')}>
            Return to Dashboard
          </button>
        </div>
      </section>
    );
  }

  return children;
}
