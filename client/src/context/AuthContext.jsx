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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getAuthToken());
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()));

  const refreshUser = useCallback(async () => {
    const activeToken = getAuthToken();
    if (!activeToken) {
      setToken('');
      setUser(null);
      setLoading(false);
      return null;
    }
    setLoading(true);
    try {
      const me = await getMe();
      setToken(activeToken);
      setUser(me);
      return me;
    } catch {
      clearAuthToken();
      setToken('');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash || '' : '';
    if (hash.startsWith('#token=')) {
      const oauthToken = decodeURIComponent(hash.slice('#token='.length));
      if (oauthToken) {
        setAuthToken(oauthToken);
        setToken(oauthToken);
        window.history.replaceState(null, '', window.location.pathname || '/');
      }
    }
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload);
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setToken('');
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'ADMIN',
      login,
      register,
      logout,
      refreshUser
    }),
    [token, user, loading, login, register, logout, refreshUser]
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
