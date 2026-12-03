import { createContext, useContext, useMemo, useState } from 'react';
import { ShieldAlert, Lock } from 'lucide-react';
import { loginUser, registerUser } from '../services/api.js';
import { navigateTo } from '../utils/router.js';

const AUTH_STORAGE_KEY = 'devfolio_auth_session_v1';

const AuthContext = createContext(null);

function isTokenExpired(token) {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000 <= Date.now();
    }
    return false;
  } catch {
    return false;
  }
}

function loadStoredSession() {
  if (typeof globalThis.localStorage === 'undefined') {
    return { token: null, user: null };
  }
  try {
    const raw = globalThis.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw);
    if (!parsed?.token || isTokenExpired(parsed.token)) {
      globalThis.localStorage.removeItem(AUTH_STORAGE_KEY);
      return { token: null, user: null };
    }
    return { token: parsed.token, user: parsed.user || null };
  } catch {
    return { token: null, user: null };
  }
}

function persistSession(session) {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    if (!session?.token) {
      globalThis.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadStoredSession);

  async function login(credentials) {
    const data = await loginUser(credentials);
    const next = { token: data.token, user: data.user };
    persistSession(next);
    setSession(next);
    return next;
  }

  async function register(payload) {
    return registerUser(payload);
  }

  function logout() {
    persistSession({ token: null, user: null });
    setSession({ token: null, user: null });
  }

  const value = useMemo(() => ({
    token: session.token,
    user: session.user,
    isAuthenticated: Boolean(session.token && session.user),
    isAdmin: session.user?.role === 'ADMIN',
    login,
    register,
    logout
  }), [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function ProtectedRoute({ requiredRole, children }) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return (
      <section className="guard-card" role="region" aria-label="Authentication required">
        <div className="guard-icon"><Lock size={24} /></div>
        <h2>Sign in required</h2>
        <p>Please sign in with your creator or admin account to access this workspace.</p>
        <div className="guard-actions">
          <button type="button" className="btn-primary" onClick={() => navigateTo('/login')}>
            Go to Sign In
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/register')}>
            Create Account
          </button>
        </div>
      </section>
    );
  }

  if (requiredRole && user?.role !== requiredRole) {
    return (
      <section className="guard-card" role="alert">
        <div className="guard-icon guard-icon-warn"><ShieldAlert size={24} /></div>
        <h2>Access restricted</h2>
        <p>
          This view requires <strong>{requiredRole}</strong> role permissions. Your current account role is{' '}
          <strong>{user?.role || 'CREATOR'}</strong>.
        </p>
        <div className="guard-actions">
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/dashboard')}>
            Return to Dashboard
          </button>
        </div>
      </section>
    );
  }

  return children;
}
