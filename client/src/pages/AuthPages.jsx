import { useState } from 'react';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { validateLoginForm, validateRegisterForm } from '../utils/validation.js';
import { navigateTo } from '../utils/router.js';
import { StatusBanner } from '../components/Feedback.jsx';

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return (
      <section className="auth-card">
        <StatusBanner variant="success" title="Already signed in">
          You have an active session. Continue to your creator dashboard or editor.
        </StatusBanner>
        <div className="guard-actions">
          <button type="button" className="btn-primary" onClick={() => navigateTo('/dashboard')}>
            Open Dashboard
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/editor')}>
            Open Editor
          </button>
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
      await login({ email: email.trim().toLowerCase(), password });
      navigateTo('/dashboard');
    } catch (err) {
      setServerError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-shell" aria-label="Sign in">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-head">
          <h1>Sign in to DevFolio AI</h1>
          <p>Access your saved portfolio, AI project editor, and ATS resume tools.</p>
        </div>

        {serverError && (
          <StatusBanner variant="error" title="Could not sign in">
            {serverError}
          </StatusBanner>
        )}

        <div className="field">
          <label htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-err' : undefined}
          />
          {fieldErrors.email && (
            <span id="login-email-err" className="field-error">
              {fieldErrors.email}
            </span>
          )}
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
              aria-describedby={fieldErrors.password ? 'login-pass-err' : undefined}
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.password && (
            <span id="login-pass-err" className="field-error">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button type="submit" className="btn-primary auth-submit" disabled={submitting}>
          <LogIn size={16} aria-hidden="true" />
          <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
        </button>

        <p className="auth-switch">
          New to DevFolio AI?{' '}
          <button type="button" className="link-btn" onClick={() => navigateTo('/register')}>
            Create a creator account
          </button>
        </p>
      </form>
    </section>
  );
}

export function RegisterPage() {
  const { register, login } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [createdMessage, setCreatedMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    setCreatedMessage('');

    const check = validateRegisterForm({ name, email, password });
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await register({ name: name.trim(), email: normalizedEmail, password });
      try {
        await login({ email: normalizedEmail, password });
        navigateTo('/dashboard');
      } catch {
        setCreatedMessage('Account created! You can now sign in with your new credentials.');
      }
    } catch (err) {
      setServerError(err.message || 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-shell" aria-label="Create account">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-head">
          <h1>Create your creator account</h1>
          <p>Save your GitHub portfolio, customize templates, and export an ATS resume.</p>
        </div>

        {serverError && (
          <StatusBanner variant="error" title="Registration failed">
            {serverError}
          </StatusBanner>
        )}

        {createdMessage && (
          <StatusBanner
            variant="success"
            title="Account created"
            action={
              <button type="button" className="btn-primary btn-sm" onClick={() => navigateTo('/login')}>
                Sign in
              </button>
            }
          >
            {createdMessage}
          </StatusBanner>
        )}

        <div className="field">
          <label htmlFor="reg-name">Full name</label>
          <input
            id="reg-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ada Lovelace"
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'reg-name-err' : undefined}
          />
          {fieldErrors.name && (
            <span id="reg-name-err" className="field-error">
              {fieldErrors.name}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="reg-email">Email address</label>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'reg-email-err' : undefined}
          />
          {fieldErrors.email && (
            <span id="reg-email-err" className="field-error">
              {fieldErrors.email}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="reg-password">Password</label>
          <div className="password-wrap">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'reg-pass-err' : 'reg-pass-hint'}
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          <span id="reg-pass-hint" className="field-hint">
            Must be at least 8 characters (required by backend auth validation).
          </span>
          {fieldErrors.password && (
            <span id="reg-pass-err" className="field-error">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button type="submit" className="btn-primary auth-submit" disabled={submitting}>
          <UserPlus size={16} aria-hidden="true" />
          <span>{submitting ? 'Creating account…' : 'Create account'}</span>
        </button>

        <p className="auth-switch">
          Already registered?{' '}
          <button type="button" className="link-btn" onClick={() => navigateTo('/login')}>
            Sign in instead
          </button>
        </p>
      </form>
    </section>
  );
}
