import { useEffect, useState } from 'react';
import {
  Activity,
  ExternalLink,
  FileText,
  Layers,
  PenSquare,
  Printer,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  checkApiHealth,
  fetchGithubPreview,
  generatePortfolioFromGithub,
  getMyPortfolio,
  getResumePdfEndpoint,
  updateMyPortfolio
} from '../services/api.js';
import {
  buildDraftFromGithubProfile,
  loadLocalDraft,
  normalizePortfolio,
  saveLocalDraft,
  TEMPLATE_METADATA
} from '../utils/portfolio.js';
import { validateGithubUsername } from '../utils/validation.js';
import { navigateTo } from '../utils/router.js';
import { LoadingState, PortfolioStatusBadge, StatusBanner } from '../components/Feedback.jsx';
import PortfolioTemplateRenderer, {
  createDemoPortfolio,
  getVisibleProjects
} from '../components/templates/PortfolioTemplates.jsx';

const GENERATION_STEPS = [
  'Fetching GitHub profile & repositories',
  'Scoring & ranking top projects',
  'Generating grounded bio & descriptions',
  'Ready for editing & publishing'
];

export default function DashboardPage() {
  const { token, user } = useAuth();
  const [health, setHealth] = useState({ checked: false, ok: false, message: 'Checking API…' });
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendNotice, setBackendNotice] = useState('');
  const [syncUsername, setSyncUsername] = useState('');
  const [syncStep, setSyncStep] = useState(-1);
  const [syncMessage, setSyncMessage] = useState('');
  const [syncError, setSyncError] = useState('');
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumePreset, setResumePreset] = useState('standard');

  useEffect(() => {
    let active = true;

    async function initDashboard() {
      try {
        const res = await checkApiHealth();
        if (active) setHealth({ checked: true, ok: true, message: res.message || 'API is healthy' });
      } catch (err) {
        if (active) setHealth({ checked: true, ok: false, message: err.message });
      }

      try {
        const remote = await getMyPortfolio(token);
        if (!active) return;
        if (remote) {
          const normalized = normalizePortfolio(remote);
          setPortfolio(normalized);
          saveLocalDraft(normalized);
          setSyncUsername(normalized.githubUsername || '');
        } else {
          const local = loadLocalDraft() || createDemoPortfolio();
          setPortfolio(local);
          setSyncUsername(local.githubUsername || '');
        }
      } catch (err) {
        if (!active) return;
        const local = loadLocalDraft() || createDemoPortfolio();
        setPortfolio(local);
        setSyncUsername(local.githubUsername || '');
        if (err.isEndpointUnavailable) {
          setBackendNotice(
            'Backend dependency: GET /api/v1/portfolios/me is not mounted yet in server/src/app.js. Showing your local browser draft so you can preview templates and edit safely.'
          );
        } else {
          setBackendNotice(err.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initDashboard();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleTemplateSwitch(templateId) {
    if (!portfolio) return;
    const updated = normalizePortfolio({ ...portfolio, templateId });
    setPortfolio(updated);
    saveLocalDraft(updated);
    try {
      await updateMyPortfolio(token, { templateId });
      setSyncMessage(`Template updated to ${templateId}.`);
    } catch (err) {
      if (err.isEndpointUnavailable) {
        setSyncMessage(`Template switched to ${templateId} in local draft (awaiting backend /portfolios/me mount).`);
      } else {
        setSyncError(err.message);
      }
    }
  }

  async function handleSyncFromGithub(e) {
    e.preventDefault();
    setSyncError('');
    setSyncMessage('');

    const check = validateGithubUsername(syncUsername);
    if (!check.valid) {
      setSyncError(check.error);
      return;
    }

    setSyncStep(0);
    try {
      const generated = await generatePortfolioFromGithub(token, check.value);
      setSyncStep(3);
      const normalized = normalizePortfolio(generated);
      setPortfolio(normalized);
      saveLocalDraft(normalized);
      setSyncMessage(`Synced and generated portfolio for @${check.value}.`);
    } catch (err) {
      if (err.isEndpointUnavailable || err.isNetworkError) {
        try {
          setSyncStep(1);
          const preview = await fetchGithubPreview(check.value);
          setSyncStep(3);
          const drafted = buildDraftFromGithubProfile(preview.profile);
          setPortfolio(drafted);
          saveLocalDraft(drafted);
          setSyncMessage(
            `Fetched @${check.value} via /github/preview (${preview.cache}). Full AI scoring/generation endpoint (/portfolios/me/generate) is pending backend wiring.`
          );
        } catch (previewErr) {
          setSyncStep(-1);
          setSyncError(previewErr.message);
        }
      } else {
        setSyncStep(-1);
        setSyncError(err.message);
      }
    }
  }

  if (loading) {
    return <LoadingState label="Loading your dashboard…" hint="Checking API health and portfolio state." />;
  }

  const activePortfolio = portfolio || createDemoPortfolio();
  const visibleProjects = getVisibleProjects(activePortfolio);

  return (
    <div className="dash-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Creator Workspace</p>
          <h1>Welcome, {user?.name || 'Developer'}</h1>
          <p className="dash-sub">
            Manage your GitHub snapshot sync, portfolio template, and single-page ATS resume.
          </p>
        </div>

        <div className="dash-header-meta">
          <div className={`health-pill ${health.ok ? 'health-ok' : 'health-down'}`}>
            <Activity size={14} aria-hidden="true" />
            <span>{health.checked ? (health.ok ? 'Backend API online' : 'Backend offline') : 'Checking…'}</span>
          </div>
          <PortfolioStatusBadge status={activePortfolio.status} />
        </div>
      </section>

      {backendNotice && (
        <StatusBanner variant="warning" title="Backend integration notice">
          {backendNotice}
        </StatusBanner>
      )}

      {syncMessage && (
        <StatusBanner variant="success" title="Updated">
          {syncMessage}
        </StatusBanner>
      )}

      {syncError && (
        <StatusBanner variant="error" title="Action failed">
          {syncError}
        </StatusBanner>
      )}

      <div className="dash-grid">
        <section className="dash-card" aria-label="GitHub sync and AI generation">
          <h2>
            <Sparkles size={18} aria-hidden="true" /> Sync GitHub &amp; Generate
          </h2>
          <p className="dash-card-desc">
            Pull profile and repository data from GitHub while preserving fields marked as manually edited.
          </p>

          <form className="dash-sync-form" onSubmit={handleSyncFromGithub}>
            <input
              type="text"
              value={syncUsername}
              onChange={(e) => setSyncUsername(e.target.value)}
              placeholder="GitHub username (e.g. octocat)"
              aria-label="GitHub username to sync"
            />
            <button type="submit" className="btn-primary btn-sm" disabled={syncStep >= 0 && syncStep < 3}>
              <RefreshCw size={15} className={syncStep >= 0 && syncStep < 3 ? 'spin' : ''} aria-hidden="true" />
              <span>Sync GitHub</span>
            </button>
          </form>

          {syncStep >= 0 && (
            <ol className="progress-steps" aria-label="Generation progress">
              {GENERATION_STEPS.map((label, idx) => (
                <li key={label} className={idx <= syncStep ? 'step-active' : ''}>
                  <span>{idx + 1}.</span> {label}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="dash-card" aria-label="Portfolio summary and quick actions">
          <h2>
            <Layers size={18} aria-hidden="true" /> Portfolio Actions
          </h2>
          <p className="dash-card-desc">
            Public slug: <code>/u/{activePortfolio.slug}</code> · {visibleProjects.length} visible project(s)
          </p>

          <div className="dash-action-row">
            <button type="button" className="btn-primary btn-sm" onClick={() => navigateTo('/editor')}>
              <PenSquare size={15} aria-hidden="true" /> Open Editor
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => navigateTo(`/u/${encodeURIComponent(activePortfolio.slug)}`)}
            >
              <ExternalLink size={15} aria-hidden="true" /> Public View
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setResumeOpen((v) => !v)}>
              <FileText size={15} aria-hidden="true" /> {resumeOpen ? 'Hide ATS Resume' : 'ATS Resume Preview'}
            </button>
          </div>

          <div className="tpl-switcher" role="group" aria-label="Select portfolio template">
            {TEMPLATE_METADATA.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={`tpl-switch-btn ${activePortfolio.templateId === tpl.id ? 'tpl-switch-active' : ''}`}
                onClick={() => handleTemplateSwitch(tpl.id)}
              >
                {tpl.name}
              </button>
            ))}
          </div>
        </section>
      </div>

      {resumeOpen && (
        <section className="resume-sheet-wrap" aria-label="Single-page ATS resume preview">
          <div className="resume-toolbar">
            <div>
              <h2>ATS Resume Preview</h2>
              <p>Respects project visibility and editor order (Member 3 schema).</p>
            </div>
            <div className="resume-toolbar-actions">
              <select
                aria-label="Resume density preset"
                value={resumePreset}
                onChange={(e) => setResumePreset(e.target.value)}
              >
                <option value="standard">Standard layout</option>
                <option value="compact">Compact layout</option>
              </select>
              <button type="button" className="btn-secondary btn-sm" onClick={() => window.print()}>
                <Printer size={15} aria-hidden="true" /> Print / Save PDF
              </button>
              <a
                className="btn-ghost btn-sm"
                href={getResumePdfEndpoint()}
                target="_blank"
                rel="noreferrer"
                title="Requires backend /api/v1/portfolios/me/resume endpoint"
              >
                Backend PDF Route
              </a>
            </div>
          </div>

          <article className={`resume-sheet resume-${resumePreset}`}>
            <header>
              <h3>{activePortfolio.name || activePortfolio.githubUsername || 'Developer'}</h3>
              {activePortfolio.headline?.value && <p className="resume-headline">{activePortfolio.headline.value}</p>}
              <p className="resume-contact">
                {[
                  activePortfolio.email,
                  activePortfolio.location,
                  activePortfolio.links?.github,
                  activePortfolio.links?.website
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </header>

            {activePortfolio.bio?.value && (
              <section>
                <h4>Summary</h4>
                <p>{activePortfolio.bio.value}</p>
              </section>
            )}

            {activePortfolio.skills.length > 0 && (
              <section>
                <h4>Skills</h4>
                <p>{activePortfolio.skills.join(', ')}</p>
              </section>
            )}

            <section>
              <h4>Selected Projects</h4>
              {visibleProjects.length === 0 ? (
                <p>No visible projects selected.</p>
              ) : (
                <ul>
                  {visibleProjects.map((proj, idx) => (
                    <li key={proj.repoId || `${proj.title}-${idx}`}>
                      <strong>{proj.title || 'Project'}</strong>
                      {proj.tags.length > 0 ? ` (${proj.tags.join(', ')})` : ''}
                      {proj.description?.value ? ` — ${proj.description.value}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </article>
        </section>
      )}

      <section className="dash-preview" aria-label="Live portfolio template preview">
        <div className="dash-preview-head">
          <h2>Live Template Preview ({activePortfolio.templateId})</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/editor')}>
            Edit content
          </button>
        </div>
        <PortfolioTemplateRenderer portfolio={activePortfolio} />
      </section>
    </div>
  );
}
