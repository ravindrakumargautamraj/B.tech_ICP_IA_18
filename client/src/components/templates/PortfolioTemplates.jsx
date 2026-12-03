import { ExternalLink, GitBranch, Globe, Mail, MapPin, Terminal as TerminalIcon, Sparkles } from 'lucide-react';
import { normalizePortfolio, readFieldValue } from '../../utils/portfolio.js';
import { sanitizeHttpUrl } from '../../utils/validation.js';
import './templates.css';

export function getVisibleProjects(portfolio) {
  const normalized = normalizePortfolio(portfolio);
  return normalized.projects
    .filter((proj) => proj.visible !== false)
    .sort((a, b) => a.order - b.order);
}

function ProjectLinks({ project }) {
  const repoHref = sanitizeHttpUrl(project.repoUrl);
  const liveHref = sanitizeHttpUrl(project.liveUrl);
  if (!repoHref && !liveHref) return null;

  return (
    <div className="tpl-project-links">
      {repoHref && (
        <a href={repoHref} target="_blank" rel="noreferrer">
          <GitBranch size={14} aria-hidden="true" /> Code
        </a>
      )}
      {liveHref && (
        <a href={liveHref} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden="true" /> Live
        </a>
      )}
    </div>
  );
}

function SocialLinks({ portfolio }) {
  const githubHref = sanitizeHttpUrl(portfolio.links?.github);
  const linkedinHref = sanitizeHttpUrl(portfolio.links?.linkedin);
  const websiteHref = sanitizeHttpUrl(portfolio.links?.website);

  if (!githubHref && !linkedinHref && !websiteHref && !portfolio.email) return null;

  return (
    <div className="tpl-socials">
      {githubHref && (
        <a href={githubHref} target="_blank" rel="noreferrer">
          GitHub
        </a>
      )}
      {linkedinHref && (
        <a href={linkedinHref} target="_blank" rel="noreferrer">
          LinkedIn
        </a>
      )}
      {websiteHref && (
        <a href={websiteHref} target="_blank" rel="noreferrer">
          <Globe size={13} aria-hidden="true" /> Website
        </a>
      )}
      {portfolio.email && (
        <a href={`mailto:${encodeURIComponent(portfolio.email)}`}>
          <Mail size={13} aria-hidden="true" /> {portfolio.email}
        </a>
      )}
    </div>
  );
}

function MinimalTemplate({ portfolio, projects }) {
  const displayName = portfolio.name || portfolio.githubUsername || 'Developer';
  const headline = readFieldValue(portfolio.headline);
  const bio = readFieldValue(portfolio.bio);

  return (
    <article className="tpl-minimal">
      <header className="tpl-minimal-header">
        {portfolio.location && (
          <p className="tpl-kicker">
            <MapPin size={13} aria-hidden="true" /> {portfolio.location}
          </p>
        )}
        <h1>{displayName}</h1>
        {headline && <p className="tpl-headline">{headline}</p>}
        {bio && <p className="tpl-bio">{bio}</p>}
        <SocialLinks portfolio={portfolio} />
      </header>

      {portfolio.skills.length > 0 && (
        <section className="tpl-section">
          <h2>Skills &amp; Stack</h2>
          <div className="tpl-tags">
            {portfolio.skills.map((skill, idx) => (
              <span key={`${skill}-${idx}`} className="tpl-tag">
                {skill}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="tpl-section">
        <h2>Selected Projects</h2>
        {projects.length === 0 ? (
          <p className="tpl-empty">No visible projects selected yet.</p>
        ) : (
          <div className="tpl-minimal-projects">
            {projects.map((proj, idx) => (
              <div key={proj.repoId || `${proj.title}-${idx}`} className="tpl-minimal-project">
                <div className="tpl-project-top">
                  <h3>{proj.title || 'Untitled Project'}</h3>
                  <ProjectLinks project={proj} />
                </div>
                {proj.description.value && <p>{proj.description.value}</p>}
                {proj.tags.length > 0 && (
                  <div className="tpl-tags">
                    {proj.tags.map((tag, tIdx) => (
                      <span key={`${tag}-${tIdx}`} className="tpl-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}

function BentoTemplate({ portfolio, projects }) {
  const displayName = portfolio.name || portfolio.githubUsername || 'Developer';
  const headline = readFieldValue(portfolio.headline);
  const bio = readFieldValue(portfolio.bio);

  return (
    <article className="tpl-bento">
      <div className="tpl-bento-grid">
        <div className="tpl-bento-card tpl-bento-hero">
          <span className="tpl-pill">
            <Sparkles size={13} aria-hidden="true" /> Portfolio
          </span>
          <h1>{displayName}</h1>
          {headline && <p className="tpl-headline">{headline}</p>}
          {bio && <p className="tpl-bio">{bio}</p>}
          <SocialLinks portfolio={portfolio} />
        </div>

        <div className="tpl-bento-card tpl-bento-stats">
          <h2>Snapshot</h2>
          <div className="tpl-stat-grid">
            <div>
              <strong>{projects.length}</strong>
              <span>Featured Projects</span>
            </div>
            <div>
              <strong>{portfolio.skills.length}</strong>
              <span>Core Skills</span>
            </div>
          </div>
          {portfolio.location && (
            <p className="tpl-meta-line">
              <MapPin size={14} aria-hidden="true" /> {portfolio.location}
            </p>
          )}
        </div>

        {portfolio.skills.length > 0 && (
          <div className="tpl-bento-card tpl-bento-skills">
            <h2>Core Technologies</h2>
            <div className="tpl-tags">
              {portfolio.skills.map((skill, idx) => (
                <span key={`${skill}-${idx}`} className="tpl-tag">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {projects.length === 0 ? (
          <div className="tpl-bento-card tpl-bento-full">
            <p className="tpl-empty">No visible projects selected yet.</p>
          </div>
        ) : (
          projects.map((proj, idx) => (
            <div key={proj.repoId || `${proj.title}-${idx}`} className="tpl-bento-card tpl-bento-project">
              <div className="tpl-project-top">
                <h3>{proj.title || 'Untitled Project'}</h3>
                {proj.score != null && <span className="tpl-score">Score {Math.round(proj.score)}</span>}
              </div>
              {proj.description.value && <p className="tpl-bio">{proj.description.value}</p>}
              {proj.tags.length > 0 && (
                <div className="tpl-tags">
                  {proj.tags.map((tag, tIdx) => (
                    <span key={`${tag}-${tIdx}`} className="tpl-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <ProjectLinks project={proj} />
            </div>
          ))
        )}
      </div>
    </article>
  );
}

function TerminalTemplate({ portfolio, projects }) {
  const handle = portfolio.slug || portfolio.githubUsername || 'dev';
  const displayName = portfolio.name || portfolio.githubUsername || 'Developer';
  const headline = readFieldValue(portfolio.headline);
  const bio = readFieldValue(portfolio.bio);

  return (
    <article className="tpl-terminal">
      <div className="tpl-term-bar">
        <span className="tpl-term-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>
          <TerminalIcon size={13} aria-hidden="true" /> {handle}@devfolio:~
        </span>
      </div>

      <div className="tpl-term-body">
        <div className="tpl-term-block">
          <p className="tpl-term-cmd">$ whoami</p>
          <h1>{displayName}</h1>
          {headline && <p className="tpl-term-out">{headline}</p>}
          {bio && <p className="tpl-term-bio">{bio}</p>}
          <SocialLinks portfolio={portfolio} />
        </div>

        {portfolio.skills.length > 0 && (
          <div className="tpl-term-block">
            <p className="tpl-term-cmd">$ cat skills.txt</p>
            <div className="tpl-tags">
              {portfolio.skills.map((skill, idx) => (
                <span key={`${skill}-${idx}`} className="tpl-term-chip">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="tpl-term-block">
          <p className="tpl-term-cmd">$ ls -la ./projects</p>
          {projects.length === 0 ? (
            <p className="tpl-empty">0 visible repositories found.</p>
          ) : (
            <div className="tpl-term-projects">
              {projects.map((proj, idx) => (
                <div key={proj.repoId || `${proj.title}-${idx}`} className="tpl-term-project">
                  <div className="tpl-project-top">
                    <h3>./{proj.title || 'project'}</h3>
                    <ProjectLinks project={proj} />
                  </div>
                  {proj.description.value && <p>{proj.description.value}</p>}
                  {proj.tags.length > 0 && (
                    <div className="tpl-tags">
                      {proj.tags.map((tag, tIdx) => (
                        <span key={`${tag}-${tIdx}`} className="tpl-term-chip">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function PortfolioTemplateRenderer({ portfolio }) {
  const normalized = normalizePortfolio(portfolio);
  const visibleProjects = getVisibleProjects(normalized);
  const styleVars = {
    '--tpl-accent': normalized.theme.accent || '#4f46e5'
  };
  const themeClass = normalized.theme.mode === 'light' ? 'tpl-theme-light' : 'tpl-theme-dark';

  return (
    <div className={`tpl-root ${themeClass}`} style={styleVars}>
      {normalized.templateId === 'bento' && (
        <BentoTemplate portfolio={normalized} projects={visibleProjects} />
      )}
      {normalized.templateId === 'terminal' && (
        <TerminalTemplate portfolio={normalized} projects={visibleProjects} />
      )}
      {normalized.templateId === 'minimal' && (
        <MinimalTemplate portfolio={normalized} projects={visibleProjects} />
      )}
    </div>
  );
}

export function createDemoPortfolio() {
  return normalizePortfolio({
    slug: 'demo',
    status: 'PUBLISHED',
    name: 'Aarav Sharma',
    email: 'aarav@example.dev',
    location: 'Bengaluru, India',
    githubUsername: 'octocat',
    headline: { value: 'Full-Stack Engineer · Distributed Systems & Developer Tooling', isEdited: true },
    bio: {
      value:
        'Builds fast web platforms, clean REST APIs, and AI-assisted developer tools. Passionate about open-source maintainability and crisp product UX.',
      isEdited: true
    },
    skills: ['React', 'Node.js', 'Express', 'MongoDB', 'Vite', 'Docker'],
    projects: [
      {
        repoId: '101',
        title: 'devfolio-engine',
        description: {
          value: 'Ranked GitHub repositories by stars, recency, and README depth to auto-build developer portfolios.',
          isEdited: false
        },
        tags: ['Node.js', 'MongoDB', 'Octokit'],
        repoUrl: 'https://github.com/octocat/Hello-World',
        liveUrl: 'https://example.com',
        visible: true,
        order: 0,
        score: 91
      },
      {
        repoId: '102',
        title: 'ats-pdf-builder',
        description: {
          value: 'Single-page ATS resume PDF generator preserving visible project order and manual edits.',
          isEdited: true
        },
        tags: ['PDFKit', 'React', 'Vitest'],
        repoUrl: 'https://github.com/octocat/Spoon-Knife',
        liveUrl: '',
        visible: true,
        order: 1,
        score: 84
      }
    ],
    links: {
      github: 'https://github.com/octocat',
      linkedin: 'https://linkedin.com/in/octocat',
      website: 'https://github.blog'
    },
    templateId: 'bento',
    theme: { accent: '#4f46e5', mode: 'dark' }
  });
}
