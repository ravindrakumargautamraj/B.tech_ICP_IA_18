import {
  Award,
  Briefcase,
  Download,
  ExternalLink,
  GitBranch,
  Globe,
  GraduationCap,
  Link2,
  MapPin,
  Star,
  Terminal as TerminalIcon
} from 'lucide-react';
import { normalizePortfolio, formatRelativeDate } from '../../utils/portfolio.js';
import { sanitizeHttpUrl } from '../../utils/validation.js';
import { ContributionHeatmap, LanguageDonutChart } from '../charts/Charts.jsx';
import './templates.css';

export function getVisibleProjects(portfolio) {
  const normalized = normalizePortfolio(portfolio);
  return normalized.projects
    .filter((proj) => proj.visible !== false)
    .sort((a, b) => a.order - b.order);
}

function formatExtraItem(item) {
  if (typeof item === 'string') return { primary: item, secondary: '', period: '', detail: '', url: '' };
  if (!item || typeof item !== 'object') return { primary: '', secondary: '', period: '', detail: '', url: '' };
  return {
    primary: item.title || item.degree || item.label || item.name || item.role || '',
    secondary: item.company || item.school || item.issuer || item.organization || '',
    period: item.period || item.year || item.dates || '',
    detail: item.description || item.summary || '',
    url: sanitizeHttpUrl(item.url || '')
  };
}

function ExtraSections({ sections, variant = 'default' }) {
  const extra = (sections || []).filter(
    (s) => s && s.type !== 'SKILLS' && Array.isArray(s.items) && s.items.length > 0
  );
  if (extra.length === 0) return null;

  const iconFor = (type) => {
    if (type === 'EXPERIENCE') return Briefcase;
    if (type === 'EDUCATION') return GraduationCap;
    if (type === 'ACHIEVEMENT') return Award;
    return Link2;
  };

  return (
    <div className={`tpl-extra-grid tpl-extra-${variant}`}>
      {extra.map((sec) => {
        const Icon = iconFor(sec.type);
        const label = sec.type.charAt(0) + sec.type.slice(1).toLowerCase();
        return (
          <section key={sec.type} className="tpl-extra-card">
            <h3>
              <Icon size={15} aria-hidden="true" /> {label}
            </h3>
            <ul className="tpl-extra-list">
              {sec.items.map((rawItem, idx) => {
                const item = formatExtraItem(rawItem);
                return (
                  <li key={idx}>
                    <div className="tpl-extra-row">
                      <strong>{item.primary || item.url || 'Entry'}</strong>
                      {item.period && <span className="tpl-extra-period">{item.period}</span>}
                    </div>
                    {item.secondary && <p className="tpl-extra-sub">{item.secondary}</p>}
                    {item.detail && <p className="tpl-extra-detail">{item.detail}</p>}
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noreferrer" className="tpl-inline-link">
                        Open link <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ProjectLinks({ project, onProjectClick }) {
  const repoHref = sanitizeHttpUrl(project.repoUrl);
  const liveHref = sanitizeHttpUrl(project.liveUrl);
  if (!repoHref && !liveHref) return null;

  const handleTrack = () => {
    if (typeof onProjectClick === 'function') {
      onProjectClick(project);
    }
  };

  return (
    <div className="tpl-project-links">
      {repoHref && (
        <a href={repoHref} target="_blank" rel="noreferrer" onClick={handleTrack}>
          <GitBranch size={13} aria-hidden="true" /> Code
        </a>
      )}
      {liveHref && (
        <a href={liveHref} target="_blank" rel="noreferrer" onClick={handleTrack}>
          <ExternalLink size={13} aria-hidden="true" /> Live
        </a>
      )}
    </div>
  );
}

function ResumeButton({ resumeUrl, onDownloadClick }) {
  if (!resumeUrl) return null;
  return (
    <a
      href={resumeUrl}
      target="_blank"
      rel="noreferrer"
      className="tpl-resume-btn"
      onClick={() => onDownloadClick?.()}
    >
      <Download size={14} aria-hidden="true" /> Download Resume PDF
    </a>
  );
}

function MinimalTemplate({ portfolio, projects, resumeUrl, onProjectClick, onDownloadClick }) {
  const { profile, headline, bio, skills, languages, contributions, sections } = portfolio;
  const blogHref = sanitizeHttpUrl(profile.blog);
  const ghHref = profile.githubUsername ? `https://github.com/${encodeURIComponent(profile.githubUsername)}` : '';

  return (
    <article className="tpl-minimal">
      <header className="tpl-minimal-header">
        <div className="tpl-minimal-identity">
          {profile.avatarUrl && (
            <img
              src={profile.avatarUrl}
              alt={`${profile.name} avatar`}
              className="tpl-avatar"
              loading="lazy"
            />
          )}
          <div>
            {profile.location && (
              <p className="tpl-kicker">
                <MapPin size={13} aria-hidden="true" /> {profile.location}
              </p>
            )}
            <h1>{profile.name}</h1>
            {headline.value && <p className="tpl-headline">{headline.value}</p>}
          </div>
        </div>
        {bio.value && <p className="tpl-bio">{bio.value}</p>}

        <div className="tpl-actions-bar">
          <ResumeButton resumeUrl={resumeUrl} onDownloadClick={onDownloadClick} />
          {ghHref && (
            <a href={ghHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
              GitHub @{profile.githubUsername}
            </a>
          )}
          {blogHref && (
            <a href={blogHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
              <Globe size={13} aria-hidden="true" /> Website
            </a>
          )}
        </div>
      </header>

      <section className="tpl-section">
        <h2>Featured Projects</h2>
        {projects.length === 0 ? (
          <p className="tpl-empty">No public repositories selected yet. Add custom projects in the editor.</p>
        ) : (
          <div className="tpl-minimal-projects">
            {projects.map((proj, idx) => (
              <div key={proj._id || proj.repoId || `${proj.title}-${idx}`} className="tpl-minimal-project">
                <div className="tpl-project-top">
                  <h3>{proj.title || 'Untitled Project'}</h3>
                  <div className="tpl-project-right">
                    {proj.stars > 0 && (
                      <span className="tpl-stars" title="GitHub stars">
                        <Star size={12} aria-hidden="true" /> {proj.stars}
                      </span>
                    )}
                    <ProjectLinks project={proj} onProjectClick={onProjectClick} />
                  </div>
                </div>
                {proj.description.value && <p className="tpl-proj-desc">{proj.description.value}</p>}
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

      <section className="tpl-section tpl-metrics-row">
        <div className="tpl-metric-panel">
          <h2>Languages</h2>
          <LanguageDonutChart languages={languages} />
        </div>
        {skills.length > 0 && (
          <div className="tpl-metric-panel">
            <h2>Skills</h2>
            <div className="tpl-tags">
              {skills.map((skill, idx) => (
                <span key={`${skill}-${idx}`} className="tpl-tag">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {contributions?.weeks?.length > 0 && (
        <section className="tpl-section">
          <h2>Contribution Activity</h2>
          <ContributionHeatmap contributions={contributions} />
        </section>
      )}

      <ExtraSections sections={sections} variant="minimal" />
    </article>
  );
}

function BentoTemplate({ portfolio, projects, resumeUrl, onProjectClick, onDownloadClick }) {
  const { profile, headline, bio, skills, languages, contributions, sections } = portfolio;
  const blogHref = sanitizeHttpUrl(profile.blog);
  const ghHref = profile.githubUsername ? `https://github.com/${encodeURIComponent(profile.githubUsername)}` : '';

  return (
    <article className="tpl-bento">
      <div className="tpl-bento-grid">
        <div className="tpl-bento-card tpl-bento-hero">
          <div className="tpl-bento-head">
            {profile.avatarUrl && (
              <img src={profile.avatarUrl} alt={`${profile.name} avatar`} className="tpl-avatar" loading="lazy" />
            )}
            <div>
              <span className="tpl-bento-kicker">@{profile.githubUsername || portfolio.slug}</span>
              <h1>{profile.name}</h1>
              {headline.value && <p className="tpl-headline">{headline.value}</p>}
            </div>
          </div>
          {bio.value && <p className="tpl-bio">{bio.value}</p>}
          <div className="tpl-actions-bar">
            <ResumeButton resumeUrl={resumeUrl} onDownloadClick={onDownloadClick} />
            {ghHref && (
              <a href={ghHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
                GitHub
              </a>
            )}
            {blogHref && (
              <a href={blogHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
                <Globe size={13} aria-hidden="true" /> Website
              </a>
            )}
          </div>
        </div>

        <div className="tpl-bento-card tpl-bento-lang">
          <h2>Language Mix</h2>
          <LanguageDonutChart languages={languages} />
        </div>

        {skills.length > 0 && (
          <div className="tpl-bento-card tpl-bento-skills">
            <h2>Core Stack</h2>
            <div className="tpl-tags">
              {skills.map((skill, idx) => (
                <span key={`${skill}-${idx}`} className="tpl-tag">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="tpl-bento-card tpl-bento-stat">
          <h2>Snapshot</h2>
          <div className="tpl-bento-stats-grid">
            <div>
              <strong>{projects.length}</strong>
              <span>Featured</span>
            </div>
            <div>
              <strong>{projects.reduce((s, p) => s + (p.stars || 0), 0)}</strong>
              <span>Stars</span>
            </div>
            {profile.location && (
              <div>
                <strong>{profile.location}</strong>
                <span>Location</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <section className="tpl-bento-projects-wrap">
        <h2>Selected Work</h2>
        {projects.length === 0 ? (
          <p className="tpl-empty">No public repositories selected yet.</p>
        ) : (
          <div className="tpl-bento-projects">
            {projects.map((proj, idx) => (
              <div key={proj._id || proj.repoId || `${proj.title}-${idx}`} className="tpl-bento-card tpl-bento-proj">
                <div className="tpl-project-top">
                  <h3>{proj.title || 'Project'}</h3>
                  {proj.stars > 0 && (
                    <span className="tpl-stars">
                      <Star size={12} aria-hidden="true" /> {proj.stars}
                    </span>
                  )}
                </div>
                {proj.description.value && <p className="tpl-proj-desc">{proj.description.value}</p>}
                {proj.tags.length > 0 && (
                  <div className="tpl-tags">
                    {proj.tags.map((tag, tIdx) => (
                      <span key={`${tag}-${tIdx}`} className="tpl-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <ProjectLinks project={proj} onProjectClick={onProjectClick} />
              </div>
            ))}
          </div>
        )}
      </section>

      {contributions?.weeks?.length > 0 && (
        <div className="tpl-bento-card">
          <h2>Yearly Contributions</h2>
          <ContributionHeatmap contributions={contributions} />
        </div>
      )}

      <ExtraSections sections={sections} variant="bento" />
    </article>
  );
}

function TerminalTemplate({ portfolio, projects, resumeUrl, onProjectClick, onDownloadClick }) {
  const { profile, headline, bio, skills, languages, contributions, sections } = portfolio;
  const handle = profile.githubUsername || portfolio.slug || 'developer';
  const blogHref = sanitizeHttpUrl(profile.blog);
  const ghHref = profile.githubUsername ? `https://github.com/${encodeURIComponent(profile.githubUsername)}` : '';

  return (
    <article className="tpl-terminal">
      <div className="tpl-term-bar">
        <span className="tpl-term-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="tpl-term-title">
          <TerminalIcon size={13} aria-hidden="true" /> {handle}@devfolio:~
        </span>
      </div>

      <div className="tpl-term-body">
        <div className="tpl-term-block">
          <p className="tpl-term-cmd">$ whoami --verbose</p>
          <div className="tpl-term-hero">
            {profile.avatarUrl && (
              <img src={profile.avatarUrl} alt={`${profile.name} avatar`} className="tpl-avatar" loading="lazy" />
            )}
            <div>
              <h1 className="tpl-term-typed">{profile.name}</h1>
              {headline.value && <p className="tpl-term-out">{headline.value}</p>}
            </div>
          </div>
          {bio.value && <p className="tpl-term-bio">{bio.value}</p>}
          <div className="tpl-actions-bar">
            <ResumeButton resumeUrl={resumeUrl} onDownloadClick={onDownloadClick} />
            {ghHref && (
              <a href={ghHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
                ./github
              </a>
            )}
            {blogHref && (
              <a href={blogHref} target="_blank" rel="noreferrer" className="tpl-link-pill">
                ./website
              </a>
            )}
          </div>
        </div>

        <div className="tpl-term-split">
          <div className="tpl-term-block">
            <p className="tpl-term-cmd">$ stats --languages</p>
            <LanguageDonutChart languages={languages} />
          </div>

          {skills.length > 0 && (
            <div className="tpl-term-block">
              <p className="tpl-term-cmd">$ cat skills.txt</p>
              <div className="tpl-tags">
                {skills.map((skill, idx) => (
                  <span key={`${skill}-${idx}`} className="tpl-term-chip">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="tpl-term-block">
          <p className="tpl-term-cmd">$ ls -la ./projects</p>
          {projects.length === 0 ? (
            <p className="tpl-empty">0 visible repositories found.</p>
          ) : (
            <div className="tpl-term-projects">
              {projects.map((proj, idx) => (
                <div key={proj._id || proj.repoId || `${proj.title}-${idx}`} className="tpl-term-project">
                  <div className="tpl-project-top">
                    <h3>./{proj.title || 'project'}</h3>
                    <div className="tpl-project-right">
                      {proj.stars > 0 && <span className="tpl-stars">★ {proj.stars}</span>}
                      <ProjectLinks project={proj} onProjectClick={onProjectClick} />
                    </div>
                  </div>
                  {proj.description.value && <p className="tpl-proj-desc">{proj.description.value}</p>}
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

        {contributions?.weeks?.length > 0 && (
          <div className="tpl-term-block">
            <p className="tpl-term-cmd">$ git log --calendar</p>
            <ContributionHeatmap contributions={contributions} />
          </div>
        )}

        <ExtraSections sections={sections} variant="terminal" />
      </div>
    </article>
  );
}

export default function PortfolioTemplateRenderer({
  portfolio,
  resumeUrl = '',
  onProjectClick,
  onDownloadClick
}) {
  const normalized = normalizePortfolio(portfolio);
  const visibleProjects = getVisibleProjects(normalized);
  const themeClass = normalized.theme.mode === 'light' ? 'tpl-theme-light' : 'tpl-theme-dark';
  const fontClass = `tpl-font-${normalized.theme.fontPair || 'sans'}`;

  return (
    <div
      className={`tpl-root ${themeClass} ${fontClass}`}
      style={{ '--tpl-accent': normalized.theme.accent || '#4F46E5' }}
    >
      {normalized.templateId === 'bento' && (
        <BentoTemplate
          portfolio={normalized}
          projects={visibleProjects}
          resumeUrl={resumeUrl}
          onProjectClick={onProjectClick}
          onDownloadClick={onDownloadClick}
        />
      )}
      {normalized.templateId === 'terminal' && (
        <TerminalTemplate
          portfolio={normalized}
          projects={visibleProjects}
          resumeUrl={resumeUrl}
          onProjectClick={onProjectClick}
          onDownloadClick={onDownloadClick}
        />
      )}
      {normalized.templateId === 'minimal' && (
        <MinimalTemplate
          portfolio={normalized}
          projects={visibleProjects}
          resumeUrl={resumeUrl}
          onProjectClick={onProjectClick}
          onDownloadClick={onDownloadClick}
        />
      )}

      <footer className="tpl-disclaimer">
        <span>Generated from public GitHub data.</span>
        {normalized.lastSyncedAt && (
          <span>Last synced: {formatRelativeDate(normalized.lastSyncedAt)}</span>
        )}
      </footer>
    </div>
  );
}
