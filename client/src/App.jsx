import { useEffect, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import { EmptyState, ErrorBoundary } from './components/Feedback.jsx';
import { ProtectedRoute } from './context/AuthContext.jsx';
import LandingPage from './pages/LandingPage.jsx';
import PreviewPage from './pages/PreviewPage.jsx';
import { LoginPage, OAuthCallbackPage, SignupPage } from './pages/AuthPages.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import GeneratePage from './pages/GeneratePage.jsx';
import TemplatesPage from './pages/TemplatesPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import PublicPortfolioPage from './pages/PublicPortfolioPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import Editor from './features/editor/Editor.jsx';
import { getResumePdfUrl } from './services/api.js';
import { matchRoute, NAV_EVENT, navigateTo } from './utils/router.js';

function PublicResumeRedirect({ slug }) {
  useEffect(() => {
    window.location.replace(getResumePdfUrl(slug));
  }, [slug]);
  return (
    <EmptyState
      title="Downloading Resume PDF…"
      description={`Fetching /u/${slug}/resume.pdf from the server.`}
      action={
        <a href={getResumePdfUrl(slug)} className="btn-primary">
          Download PDF
        </a>
      }
    />
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    window.addEventListener(NAV_EVENT, syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(NAV_EVENT, syncPath);
    };
  }, []);

  const route = matchRoute(pathname);

  function renderPage() {
    switch (route.name) {
      case 'landing':
        return <LandingPage />;
      case 'preview':
        return <PreviewPage username={route.params.username} />;
      case 'login':
        return <LoginPage />;
      case 'signup':
        return <SignupPage />;
      case 'oauth-callback':
        return <OAuthCallbackPage />;
      case 'dashboard':
        return (
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        );
      case 'generate':
        return (
          <ProtectedRoute requiredRole="CREATOR">
            <GeneratePage />
          </ProtectedRoute>
        );
      case 'editor':
        return (
          <ProtectedRoute requiredRole="CREATOR">
            <Editor />
          </ProtectedRoute>
        );
      case 'templates':
        return (
          <ProtectedRoute requiredRole="CREATOR">
            <TemplatesPage />
          </ProtectedRoute>
        );
      case 'analytics':
        return (
          <ProtectedRoute requiredRole="CREATOR">
            <AnalyticsPage />
          </ProtectedRoute>
        );
      case 'public':
        return <PublicPortfolioPage slug={route.params.slug} />;
      case 'public-resume':
        return <PublicResumeRedirect slug={route.params.slug} />;
      case 'admin':
        return (
          <ProtectedRoute requiredRole="ADMIN">
            <AdminPage />
          </ProtectedRoute>
        );
      default:
        return (
          <EmptyState
            title="404 — Page not found"
            description={`No screen matches "${route.path}".`}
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
      <footer className="site-footer">
        <span>DevFolio AI · GitHub → Portfolio Generator</span>
        <span>Generated from public GitHub data.</span>
      </footer>
    </div>
  );
}
