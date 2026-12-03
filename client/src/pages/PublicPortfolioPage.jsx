import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Share2, Check } from 'lucide-react';
import { getPublicPortfolio, getResumePdfUrl, trackPublicEvent } from '../services/api.js';
import { buildSeoDescription, normalizePortfolio } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState } from '../components/Feedback.jsx';
import PortfolioTemplateRenderer from '../components/templates/PortfolioTemplates.jsx';

function setMetaTag(attrName, attrValue, content) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function applySeoMeta(portfolio) {
  if (typeof document === 'undefined' || !portfolio) return;
  const title = `${portfolio.profile.name} (@${portfolio.profile.githubUsername || portfolio.slug}) — Developer Portfolio`;
  const description = buildSeoDescription(portfolio);
  const url = typeof window !== 'undefined' ? window.location.href : '';

  document.title = title;
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:type', 'profile');
  if (url) setMetaTag('property', 'og:url', url);
  if (portfolio.profile.avatarUrl) setMetaTag('property', 'og:image', portfolio.profile.avatarUrl);
}

export default function PublicPortfolioPage({ slug }) {
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setError('');
    setPortfolio(null);

    getPublicPortfolio(slug)
      .then((data) => {
        if (!active) return;
        const normalized = normalizePortfolio(data);
        setPortfolio(normalized);
        applySeoMeta(normalized);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || 'Unable to load this portfolio right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (typeof document !== 'undefined') {
        document.title = 'DevFolio AI — GitHub Portfolio Generator';
      }
    };
  }, [slug]);

  function handleProjectClick(proj) {
    const projectId = proj._id || proj.repoId || proj.title;
    trackPublicEvent(slug, {
      type: 'PROJECT_CLICK',
      projectId: String(projectId || ''),
      referrer: typeof document !== 'undefined' ? document.referrer || '' : ''
    }).catch(() => {});
  }

  async function handleCopyLink() {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  if (loading) {
    return <LoadingState label={`Loading /u/${slug}…`} hint="Fetching published portfolio." />;
  }

  if (notFound || (!portfolio && !error)) {
    return (
      <EmptyState
        title="404 — Portfolio not found"
        description={`No published portfolio exists at /u/${slug}. Unpublished or taken-down portfolios are hidden.`}
        action={
          <div className="guard-actions">
            <button type="button" className="btn-primary" onClick={() => navigateTo('/')}>
              Generate Your Own
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigateTo('/u/aman-codes')}>
              View Sample Portfolio
            </button>
          </div>
        }
      />
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Could not load portfolio"
        description={error}
        action={
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/')}>
            <ArrowLeft size={15} aria-hidden="true" /> Return Home
          </button>
        }
      />
    );
  }

  const resumeUrl = getResumePdfUrl(portfolio.slug || slug);

  return (
    <div className="page-stack">
      <div className="public-bar">
        <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/')}>
          <ArrowLeft size={15} aria-hidden="true" /> Home
        </button>

        <div className="public-bar-actions">
          <button type="button" className="btn-secondary btn-sm" onClick={handleCopyLink}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
            <span>{copied ? 'Link copied' : 'Share link'}</span>
          </button>
          <a href={resumeUrl} target="_blank" rel="noreferrer" className="btn-primary btn-sm">
            <Download size={14} aria-hidden="true" /> Download Resume PDF
          </a>
        </div>
      </div>

      <PortfolioTemplateRenderer
        portfolio={portfolio}
        resumeUrl={resumeUrl}
        onProjectClick={handleProjectClick}
      />
    </div>
  );
}
