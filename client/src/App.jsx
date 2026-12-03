import { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, Code2, LogOut, Eye, EyeOff, BarChart3, ShieldCheck, Pencil } from 'lucide-react';
import {
  generatePreview,
  getAuthToken,
  getGitHubOAuthUrl,
  getMe,
  loginUser,
  logoutUser,
  registerUser,
  setAuthToken
} from './services/api.js';
import Editor from './features/editor/Editor.jsx';
import AnalyticsDashboard from './features/analytics/AnalyticsDashboard.jsx';
import AdminDashboard from './features/admin/AdminDashboard.jsx';

const PROTECTED_PATHS = new Set(['/app/editor', '/app/analytics', '/admin']);

function normalizePath(rawPath) {
  if (!rawPath || rawPath === '/') return '/';
  return rawPath.replace(/\/+$/, '') || '/';
}

export default function App() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authChecked, setAuthChecked] = useState(() => !getAuthToken());
  const [user, setUser] = useState(null);

  const [username, setUsername] = useState('');
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function navigate(nextPath) {
    const clean = normalizePath(nextPath);
    if (window.location.pathname !== clean) {
      window.history.pushState(null, '', clean);
    }
    setPath(clean);
  }

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const hash = window.location.hash || '';
    const isOAuthCallback = hash.startsWith('#token=');
    if (isOAuthCallback) {
      const token = decodeURIComponent(hash.slice('#token='.length));
      if (token) {
        setAuthToken(token);
      }
      window.history.replaceState(null, '', '/app/editor');
      setPath('/app/editor');
    }

    if (!getAuthToken()) {
      setAuthChecked(true);
      return;
    }

    getMe()
      .then((me) => {
        setUser(me);
        if (isOAuthCallback) {
          navigate(me.role === 'ADMIN' ? '/admin' : '/app/editor');
        }
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (PROTECTED_PATHS.has(path) && !user) {
      navigate('/login');
    }
  }, [authChecked, path, user]);

  async function handleGenerate(e) {
    e.preventDefault();
    setError('');
    setProfile(null);
    if (!username.trim()) return setError('Please enter a GitHub username.');
    setLoading(true);
    try {
      const data = await generatePreview(username.trim());
      setProfile(data);
    } catch (err) {
      setError(err.message || 'Could not generate preview. Check that the backend is running.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError('');
    const isSignup = path === '/signup';
    try {
      const data = isSignup
        ? await registerUser(authForm)
        : await loginUser({ email: authForm.email, password: authForm.password });
      setUser(data.user);
      navigate(data.user?.role === 'ADMIN' ? '/admin' : '/app/editor');
    } catch (err) {
      setAuthError(err.message || 'Authentication failed.');
    }
  }

  async function handleLogout() {
    await logoutUser();
    setUser(null);
    navigate('/');
  }

  const isAuthScreen = path === '/login' || path === '/signup';
  const isSignup = path === '/signup';

  return (
    <main className="page">
      <nav className="nav">
        <div className="brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          <span className="brand-icon"><Code2 size={20} /></span> DevFolio AI
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <a href="#how" onClick={(e) => { e.preventDefault(); navigate('/'); }}>Home</a>
          {user ? (
            <>
              {user.role === 'CREATOR' && (
                <>
                  <button type="button" className="btn-secondary" onClick={() => navigate('/app/editor')}>
                    <Pencil size={14} /> Editor
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => navigate('/app/analytics')}>
                    <BarChart3 size={14} /> Analytics
                  </button>
                </>
              )}
              {user.role === 'ADMIN' && (
                <button type="button" className="btn-secondary" onClick={() => navigate('/admin')}>
                  <ShieldCheck size={14} /> Admin
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={handleLogout}>
                <LogOut size={14} /> Logout
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary" onClick={() => navigate('/login')}>
              Sign in
            </button>
          )}
        </div>
      </nav>

      {!authChecked && PROTECTED_PATHS.has(path) && (
        <div className="dash-state" style={{ marginTop: 32 }}>Checking session…</div>
      )}

      {authChecked && path === '/app/editor' && user && (
        user.role === 'CREATOR'
          ? <Editor />
          : <div className="dash-state is-error" style={{ marginTop: 32 }}>403 Forbidden: Creator access required.</div>
      )}

      {authChecked && path === '/app/analytics' && user && (
        user.role === 'CREATOR'
          ? <AnalyticsDashboard />
          : <div className="dash-state is-error" style={{ marginTop: 32 }}>403 Forbidden: Creator access required.</div>
      )}

      {authChecked && path === '/admin' && user && (
        user.role === 'ADMIN'
          ? <AdminDashboard />
          : <div className="dash-state is-error" style={{ marginTop: 32 }}>403 Forbidden: Admin access required.</div>
      )}

      {isAuthScreen && (
        <section className="hero" style={{ maxWidth: 440, padding: '60px 0' }}>
          <h2>{isSignup ? 'Create Creator Account' : 'Welcome back'}</h2>
          <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
            {isSignup && (
              <input
                type="text"
                placeholder="Full name"
                value={authForm.name}
                onChange={(e) => setAuthForm((f) => ({ ...f, name: e.target.value }))}
                required
                minLength={2}
                style={{ padding: 12, borderRadius: 8, background: '#151922', color: '#fff', border: '1px solid #303747' }}
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={authForm.email}
              onChange={(e) => setAuthForm((f) => ({ ...f, email: e.target.value }))}
              required
              style={{ padding: 12, borderRadius: 8, background: '#151922', color: '#fff', border: '1px solid #303747' }}
            />
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password (8+ chars)"
                value={authForm.password}
                onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))}
                required
                minLength={8}
                style={{ width: '100%', padding: '12px 42px 12px 12px', borderRadius: 8, background: '#151922', color: '#fff', border: '1px solid #303747' }}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                style={{ position: 'absolute', right: 10, background: 'none', border: 0, color: '#aab1c0', cursor: 'pointer' }}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {authError && <p className="error">{authError}</p>}
            <button type="submit" className="btn-primary" style={{ justifyContent: 'center', padding: 12 }}>
              {isSignup ? 'Create Account' : 'Login'}
            </button>
          </form>

          <a
            href={getGitHubOAuthUrl()}
            className="btn-secondary"
            style={{ width: '100%', justifyContent: 'center', marginTop: 12, padding: 12, textDecoration: 'none' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></svg>
            Continue with GitHub
          </a>

          <p className="hint">
            {isSignup ? 'Already have an account? ' : 'No account yet? '}
            <button
              type="button"
              onClick={() => {
                setAuthError('');
                navigate(isSignup ? '/login' : '/signup');
              }}
              style={{ background: 'none', border: 0, color: '#a3e635', cursor: 'pointer' }}
            >
              {isSignup ? 'Login' : 'Sign up'}
            </button>
          </p>
        </section>
      )}

      {path === '/' && (
        <>
          <section className="hero">
            <div className="eyebrow"><Sparkles size={15} /> YOUR GITHUB, REIMAGINED</div>
            <h1>Turn your GitHub into a <span>career-ready portfolio.</span></h1>
            <p className="subtitle">Enter your GitHub username. Get your developer profile and best projects in one place.</p>
            <form className="search" onSubmit={handleGenerate}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></svg>
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter GitHub username" aria-label="GitHub username" />
              <button disabled={loading}>{loading ? 'Generating…' : 'Generate'} <ArrowRight size={17} /></button>
            </form>
            {error && <p className="error">{error}</p>}
            {profile && (
              <section className="profile">
                <img src={profile.avatar_url} alt="GitHub avatar" />
                <div>
                  <h2>{profile.name || profile.login}</h2>
                  <p>{profile.bio || 'No bio added yet.'}</p>
                  <a href={profile.html_url} target="_blank" rel="noreferrer">View GitHub profile</a>
                </div>
              </section>
            )}
            <div className="hint">Free preview · Public GitHub data · No setup required</div>
          </section>
          <section id="how" className="steps">
            <h2>From repositories to portfolio</h2>
            <div className="step-grid">
              <article><b>01</b><h3>Connect GitHub</h3><p>Fetch public profile and repository data.</p></article>
              <article><b>02</b><h3>AI improves content</h3><p>Create clear project summaries and skill tags.</p></article>
              <article><b>03</b><h3>Publish your story</h3><p>Choose a template and share your portfolio.</p></article>
            </div>
          </section>
        </>
      )}

      <footer>Built by the GitHub Portfolio Generator team</footer>
    </main>
  );
}
