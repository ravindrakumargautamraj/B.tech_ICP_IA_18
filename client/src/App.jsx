import { useEffect, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import { EmptyState, ErrorBoundary } from './components/Feedback.jsx';
import { ProtectedRoute } from './context/AuthContext.jsx';
import LandingPage from './pages/LandingPage.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import EditorPage from './pages/EditorPage.jsx';
import PublicPortfolioPage from './pages/PublicPortfolioPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import { matchRoute, NAV_EVENT, navigateTo } from './utils/router.js';

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const handleSync = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handleSync);
    window.addEventListener(NAV_EVENT, handleSync);
    return () => {
      window.removeEventListener('popstate', handleSync);
      window.removeEventListener(NAV_EVENT, handleSync);
    };
  }, []);

  const route = matchRoute(pathname);

  function renderPage() {
    switch (route.name) {
      case 'landing':
        return <LandingPage />;
      case 'login':
        return <LoginPage />;
      case 'register':
        return <RegisterPage />;
      case 'dashboard':
        return (
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        );
      case 'editor':
        return (
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        );
      case 'public':
        return <PublicPortfolioPage slug={route.params.slug} />;
      case 'admin':
        return (
          <ProtectedRoute requiredRole="ADMIN">
            <AdminPage />
          </ProtectedRoute>
        );
      default:
        return (
          <EmptyState
            title="Page not found"
            description={`No route matches "${route.path}".`}
            action={
              <button type="button" className="btn-primary" onClick={() => navigateTo('/')}>
                Back to Home
              </button>
            }
          />
        );
    }
  }

  return (
    <div className="page">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <Navbar currentPath={route.path} />
      <main id="main-content" className="page-content">
        <ErrorBoundary resetKey={route.path}>{renderPage()}</ErrorBoundary>
      </main>
      <footer>Built by the GitHub Portfolio Generator team · PS01</footer>
    </div>
  );
}
