import { useEffect, useState } from 'react';
import { Check, Eye, Monitor, Smartphone } from 'lucide-react';
import { getMyPortfolio, getTemplates, updateMyPortfolio } from '../services/api.js';
import { FONT_PAIR_METADATA, normalizePortfolio, TEMPLATE_METADATA } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState, StatusBanner } from '../components/Feedback.jsx';
import PortfolioTemplateRenderer from '../components/templates/PortfolioTemplates.jsx';

export default function TemplatesPage() {
  const [portfolio, setPortfolio] = useState(null);
  const [templates, setTemplates] = useState(TEMPLATE_METADATA);
  const [previewId, setPreviewId] = useState('minimal');
  const [previewMode, setPreviewMode] = useState('dark');
  const [previewAccent, setPreviewAccent] = useState('#4F46E5');
  const [previewFont, setPreviewFont] = useState('sans');
  const [device, setDevice] = useState('desktop');
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.allSettled([getTemplates(), getMyPortfolio()])
      .then(([tplRes, portRes]) => {
        if (!active) return;
        if (tplRes.status === 'fulfilled' && Array.isArray(tplRes.value) && tplRes.value.length > 0) {
          const merged = tplRes.value.map((item) => {
            const localMeta = TEMPLATE_METADATA.find((m) => m.id === item.key) || {};
            return {
              id: item.key,
              name: item.name || localMeta.name || item.key,
              tagline: localMeta.tagline || 'Portfolio Template',
              summary: item.description || localMeta.summary || ''
            };
          });
          setTemplates(merged);
        }

        if (portRes.status === 'fulfilled' && portRes.value) {
          const norm = normalizePortfolio(portRes.value);
          setPortfolio(norm);
          setPreviewId(norm.templateId);
          setPreviewMode(norm.theme.mode);
          setPreviewAccent(norm.theme.accent);
          setPreviewFont(norm.theme.fontPair);
        } else if (portRes.reason?.status !== 404) {
          setError(portRes.reason?.message || 'Could not load portfolio.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleApply(targetId = previewId) {
    setError('');
    setNotice('');
    setApplying(true);
    try {
      const updated = await updateMyPortfolio({
        templateId: targetId,
        theme: {
          accent: previewAccent,
          mode: previewMode,
          fontPair: previewFont
        }
      });
      const norm = normalizePortfolio(updated);
      setPortfolio(norm);
      setPreviewId(norm.templateId);
      setNotice(`Applied "${norm.templateId}" template and theme without losing any edits.`);
    } catch (err) {
      setError(err.message || 'Could not apply template.');
    } finally {
      setApplying(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading template gallery…" hint="Fetching available templates and your portfolio." />;
  }

  if (!portfolio) {
    return (
      <EmptyState
        title="Generate a portfolio first"
        description="Once you have a portfolio draft, you can preview and switch templates with one click."
        action={
          <button type="button" className="btn-primary" onClick={() => navigateTo('/app/generate')}>
            Generate from GitHub
          </button>
        }
      />
    );
  }

  const previewPortfolio = {
    ...portfolio,
    templateId: previewId,
    theme: {
      accent: previewAccent,
      mode: previewMode,
      fontPair: previewFont
    }
  };

  return (
    <div className="page-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Template &amp; Theme Studio</p>
          <h1>Templates Gallery</h1>
          <p className="dash-sub">
            Preview any template with your real portfolio data before applying. Switching preserves all manual edits.
          </p>
        </div>
      </section>

      {notice && (
        <StatusBanner variant="success" title="Template applied">
          {notice}
        </StatusBanner>
      )}
      {error && (
        <StatusBanner variant="error" title="Update failed">
          {error}
        </StatusBanner>
      )}

      <div className="step-grid">
        {templates.map((tpl) => {
          const isCurrent = portfolio.templateId === tpl.id;
          const isPreviewing = previewId === tpl.id;
          return (
            <article
              key={tpl.id}
              className={`template-showcase-card ${isPreviewing ? 'tpl-card-selected' : ''}`}
            >
              <div className={`tpl-thumb tpl-thumb-${tpl.id}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="tpl-showcase-head">
                <span className="badge badge-neutral">{tpl.id}</span>
                {isCurrent && <span className="badge badge-success">Active</span>}
              </div>
              <h3>{tpl.name}</h3>
              <p>{tpl.summary}</p>
              <div className="dash-action-row">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setPreviewId(tpl.id)}
                >
                  <Eye size={14} aria-hidden="true" /> {isPreviewing ? 'Previewing' : 'Preview'}
                </button>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={applying}
                  onClick={() => handleApply(tpl.id)}
                >
                  <Check size={14} aria-hidden="true" /> {isCurrent ? 'Re-apply' : 'Apply Template'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <section className="dash-card">
        <div className="tpl-preview-controls">
          <div className="tpl-theme-inputs">
            <label>
              <span>Accent</span>
              <input
                type="color"
                value={previewAccent}
                onChange={(e) => setPreviewAccent(e.target.value)}
                aria-label="Preview accent color"
              />
            </label>
            <label>
              <span>Mode</span>
              <select value={previewMode} onChange={(e) => setPreviewMode(e.target.value)}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
            <label>
              <span>Font Pair</span>
              <select value={previewFont} onChange={(e) => setPreviewFont(e.target.value)}>
                {FONT_PAIR_METADATA.map((fp) => (
                  <option key={fp.id} value={fp.id}>
                    {fp.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="dash-action-row">
            <button
              type="button"
              className={`btn-secondary btn-sm ${device === 'desktop' ? 'btn-active-pill' : ''}`}
              onClick={() => setDevice('desktop')}
            >
              <Monitor size={14} aria-hidden="true" /> Desktop
            </button>
            <button
              type="button"
              className={`btn-secondary btn-sm ${device === 'mobile' ? 'btn-active-pill' : ''}`}
              onClick={() => setDevice('mobile')}
            >
              <Smartphone size={14} aria-hidden="true" /> Mobile (360px)
            </button>
            <button type="button" className="btn-primary btn-sm" disabled={applying} onClick={() => handleApply(previewId)}>
              <Check size={14} aria-hidden="true" /> Save &amp; Apply ({previewId})
            </button>
          </div>
        </div>

        <div className={device === 'mobile' ? 'device-frame-mobile' : 'device-frame-desktop'}>
          <PortfolioTemplateRenderer portfolio={previewPortfolio} />
        </div>
      </section>
    </div>
  );
}
