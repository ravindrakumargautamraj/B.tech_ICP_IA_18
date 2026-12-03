import { useState } from 'react';
import { Sparkles, ArrowRight, MapPin, Building2, Users, BookOpen, ExternalLink, Layers, Check } from 'lucide-react';
import { fetchGithubPreview } from '../services/api.js';
import { validateGithubUsername, sanitizeHttpUrl } from '../utils/validation.js';
import { buildDraftFromGithubProfile, saveLocalDraft, TEMPLATE_METADATA } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { useAuth } from '../context/AuthContext.jsx';
import { GithubIcon } from '../components/Icons.jsx';
import { StatusBanner } from '../components/Feedback.jsx';

const SAMPLE_USERNAMES = ['octocat', 'gaearon', 'sindresorhus'];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [username, setUsername] = useState('');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function runPreview(targetUsername) {
    setError('');
    setPreview(null);

    const check = validateGithubUsername(targetUsername);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setLoading(true);
    try {
      const result = await fetchGithubPreview(check.value);
      setPreview(result);
    } catch (err) {
      setError(err.message || 'Could not generate preview. Check that the backend is running.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runPreview(username);
  }

  function handleQuickPick(sample) {
    setUsername(sample);
    runPreview(sample);
  }

  function handleCustomizeDraft() {
    if (!preview?.profile) return;
    const draft = buildDraftFromGithubProfile(preview.profile);
    saveLocalDraft(draft);
    navigateTo(isAuthenticated ? '/editor' : '/login');
  }

  function handleOpenTemplateDemo() {
    if (preview?.profile) {
      const draft = buildDraftFromGithubProfile(preview.profile);
      saveLocalDraft(draft);
      navigateTo(`/u/${encodeURIComponent(draft.slug)}`);
      return;
    }
    navigateTo('/u/demo');
  }

  const profile = preview?.profile;
  const safeBlogUrl = sanitizeHttpUrl(profile?.blog);

  return (
    <div className="landing-stack">
      <section className="hero">
        <div className="eyebrow">
          <Sparkles size={15} aria-hidden="true" /> YOUR GITHUB, REIMAGINED
        </div>
        <h1>
          Turn your GitHub into a <span>career-ready portfolio.</span>
        </h1>
        <p className="subtitle">
          Enter your GitHub username. Fetch your developer profile, rank your top repositories, refine copy in the
          editor, and publish with Minimal, Bento, or Terminal templates.
        </p>

        <form className="search" onSubmit={handleSubmit} noValidate>
          <GithubIcon size={21} />
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter GitHub username (e.g. octocat)"
            aria-label="GitHub username"
            autoComplete="off"
          />
          <button type="submit" disabled={loading}>
            {loading ? 'Generating…' : 'Generate'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>

        <div className="quick-examples" aria-label="Try sample GitHub usernames">
          <span>Try:</span>
          {SAMPLE_USERNAMES.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip-btn"
              disabled={loading}
              onClick={() => handleQuickPick(sample)}
            >
              @{sample}
            </button>
          ))}
        </div>

        {error && (
          <div className="hero-banner">
            <StatusBanner variant="error" title="Preview failed">
              {error}
            </StatusBanner>
          </div>
        )}

        {profile && (
          <section className="profile-card" aria-label="GitHub profile preview">
            <div className="profile-card-head">
              <img src={profile.avatar_url} alt={`${profile.login || 'GitHub'} avatar`} />
              <div className="profile-card-info">
                <div className="profile-title-row">
                  <h2>{profile.name || profile.login}</h2>
                  <span className="badge badge-info">Cache: {preview.cache}</span>
                </div>
                <p className="profile-handle">@{profile.login}</p>
                <p className="profile-bio">{profile.bio || 'No bio added yet on GitHub.'}</p>
              </div>
            </div>

            <div className="profile-meta">
              {profile.company && (
                <span><Building2 size={14} aria-hidden="true" /> {profile.company}</span>
              )}
              {profile.location && (
                <span><MapPin size={14} aria-hidden="true" /> {profile.location}</span>
              )}
              {typeof profile.public_repos === 'number' && (
                <span><BookOpen size={14} aria-hidden="true" /> {profile.public_repos} public repos</span>
              )}
              {typeof profile.followers === 'number' && (
                <span><Users size={14} aria-hidden="true" /> {profile.followers} followers</span>
              )}
              {typeof preview.repositories === 'number' && (
                <span><Check size={14} aria-hidden="true" /> {preview.repositories} eligible repos synced</span>
              )}
            </div>

            <div className="profile-actions">
              <button type="button" className="btn-primary btn-sm" onClick={handleCustomizeDraft}>
                {isAuthenticated ? 'Customize in Editor' : 'Sign in to Edit & Save'}
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={handleOpenTemplateDemo}>
                <Layers size={15} aria-hidden="true" /> Preview Templates
              </button>
              {profile.html_url && (
                <a className="btn-ghost btn-sm" href={profile.html_url} target="_blank" rel="noreferrer">
                  GitHub <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
              {safeBlogUrl && (
                <a className="btn-ghost btn-sm" href={safeBlogUrl} target="_blank" rel="noreferrer">
                  Website <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          </section>
        )}

        <div className="hint">Free preview · Public GitHub data · Snapshot cached on backend</div>
      </section>

      <section id="how" className="steps">
        <h2>From repositories to portfolio</h2>
        <div className="step-grid">
          <article>
            <b>01</b>
            <h3>Connect GitHub</h3>
            <p>Fetch public profile and repository data with smart Snapshot caching.</p>
          </article>
          <article>
            <b>02</b>
            <h3>AI &amp; Editor Control</h3>
            <p>Score top projects, refine descriptions, and protect manual edits from overwrites.</p>
          </article>
          <article>
            <b>03</b>
            <h3>Templates &amp; ATS Resume</h3>
            <p>Switch between Minimal, Bento, and Terminal layouts and export a clean one-page resume.</p>
          </article>
        </div>
      </section>

      <section className="steps" aria-label="Portfolio templates">
        <h2>Three built-in portfolio templates</h2>
        <div className="step-grid">
          {TEMPLATE_METADATA.map((tpl) => (
            <article key={tpl.id} className="template-showcase-card">
              <span className="badge badge-neutral">{tpl.id}</span>
              <h3>{tpl.name}</h3>
              <p>{tpl.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
