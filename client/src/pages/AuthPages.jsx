import { useEffect, useState } from 'react';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getGitHubOAuthStatus,
  getGitHubOAuthUrl,
  getPendingClaimUsername,
  setPendingClaimUsername
} from '../services/api.js';
import { validateLoginForm, validateRegisterForm } from '../utils/validation.js';
import { navigateTo, parseQueryParams } from '../utils/router.js';
import { LoadingState, StatusBanner } from '../components/Feedback.jsx';

function GitHubGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function redirectAfterAuth(user) {
  if (user?.role === 'ADMIN') {
    navigateTo('/admin', { replace: true });
    return;
  }
  const pending = getPendingClaimUsername();
  if (pending) {
    setPendingClaimUsername('');
    navigateTo(`/app/generate?username=${encodeURIComponent(pending)}`, { replace: true });
    return;
  }
  navigateTo('/app', { replace: true });
}

function formatOAuthError(code, message) {
  if (code === 'OAUTH_NOT_CONFIGURED' || code === 'SERVER_CONFIG_ERROR') {
    return 'GitHub OAuth is not configured on the server yet. Add GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and TOKEN_ENC_KEY in the server environment, or sign in with email and password.';
  }
  if (code === 'OAUTH_ACCESS_DENIED') {
    return message || 'GitHub sign-in was cancelled.';
  }
  return message || 'GitHub sign-in could not be completed. Please try again.';
}

function getInitialOAuthError() {
  if (typeof window === 'undefined') return '';
  const query = parseQueryParams(window.location.search);
  const code = query.oauth_error || query.error;
  const message = query.oauth_message || query.error_description;
  if (!code && !message) return '';
  return formatOAuthError(code, message);
}

function GitHubOAuthButton({ disabled = false, onError }) {
  const [checking, setChecking] = useState(false);

  async function handleGitHubLogin() {
    onError('');
    setChecking(true);
    try {
      const status = await getGitHubOAuthStatus();
      if (!status?.enabled) {
        onError(formatOAuthError('OAUTH_NOT_CONFIGURED'));
        return;
      }
      window.location.assign(getGitHubOAuthUrl());
    } catch (err) {
      if (err?.status === 404) {
        window.location.assign(getGitHubOAuthUrl());
        return;
      }
      onError(err?.message || 'Unable to reach the authentication server.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <button
      type="button"
      className="btn-secondary btn-full oauth-link"
      onClick={handleGitHubLogin}
      disabled={disabled || checking}
    >
      <GitHubGlyph />
      <span>{checking ? 'Connecting to GitHub…' : 'Continue with GitHub'}</span>
    </button>
  );
}

export function OAuthCallbackPage() {
  const { isAuthenticated, user, loading, authError, refreshUser } = useAuth();
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (!loading) {
      setStalled(false);
      if (isAuthenticated) {
        redirectAfterAuth(user);
      } else {
        const query = typeof window !== 'undefined' ? parseQueryParams(window.location.search) : {};
        const code = query.oauth_error || query.error || (authError ? 'OAUTH_FAILED' : '');
        const message = query.oauth_message || query.error_description || authError || '';
        if (code || message) {
          const params = new URLSearchParams({
            ...(code ? { oauth_error: code } : {}),
            ...(message ? { oauth_message: message } : {})
          });
          navigateTo(`/login?${params.toString()}`, { replace: true });
        } else {
          navigateTo('/login', { replace: true });
        }
      }
      return undefined;
    }

    const timer = setTimeout(() => setStalled(true), 10000);
    return () => clearTimeout(timer);
  }, [loading, isAuthenticated, user, authError]);

  if (loading && stalled) {
    return (
      <section className="auth-shell">
        <div className="auth-card">
          <StatusBanner variant="warning" title="Taking longer than expected">
            The backend server may be waking up from sleep. You can retry verification or return to sign in.
          </StatusBanner>
          <div className="guard-actions">
            <button type="button" className="btn-primary" onClick={() => { setStalled(false); refreshUser(); }}>
              Retry verification
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigateTo('/login', { replace: true })}>
              Back to Sign In
            </button>
          </div>
        </div>
      </section>
    );
  }

  return <LoadingState label="Completing GitHub sign-in…" hint="Verifying your OAuth session." />;
}

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(() => getInitialOAuthError());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const query = parseQueryParams(window.location.search);
      if (query.oauth_error || query.error || query.oauth_message || query.error_description) {
        window.history.replaceState({}, '', '/login');
      }
    }
  }, []);

  if (isAuthenticated) {
    return (
      <section className="auth-shell">
        <div className="auth-card">
          <StatusBanner variant="success" title="Already signed in">
            Continue to your creator dashboard or portfolio editor.
          </StatusBanner>
          <div className="guard-actions">
            <button type="button" className="btn-primary" onClick={() => navigateTo('/app')}>
              Open Dashboard
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigateTo('/app/editor')}>
              Open Editor
            </button>
          </div>
        </div>
      </section>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const check = validateLoginForm({ email, password });
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const data = await login({ email: email.trim().toLowerCase(), password });
      redirectAfterAuth(data?.user);
    } catch (err) {
      setServerError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-shell" aria-label="Sign in">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-head">
          <h1>Sign in to DevFolio AI</h1>
          <p>Manage your generated portfolio, sync GitHub updates, and export your resume PDF.</p>
        </div>

        {serverError && (
          <StatusBanner variant="error" title="Sign in failed">
            {serverError}
          </StatusBanner>
        )}

        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
        </div>

        <div className="field">
          <label htmlFor="login-password">Password</label>
          <div className="password-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-invalid={Boolean(fieldErrors.password)}
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
        </div>

        <button type="submit" className="btn-primary btn-full" disabled={submitting}>
          <LogIn size={16} aria-hidden="true" />
          <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
        </button>

        <GitHubOAuthButton disabled={submitting} onError={setServerError} />

        <p className="auth-switch">
          New here?{' '}
          <button type="button" className="inline-link-btn" onClick={() => navigateTo('/signup')}>
            Create a creator account
          </button>
        </p>
      </form>
    </section>
  );
}

export function SignupPage() {
  const { register, isAuthenticated } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [githubUsername, setGithubUsername] = useState(() => getPendingClaimUsername());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return (
      <section className="auth-shell">
        <div className="auth-card">
          <StatusBanner variant="info" title="Account already active">
            You are already signed in.
          </StatusBanner>
          <button type="button" className="btn-primary" onClick={() => navigateTo('/app')}>
            Go to Dashboard
          </button>
        </div>
      </section>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const check = validateRegisterForm({ name, email, password, githubUsername });
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        ...(githubUsername.trim() ? { githubUsername: githubUsername.trim().toLowerCase() } : {})
      });
      if (githubUsername.trim()) {
        setPendingClaimUsername('');
        navigateTo(`/app/generate?username=${encodeURIComponent(githubUsername.trim())}`, { replace: true });
      } else {
        redirectAfterAuth(null);
      }
    } catch (err) {
      setServerError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-shell" aria-label="Create account">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-head">
          <h1>Create Creator Account</h1>
          <p>Sign up to generate, customize, and publish your GitHub developer portfolio.</p>
        </div>

        {serverError && (
          <StatusBanner variant="error" title="Registration failed">
            {serverError}
          </StatusBanner>
        )}

        <div className="field">
          <label htmlFor="reg-name">Full name</label>
          <input
            id="reg-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aman Verma"
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
        </div>

        <div className="field">
          <label htmlFor="reg-email">Email</label>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="aman@example.com"
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
        </div>

        <div className="field">
          <label htmlFor="reg-gh">GitHub username (optional)</label>
          <input
            id="reg-gh"
            type="text"
            value={githubUsername}
            onChange={(e) => setGithubUsername(e.target.value)}
            placeholder="aman-codes"
            autoComplete="off"
            aria-invalid={Boolean(fieldErrors.githubUsername)}
          />
          {fieldErrors.githubUsername && <span className="field-error">{fieldErrors.githubUsername}</span>}
        </div>

        <div className="field">
          <label htmlFor="reg-password">Password (8+ characters)</label>
          <div className="password-wrap">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              aria-invalid={Boolean(fieldErrors.password)}
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
        </div>

        <button type="submit" className="btn-primary btn-full" disabled={submitting}>
          <UserPlus size={16} aria-hidden="true" />
          <span>{submitting ? 'Creating account…' : 'Create Account'}</span>
        </button>

        <GitHubOAuthButton disabled={submitting} onError={setServerError} />

        <p className="auth-switch">
          Already have an account?{' '}
          <button type="button" className="inline-link-btn" onClick={() => navigateTo('/login')}>
            Sign in
          </button>
        </p>
      </form>
    </section>
  );
}
