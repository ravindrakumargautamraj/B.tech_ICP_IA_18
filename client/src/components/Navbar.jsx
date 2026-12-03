import { useState } from 'react';
import { Code2, Menu, X, LogOut, LayoutDashboard, PenSquare, Shield, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { navigateTo } from '../utils/router.js';

export default function Navbar({ currentPath }) {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  function go(path) {
    setMenuOpen(false);
    navigateTo(path);
  }

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigateTo('/');
  }

  const navItems = [
    { path: '/', label: 'Explore', icon: null },
    ...(isAuthenticated
      ? [
          { path: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} aria-hidden="true" /> },
          { path: '/editor', label: 'Editor', icon: <PenSquare size={15} aria-hidden="true" /> }
        ]
      : []),
    { path: '/u/demo', label: 'Templates Demo', icon: <Eye size={15} aria-hidden="true" /> },
    ...(isAdmin ? [{ path: '/admin', label: 'Admin', icon: <Shield size={15} aria-hidden="true" /> }] : [])
  ];

  return (
    <header className="nav-shell">
      <nav className="nav" aria-label="Primary navigation">
        <button type="button" className="brand brand-btn" onClick={() => go('/')}>
          <span className="brand-icon"><Code2 size={20} aria-hidden="true" /></span>
          <span>DevFolio AI</span>
        </button>

        <div className="nav-links">
          {navItems.map((item) => {
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                className={`nav-link ${active ? 'nav-link-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => go(item.path)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <span className="user-pill" title={`${user?.name || 'User'} (${user?.role || 'CREATOR'})`}>
                <span>{user?.name || 'Creator'}</span>
                <small>{user?.role || 'CREATOR'}</small>
              </span>
              <button type="button" className="btn-ghost" onClick={handleLogout} aria-label="Sign out">
                <LogOut size={16} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-ghost" onClick={() => go('/login')}>
                Sign in
              </button>
              <button type="button" className="btn-primary btn-sm" onClick={() => go('/register')}>
                Get started
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </nav>

      {menuOpen && (
        <div id="mobile-nav-drawer" className="mobile-drawer">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              className={`mobile-nav-link ${currentPath === item.path ? 'nav-link-active' : ''}`}
              onClick={() => go(item.path)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <div className="mobile-drawer-divider" />
          {isAuthenticated ? (
            <button type="button" className="btn-secondary" onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" /> Sign out ({user?.name || 'User'})
            </button>
          ) : (
            <div className="mobile-auth-actions">
              <button type="button" className="btn-secondary" onClick={() => go('/login')}>
                Sign in
              </button>
              <button type="button" className="btn-primary" onClick={() => go('/register')}>
                Get started
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
