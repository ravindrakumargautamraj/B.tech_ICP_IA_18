import { useEffect, useState } from 'react';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { getPublicPortfolio } from '../services/api.js';
import { loadLocalDraft, normalizePortfolio, TEMPLATE_METADATA } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState, StatusBanner } from '../components/Feedback.jsx';
import PortfolioTemplateRenderer, { createDemoPortfolio } from '../components/templates/PortfolioTemplates.jsx';

export default function PublicPortfolioPage({ slug }) {
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [takenDown, setTakenDown] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setNotice('');
      setTakenDown(false);

      if (slug === 'demo') {
        setPortfolio(createDemoPortfolio());
        setNotice('Interactive demo showcase — switch templates and theme modes below.');
        setLoading(false);
        return;
      }

      try {
        const remote = await getPublicPortfolio(slug);
        if (!active) return;
        const normalized = normalizePortfolio(remote);
        if (normalized.status === 'TAKEN_DOWN') {
          setTakenDown(true);
          setPortfolio(null);
        } else {
          setPortfolio(normalized);
        }
      } catch (err) {
        if (!active) return;
        const local = loadLocalDraft();
        if (local && local.slug === slug.toLowerCase()) {
          setPortfolio(local);
          setNotice(
            err.isEndpointUnavailable
              ? 'Showing local draft preview. Public route GET /api/v1/portfolios/public/:slug is pending backend wiring.'
              : `Offline preview (${err.message}).`
          );
        } else {
          setPortfolio(null);
          if (err.isEndpointUnavailable) {
            setNotice(
              'Public portfolio endpoint GET /api/v1/portfolios/public/:slug is not mounted yet on the backend.'
            );
          } else {
            setNotice(err.message);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return <LoadingState label={`Loading /u/${slug}…`} hint="Fetching public developer portfolio." />;
  }

  if (takenDown) {
    return (
      <section className="guard-card" role="alert">
        <div className="guard-icon guard-icon-warn">
          <ShieldAlert size={24} />
        </div>
        <h2>Portfolio Unavailable</h2>
        <p>This portfolio has been taken down by a platform administrator.</p>
        <div className="guard-actions">
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/')}>
            <ArrowLeft size={15} aria-hidden="true" /> Return Home
          </button>
        </div>
      </section>
    );
  }

  if (!portfolio) {
    return (
      <EmptyState
        title={`Portfolio "/u/${slug}" not found`}
        description={notice || 'No published portfolio exists at this URL yet.'}
        action={
          <div className="guard-actions">
            <button type="button" className="btn-primary" onClick={() => navigateTo('/u/demo')}>
              View Template Demo
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigateTo('/')}>
              Back to Home
            </button>
          </div>
        }
      />
    );
  }

  return (
    <div className="public-shell">
      <div className="public-bar">
        <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/')}>
          <ArrowLeft size={15} aria-hidden="true" /> Back
        </button>

        <div className="public-controls">
          <div className="tpl-switcher" role="group" aria-label="Switch preview template">
            {TEMPLATE_METADATA.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={`tpl-switch-btn ${portfolio.templateId === tpl.id ? 'tpl-switch-active' : ''}`}
                onClick={() => setPortfolio((prev) => ({ ...prev, templateId: tpl.id }))}
              >
                {tpl.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() =>
              setPortfolio((prev) => ({
                ...prev,
                theme: {
                  ...prev.theme,
                  mode: prev.theme.mode === 'light' ? 'dark' : 'light'
                }
              }))
            }
          >
            {portfolio.theme.mode === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>
      </div>

      {notice && (
        <StatusBanner variant="info" title="Preview mode">
          {notice}
        </StatusBanner>
      )}

      <PortfolioTemplateRenderer portfolio={portfolio} />
    </div>
  );
}
