import { useEffect, useState } from 'react';
import { ArrowLeft, Sparkles, Lock } from 'lucide-react';
import { createVisitorPreview, setPendingClaimUsername } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { normalizePortfolio, TEMPLATE_METADATA } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { LoadingState, StatusBanner } from '../components/Feedback.jsx';
import PortfolioTemplateRenderer from '../components/templates/PortfolioTemplates.jsx';

export default function PreviewPage({ username }) {
  const { isAuthenticated } = useAuth();
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryInput, setRetryInput] = useState(username || '');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setPortfolio(null);
    setRetryInput(username || '');

    createVisitorPreview(username)
      .then((data) => {
        if (!active) return;
        setPortfolio(normalizePortfolio(data));
      })
      .catch((err) => {
        if (!active) return;
        setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username]);

  function handleClaim() {
    const target = portfolio?.profile?.githubUsername || username;
    setPendingClaimUsername(target);
    if (isAuthenticated) {
      navigateTo(`/app/generate?username=${encodeURIComponent(target)}`);
    } else {
      navigateTo('/signup');
    }
  }

  function handleRetrySubmit(e) {
    e.preventDefault();
    const cleaned = retryInput.trim();
    if (!cleaned) return;
    navigateTo(`/preview/${encodeURIComponent(cleaned)}`);
  }

  if (loading) {
    return (
      <LoadingState
        label={`Generating preview for @${username}…`}
        hint="Fetching GitHub profile, scoring repositories, and building project summaries."
      />
    );
  }

  if (error) {
    return (
      <div className="page-stack">
        <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/')}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to Home
        </button>

        <StatusBanner variant="error" title={error.status === 429 ? 'Preview rate limit reached' : 'Preview unavailable'}>
          <p>{error.message}</p>
          {error.details?.suggestion && (
            <p>
              Did you mean{' '}
              <button
                type="button"
                className="inline-link-btn"
                onClick={() => navigateTo(`/preview/${encodeURIComponent(error.details.suggestion)}`)}
              >
                @{error.details.suggestion}
              </button>
              ?
            </p>
          )}
        </StatusBanner>

        <section className="dash-card">
          <h3>Try another GitHub username or sign up</h3>
          <form className="dash-sync-form" onSubmit={handleRetrySubmit}>
            <input
              type="text"
              value={retryInput}
              onChange={(e) => setRetryInput(e.target.value)}
              placeholder="GitHub username"
              aria-label="Try another GitHub username"
            />
            <button type="submit" className="btn-secondary btn-sm">
              Retry Preview
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={handleClaim}>
              <Lock size={14} aria-hidden="true" /> Sign up to generate
            </button>
          </form>
        </section>
      </div>
    );
  }

  const meta = portfolio?.meta;

  return (
    <div className="page-stack">
      <div className="sticky-claim-banner" role="region" aria-label="Claim this portfolio">
        <div className="claim-banner-text">
          <Sparkles size={16} aria-hidden="true" />
          <div>
            <strong>Unsaved preview for @{portfolio.profile.githubUsername || username}</strong>
            <span>
              {meta?.cacheHit
                ? ` Served from cache (${meta.githubCalls || 0} GitHub calls)`
                : ` ${meta?.githubCalls ?? 0} GitHub calls used`}
            </span>
          </div>
        </div>
        <div className="claim-banner-actions">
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
                theme: { ...prev.theme, mode: prev.theme.mode === 'light' ? 'dark' : 'light' }
              }))
            }
          >
            {portfolio.theme.mode === 'light' ? 'Dark' : 'Light'}
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={handleClaim}>
            Claim this portfolio
          </button>
        </div>
      </div>

      {portfolio.meta?.rateLimitMessage && (
        <StatusBanner variant="warning" title="GitHub rate limit notice">
          {portfolio.meta.rateLimitMessage}
        </StatusBanner>
      )}

      {portfolio.aiPending && (
        <StatusBanner variant="info" title="AI descriptions pending — fallback active">
          Showing deterministic summaries from repository metadata. Sign up and retry in your dashboard once an AI key is active.
        </StatusBanner>
      )}

      {portfolio.emptyRepos && (
        <StatusBanner variant="info" title="0 public repositories found">
          Claim this portfolio to add custom projects, experience, and skills manually in the editor.
        </StatusBanner>
      )}

      <PortfolioTemplateRenderer portfolio={portfolio} />
    </div>
  );
}
