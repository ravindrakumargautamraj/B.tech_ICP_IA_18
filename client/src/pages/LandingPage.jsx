import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, HelpCircle, Layers, Sparkles } from 'lucide-react';
import { getPublicSitemap } from '../services/api.js';
import { TEMPLATE_METADATA } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { validateGithubUsername } from '../utils/validation.js';
import { StatusBanner } from '../components/Feedback.jsx';

const SAMPLE_USERNAMES = ['torvalds', 'octocat', 'gaearon'];

const SAMPLE_PORTFOLIOS = [
  {
    slug: 'aman-codes',
    name: 'Aman Verma',
    role: 'Full-Stack MERN & Cloud Engineer',
    template: 'minimal',
    stack: ['TypeScript', 'React', 'Node.js']
  },
  {
    slug: 'priya-builds',
    name: 'Priya Sharma',
    role: 'AI & Backend Systems Developer',
    template: 'bento',
    stack: ['Python', 'FastAPI', 'Go']
  },
  {
    slug: 'rohan-cli',
    name: 'Rohan Kulkarni',
    role: 'Systems & DevOps Tooling Engineer',
    template: 'terminal',
    stack: ['Go', 'Rust', 'CLI']
  }
];

const FAQS = [
  {
    q: 'How fast does a portfolio generate?',
    a: 'Under 20 seconds. We paginate your public repositories, score the top candidates, clean only the top READMEs, and use cached snapshots for instant repeat previews.'
  },
  {
    q: 'Will clicking Sync overwrite my manual edits?',
    a: 'No. Every edited headline, bio, or project description is protected with an isEdited flag, so GitHub Sync merges new repos without touching your copy.'
  },
  {
    q: 'Does the resume PDF match my edited projects?',
    a: 'Yes. The one-page ATS-friendly PDF is generated directly from your edited portfolio, honoring hidden projects, custom projects, and your exact order.'
  },
  {
    q: 'Can visitors try it without signing up?',
    a: 'Yes! Enter any GitHub username above for an unsaved live preview (up to 3/hour per IP), then sign up to save, customize, and publish to /u/:slug.'
  }
];

export default function LandingPage() {
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [sitemapSlugs, setSitemapSlugs] = useState([]);

  useEffect(() => {
    let active = true;
    getPublicSitemap()
      .then((items) => {
        if (active && Array.isArray(items)) {
          setSitemapSlugs(items.map((item) => item.slug));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const check = validateGithubUsername(username);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    navigateTo(`/preview/${encodeURIComponent(check.value)}`);
  }

  return (
    <div className="landing-stack">
      <section className="hero">
        <div className="eyebrow">
          <Sparkles size={14} aria-hidden="true" /> GITHUB → PORTFOLIO &amp; ATS RESUME
        </div>
        <h1>
          Type a GitHub username. Get a <span>live portfolio &amp; PDF.</span>
        </h1>
        <p className="subtitle">
          Automatically rank your best repositories, craft concise AI project summaries from READMEs, switch between 3
          distinct templates, and download a one-page ATS resume.
        </p>

        <form className="search" onSubmit={handleSubmit} noValidate>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
            <path d="M9 18c-4.51 2-5-2-7-2" />
          </svg>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter GitHub username (e.g. torvalds)"
            aria-label="GitHub username"
            autoComplete="off"
          />
          <button type="submit">
            Generate <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>

        <div className="quick-examples" aria-label="Try sample GitHub usernames">
          <span>Try live preview:</span>
          {SAMPLE_USERNAMES.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip-btn"
              onClick={() => navigateTo(`/preview/${encodeURIComponent(sample)}`)}
            >
              @{sample}
            </button>
          ))}
        </div>

        {error && (
          <div className="hero-banner">
            <StatusBanner variant="error" title="Invalid username">
              {error}
            </StatusBanner>
          </div>
        )}

        <div className="hint">
          Free unsaved preview (3/hr) · Cached snapshots · No scraping · Public GitHub REST &amp; GraphQL APIs
        </div>
      </section>

      <section id="how" className="landing-section">
        <div className="section-head">
          <h2>How it works</h2>
          <p>From public repositories to a published portfolio and ATS resume in under a minute.</p>
        </div>
        <div className="step-grid">
          <article>
            <b>01</b>
            <h3>Fetch &amp; Rank</h3>
            <p>Paginates public repos, excludes forks/empty/archived projects, and scores top 6 candidates.</p>
          </article>
          <article>
            <b>02</b>
            <h3>AI Summaries + Cache</h3>
            <p>Cleans top READMEs to 6,000 chars, outputs Zod-validated JSON with fallbacks, and caches with ETags.</p>
          </article>
          <article>
            <b>03</b>
            <h3>Edit, Publish &amp; Export</h3>
            <p>Customize in split-screen, switch templates without data loss, publish to /u/:slug, and export PDF.</p>
          </article>
        </div>
      </section>

      <section className="landing-section" aria-label="Template gallery">
        <div className="section-head">
          <h2>Three distinct portfolio templates</h2>
          <p>One portfolio data model rendered into three responsive layouts with accent, mode, and font-pair controls.</p>
        </div>
        <div className="step-grid">
          {TEMPLATE_METADATA.map((tpl) => (
            <article key={tpl.id} className="template-showcase-card">
              <div className={`tpl-thumb tpl-thumb-${tpl.id}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="tpl-showcase-head">
                <span className="badge badge-neutral">{tpl.id}</span>
                <small>{tpl.tagline}</small>
              </div>
              <h3>{tpl.name}</h3>
              <p>{tpl.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-label="Sample portfolios">
        <div className="section-head">
          <h2>Sample published portfolios</h2>
          <p>
            Explore live portfolios across all three templates
            {sitemapSlugs.length > 0 ? ` (${sitemapSlugs.length} published in sitemap)` : ''}.
          </p>
        </div>
        <div className="step-grid">
          {SAMPLE_PORTFOLIOS.map((sample) => (
            <article key={sample.slug} className="sample-card">
              <div className="tpl-showcase-head">
                <span className="badge badge-success">{sample.template}</span>
                <code>/u/{sample.slug}</code>
              </div>
              <h3>{sample.name}</h3>
              <p>{sample.role}</p>
              <div className="sample-tags">
                {sample.stack.map((tech) => (
                  <span key={tech}>{tech}</span>
                ))}
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => navigateTo(`/u/${encodeURIComponent(sample.slug)}`)}
              >
                <ExternalLink size={14} aria-hidden="true" /> Open Portfolio
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-label="Frequently asked questions">
        <div className="section-head">
          <h2>Frequently asked questions</h2>
        </div>
        <div className="faq-grid">
          {FAQS.map((item) => (
            <article key={item.q} className="faq-card">
              <h3>
                <HelpCircle size={16} aria-hidden="true" /> {item.q}
              </h3>
              <p>{item.a}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="cta-card">
        <div>
          <h2>Ready to build yours?</h2>
          <p>Sign up with email or GitHub OAuth to generate, customize, and publish your developer portfolio.</p>
        </div>
        <div className="cta-actions">
          <button type="button" className="btn-primary" onClick={() => navigateTo('/signup')}>
            <Layers size={16} aria-hidden="true" /> Create Free Account
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigateTo('/login')}>
            Sign in
          </button>
        </div>
      </section>
    </div>
  );
}
