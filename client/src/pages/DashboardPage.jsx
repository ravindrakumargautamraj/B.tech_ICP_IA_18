import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Layers,
  PenSquare,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  checkApiHealth,
  getMyAnalytics,
  getMyPortfolio,
  getResumePdfUrl,
  publishPortfolio,
  syncMyPortfolio,
  unpublishPortfolio
} from '../services/api.js';
import { formatRelativeDate, normalizePortfolio } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState, PortfolioStatusBadge, StatusBanner } from '../components/Feedback.jsx';
import { ViewsLineChart } from '../components/charts/Charts.jsx';
import PortfolioTemplateRenderer from '../components/templates/PortfolioTemplates.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState({ checked: false, ok: false });
  const [portfolio, setPortfolio] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  async function loadDashboard() {
    setError('');
    try {
      const [healthRes, portfolioRes] = await Promise.allSettled([checkApiHealth(), getMyPortfolio()]);
      setHealth({ checked: true, ok: healthRes.status === 'fulfilled' });

      if (portfolioRes.status === 'fulfilled') {
        const normalized = normalizePortfolio(portfolioRes.value);
        setPortfolio(normalized);
        try {
          const stats = await getMyAnalytics(30);
          setAnalytics(stats);
        } catch {
          setAnalytics(null);
        }
      } else if (portfolioRes.reason?.status === 404) {
        setPortfolio(null);
      } else {
        setError(portfolioRes.reason?.message || 'Failed to load portfolio.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleSync() {
    setError('');
    setNotice('');
    setSyncing(true);
    try {
      const result = await syncMyPortfolio();
      setPortfolio(normalizePortfolio(result.portfolio));
      const meta = result.meta;
      setNotice(
        meta
          ? `Synced with GitHub (${meta.newRepos || 0} new, ${meta.updatedRepos || 0} updated, ${meta.missingRepos || 0} missing · ${meta.githubCalls ?? 0} API calls, ${meta.cacheHits ?? 0} cache hits).`
          : 'Portfolio synced with GitHub.'
      );
    } catch (err) {
      setError(err.message || 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  }

  async function handlePublishToggle() {
    if (!portfolio) return;
    setError('');
    setNotice('');
    setPublishing(true);
    try {
      const updated =
        portfolio.status === 'PUBLISHED'
          ? await unpublishPortfolio()
          : await publishPortfolio(portfolio.slug);
      setPortfolio(normalizePortfolio(updated));
      setNotice(
        updated.status === 'PUBLISHED'
          ? `Portfolio published at /u/${updated.slug}`
          : 'Portfolio unpublished (now READY).'
      );
    } catch (err) {
      setError(err.message || 'Could not update publish status.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleCopyLink() {
    if (!portfolio?.slug || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const url = `${window.location.origin}/u/${portfolio.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`Copy failed. Public URL: ${url}`);
    }
  }

  if (loading) {
    return <LoadingState label="Loading your creator dashboard…" hint="Fetching portfolio status and analytics." />;
  }

  if (!portfolio) {
    return (
      <div className="page-stack">
        <section className="dash-header">
          <div>
            <p className="dash-kicker">Creator Workspace</p>
            <h1>Welcome, {user?.name || 'Developer'}</h1>
          </div>
          <div className={`health-pill ${health.ok ? 'health-ok' : 'health-down'}`}>
            <Activity size={14} aria-hidden="true" />
            <span>{health.ok ? 'API Online' : 'API Offline'}</span>
          </div>
        </section>

        <EmptyState
          title="No portfolio generated yet"
          description="Enter your GitHub username in the generator to fetch your repositories, rank top projects, and build your live portfolio."
          action={
            <div className="guard-actions">
              <button type="button" className="btn-primary" onClick={() => navigateTo('/app/generate')}>
                <Sparkles size={15} aria-hidden="true" /> Generate from GitHub
              </button>
              <button type="button" className="btn-secondary" onClick={() => navigateTo('/app/editor')}>
                <PenSquare size={15} aria-hidden="true" /> Create Blank Draft
              </button>
            </div>
          }
        />
      </div>
    );
  }

  const isPublished = portfolio.status === 'PUBLISHED';
  const resumeUrl = getResumePdfUrl(portfolio.slug);

  return (
    <div className="page-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Creator Workspace</p>
          <h1>Welcome, {user?.name || portfolio.profile.name}</h1>
          <p className="dash-sub">
            Public URL: <code>/u/{portfolio.slug}</code> · Last synced: {formatRelativeDate(portfolio.lastSyncedAt)}
          </p>
        </div>

        <div className="dash-header-meta">
          <div className={`health-pill ${health.ok ? 'health-ok' : 'health-down'}`}>
            <Activity size={14} aria-hidden="true" />
            <span>{health.ok ? 'API Online' : 'API Offline'}</span>
          </div>
          <PortfolioStatusBadge status={portfolio.status} />
        </div>
      </section>

      {portfolio.status === 'TAKEN_DOWN' && (
        <StatusBanner variant="error" title="Portfolio taken down by Admin">
          {portfolio.takedownReason || 'Please review your portfolio content and contact an administrator.'}
        </StatusBanner>
      )}

      {notice && (
        <StatusBanner variant="success" title="Updated">
          {notice}
        </StatusBanner>
      )}

      {error && (
        <StatusBanner variant="error" title="Action failed">
          {error}
        </StatusBanner>
      )}

      <div className="dash-grid">
        <section className="dash-card" aria-label="Quick actions">
          <h2>Quick Actions</h2>
          <p className="dash-card-desc">
            Template: <strong>{portfolio.templateId}</strong> · Theme: <strong>{portfolio.theme.mode}</strong>
          </p>
          <div className="dash-action-row">
            <button type="button" className="btn-primary btn-sm" onClick={() => navigateTo('/app/editor')}>
              <PenSquare size={14} aria-hidden="true" /> Edit Portfolio
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={handleSync}
              disabled={syncing || portfolio.status === 'TAKEN_DOWN'}
            >
              <RefreshCw size={14} className={syncing ? 'spin' : ''} aria-hidden="true" />
              <span>{syncing ? 'Syncing…' : 'Sync GitHub'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={handlePublishToggle}
              disabled={publishing || portfolio.status === 'TAKEN_DOWN'}
            >
              <Globe size={14} aria-hidden="true" />
              <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => navigateTo('/app/templates')}>
              <Layers size={14} aria-hidden="true" /> Templates
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => navigateTo('/app/generate')}>
              <Sparkles size={14} aria-hidden="true" /> Re-generate
            </button>
            {isPublished && (
              <>
                <button type="button" className="btn-secondary btn-sm" onClick={handleCopyLink}>
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
                <a href={resumeUrl} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">
                  <Download size={14} aria-hidden="true" /> Download PDF
                </a>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => navigateTo(`/u/${encodeURIComponent(portfolio.slug)}`)}
                >
                  <ExternalLink size={14} aria-hidden="true" /> View Live
                </button>
              </>
            )}
          </div>
        </section>

        <section className="dash-card" aria-label="Portfolio views chart">
          <div className="card-head-row">
            <h2>
              <BarChart3 size={16} aria-hidden="true" /> Views (Last 30 Days)
            </h2>
            <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/app/analytics')}>
              Full Analytics
            </button>
          </div>
          <div className="kpi-mini-row">
            <div>
              <strong>{analytics?.totalViews ?? 0}</strong>
              <span>Views</span>
            </div>
            <div>
              <strong>{analytics?.totalDownloads ?? 0}</strong>
              <span>PDF Downloads</span>
            </div>
            <div>
              <strong>{analytics?.totalProjectClicks ?? 0}</strong>
              <span>Project Clicks</span>
            </div>
          </div>
          <ViewsLineChart data={analytics?.viewsByDay || []} label="Views over last 30 days" />
        </section>
      </div>

      <section className="dash-card" aria-label="Open Graph share preview">
        <h2>Link Share Card Preview (OG Meta)</h2>
        <div className="og-preview-card">
          {portfolio.profile.avatarUrl && (
            <img src={portfolio.profile.avatarUrl} alt={`${portfolio.profile.name} avatar`} />
          )}
          <div>
            <small>/u/{portfolio.slug}</small>
            <h3>{portfolio.profile.name} — {portfolio.headline.value || 'Developer Portfolio'}</h3>
            <p>{portfolio.bio.value || 'Generated developer portfolio and ATS resume from GitHub.'}</p>
          </div>
        </div>
      </section>

      <section className="dash-preview">
        <div className="card-head-row">
          <h2>Portfolio Preview ({portfolio.templateId})</h2>
          <button type="button" className="btn-secondary btn-sm" onClick={() => navigateTo('/app/editor')}>
            Open Split Editor
          </button>
        </div>
        <PortfolioTemplateRenderer
          portfolio={portfolio}
          resumeUrl={isPublished ? resumeUrl : ''}
        />
      </section>
    </div>
  );
}
