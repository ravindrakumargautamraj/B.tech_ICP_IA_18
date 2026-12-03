import { useState } from 'react';
import {
  BarChart3,
  Code2,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  PenSquare,
  Shield,
  Sparkles,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { navigateTo } from '../utils/router.js';

export default function Navbar({ currentPath }) {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  function go(path) {
    setMenuOpen(false);
    navigateTo(path);
  }

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigateTo('/');
  }

  const creatorItems = isAuthenticated
    ? [
        { path: '/app', label: 'Dashboard', icon: LayoutDashboard },
        { path: '/app/generate', label: 'Generate', icon: Sparkles },
        { path: '/app/editor', label: 'Editor', icon: PenSquare },
        { path: '/app/templates', label: 'Templates', icon: Layers },
        { path: '/app/analytics', label: 'Analytics', icon: BarChart3 }
      ]
    : [];

  if (isAdmin) {
    creatorItems.push({ path: '/admin', label: 'Admin', icon: Shield });
  }

  return (
    <header className="nav-wrap">
      <nav className="nav" aria-label="Main navigation">
        <button type="button" className="brand-btn" onClick={() => go('/')}>
          <span className="brand-icon" aria-hidden="true">
            <Code2 size={18} />
          </span>
          <span>DevFolio AI</span>
        </button>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        <div className={`nav-links ${menuOpen ? 'nav-open' : ''}`}>
          <button
            type="button"
            className={`nav-link ${currentPath === '/' ? 'nav-active' : ''}`}
            onClick={() => go('/')}
          >
            Home
          </button>

          {!isAuthenticated && (
            <button
              type="button"
              className={`nav-link ${currentPath === '/u/aman-codes' ? 'nav-active' : ''}`}
              onClick={() => go('/u/aman-codes')}
            >
              Sample Portfolio
            </button>
          )}

          {creatorItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                className={`nav-link ${active ? 'nav-active' : ''}`}
                onClick={() => go(item.path)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="nav-auth">
            {isAuthenticated ? (
              <>
                <span className="nav-user" title={user?.email || ''}>
                  {user?.name || 'Creator'}
                </span>
                <button type="button" className="btn-secondary btn-sm" onClick={handleLogout}>
                  <LogOut size={14} aria-hidden="true" /> Logout
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-ghost btn-sm" onClick={() => go('/login')}>
                  Sign in
                </button>
                <button type="button" className="btn-primary btn-sm" onClick={() => go('/signup')}>
                  Get started
                </button>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
