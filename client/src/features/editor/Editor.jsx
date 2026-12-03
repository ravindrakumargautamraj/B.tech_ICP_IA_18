import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2
} from 'lucide-react';
import {
  createPortfolio,
  getMyPortfolio,
  publishPortfolio,
  unpublishPortfolio,
  updateMyPortfolio
} from '../../services/api.js';
import './editor.css';

const EMPTY_PORTFOLIO = {
  slug: '',
  status: 'DRAFT',
  takedownReason: '',
  profile: { name: '', avatarUrl: '', location: '', blog: '', githubUsername: '' },
  headline: { value: '', isEdited: false },
  bio: { value: '', isEdited: false },
  projects: [],
  sections: [
    { type: 'SKILLS', items: [] },
    { type: 'EXPERIENCE', items: [] },
    { type: 'EDUCATION', items: [] },
    { type: 'ACHIEVEMENT', items: [] },
    { type: 'LINKS', items: [] }
  ],
  templateId: 'minimal',
  theme: { accent: '#4F46E5', mode: 'dark', fontPair: 'sans' }
};

const STRUCTURED_SECTIONS = [
  { type: 'EXPERIENCE', heading: 'Experience', addLabel: 'Add Role', fields: [
    { key: 'title', placeholder: 'Role / Title' },
    { key: 'company', placeholder: 'Company' },
    { key: 'period', placeholder: 'Period (e.g. 2024 - 2025)' }
  ] },
  { type: 'EDUCATION', heading: 'Education', addLabel: 'Add Education', fields: [
    { key: 'degree', placeholder: 'Degree / Program' },
    { key: 'school', placeholder: 'University / School' },
    { key: 'period', placeholder: 'Year / Period' }
  ] },
  { type: 'ACHIEVEMENT', heading: 'Achievements', addLabel: 'Add Achievement', fields: [
    { key: 'title', placeholder: 'Achievement Title' },
    { key: 'issuer', placeholder: 'Issuer / Event' },
    { key: 'year', placeholder: 'Year' }
  ] },
  { type: 'LINKS', heading: 'Social & Extra Links', addLabel: 'Add Link', fields: [
    { key: 'label', placeholder: 'Platform (e.g. LinkedIn, X)' },
    { key: 'url', placeholder: 'https://...' }
  ] }
];

function readEditable(field) {
  if (field && typeof field === 'object') return field.value || '';
  return typeof field === 'string' ? field : '';
}

function normalizePortfolioState(raw = {}) {
  const incomingSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sectionMap = new Map(incomingSections.map((s) => [s.type, s.items || []]));

  return {
    slug: raw.slug || '',
    status: raw.status || 'DRAFT',
    takedownReason: raw.takedownReason || '',
    profile: {
      name: raw.profile?.name || '',
      avatarUrl: raw.profile?.avatarUrl || '',
      location: raw.profile?.location || '',
      blog: raw.profile?.blog || '',
      githubUsername: raw.profile?.githubUsername || ''
    },
    headline: {
      value: readEditable(raw.headline),
      isEdited: Boolean(raw.headline?.isEdited)
    },
    bio: {
      value: readEditable(raw.bio),
      isEdited: Boolean(raw.bio?.isEdited)
    },
    projects: (Array.isArray(raw.projects) ? raw.projects : [])
      .map((p, idx) => ({
        _id: p._id,
        repoId: p.repoId ?? null,
        title: p.title || '',
        description: {
          value: readEditable(p.description),
          isEdited: Boolean(p.description?.isEdited)
        },
        tags: Array.isArray(p.tags) ? [...p.tags] : [],
        liveUrl: p.liveUrl || '',
        repoUrl: p.repoUrl || '',
        visible: p.visible !== false,
        order: p.order ?? idx,
        isMissing: Boolean(p.isMissing)
      }))
      .sort((a, b) => a.order - b.order),
    sections: ['SKILLS', 'EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'LINKS'].map((type) => ({
      type,
      items: [...(sectionMap.get(type) || [])]
    })),
    templateId: raw.templateId || 'minimal',
    theme: {
      accent: raw.theme?.accent || '#4F46E5',
      mode: raw.theme?.mode || 'dark',
      fontPair: raw.theme?.fontPair || 'sans'
    }
  };
}

function buildPatchPayload(form) {
  return {
    slug: form.slug || undefined,
    profile: form.profile,
    headline: { value: form.headline.value, isEdited: true },
    bio: { value: form.bio.value, isEdited: true },
    projects: form.projects.map((p, idx) => ({
      ...(p._id ? { _id: p._id } : {}),
      repoId: p.repoId,
      title: p.title.trim() || 'Untitled Project',
      description: { value: p.description.value, isEdited: Boolean(p.description.isEdited) },
      tags: p.tags,
      liveUrl: p.liveUrl,
      repoUrl: p.repoUrl,
      visible: p.visible,
      order: idx,
      isMissing: p.isMissing
    })),
    sections: form.sections.filter((s) => Array.isArray(s.items) && s.items.length > 0),
    templateId: form.templateId,
    theme: form.theme
  };
}

export default function Editor({ initialPortfolio = null, onSave = null }) {
  const [form, setForm] = useState(() =>
    initialPortfolio ? normalizePortfolioState(initialPortfolio) : EMPTY_PORTFOLIO
  );
  const [needsCreate, setNeedsCreate] = useState(false);
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('profile');
  const [device, setDevice] = useState('desktop');
  const [skillInput, setSkillInput] = useState('');
  const [tagDrafts, setTagDrafts] = useState({});
  const [dragIndex, setDragIndex] = useState(null);
  const [loading, setLoading] = useState(!initialPortfolio);
  const [saveState, setSaveState] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [slugSuggestions, setSlugSuggestions] = useState([]);

  const isDirtyRef = useRef(false);
  const revisionRef = useRef(0);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (initialPortfolio) return;
    let active = true;
    setLoading(true);
    getMyPortfolio()
      .then((data) => {
        if (!active) return;
        isDirtyRef.current = false;
        setNeedsCreate(false);
        setForm(normalizePortfolioState(data));
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          setNeedsCreate(true);
        } else {
          setStatusMessage(err.message || 'Could not load your portfolio.');
          setSaveState('error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialPortfolio]);

  async function handleCreatePortfolio() {
    setLoading(true);
    setStatusMessage('');
    try {
      const created = await createPortfolio({});
      isDirtyRef.current = false;
      setNeedsCreate(false);
      setForm(normalizePortfolioState(created));
    } catch (err) {
      setStatusMessage(err.message || 'Could not create portfolio.');
      setSaveState('error');
    } finally {
      setLoading(false);
    }
  }

  async function persistChanges(nextForm) {
    const sentRevision = revisionRef.current;
    setSaveState('saving');
    setStatusMessage('');
    setSlugSuggestions([]);
    try {
      const payload = buildPatchPayload(nextForm);
      const saver = onSave || updateMyPortfolio;
      const saved = await saver(payload);
      if (sentRevision === revisionRef.current) {
        isDirtyRef.current = false;
        if (saved && typeof saved === 'object' && saved.slug) {
          setForm(normalizePortfolioState(saved));
        }
        setSaveState('saved');
      }
    } catch (err) {
      if (sentRevision === revisionRef.current) {
        setSaveState('error');
        setStatusMessage(err.message || 'Autosave failed.');
        if (Array.isArray(err.details?.suggestions)) {
          setSlugSuggestions(err.details.suggestions);
        }
      }
    }
  }

  useEffect(() => {
    if (!isDirtyRef.current) return undefined;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      persistChanges(form);
    }, 800);
    return () => clearTimeout(debounceRef.current);
  }, [form]);

  function applyUpdate(updater) {
    revisionRef.current += 1;
    isDirtyRef.current = true;
    setSaveState('idle');
    setForm((prev) => {
      setHistory((h) => [...h.slice(-14), prev]);
      return updater(prev);
    });
  }

  function handleUndo() {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    revisionRef.current += 1;
    isDirtyRef.current = true;
    setHistory((h) => h.slice(0, -1));
    setForm(previous);
  }

  function updateProject(index, patch) {
    applyUpdate((prev) => ({
      ...prev,
      projects: prev.projects.map((proj, i) => (i === index ? { ...proj, ...patch } : proj))
    }));
  }

  function addProjectTag(index) {
    const raw = (tagDrafts[index] || '').trim();
    if (!raw) return;
    const currentTags = form.projects[index]?.tags || [];
    if (!currentTags.includes(raw) && currentTags.length < 10) {
      updateProject(index, { tags: [...currentTags, raw] });
    }
    setTagDrafts((prev) => ({ ...prev, [index]: '' }));
  }

  function moveProject(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= form.projects.length || fromIndex === toIndex) return;
    applyUpdate((prev) => {
      const list = [...prev.projects];
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      return {
        ...prev,
        projects: list.map((p, idx) => ({ ...p, order: idx }))
      };
    });
  }

  function addCustomProject() {
    applyUpdate((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          repoId: null,
          title: 'Custom Project',
          description: { value: '', isEdited: true },
          tags: [],
          liveUrl: '',
          repoUrl: '',
          visible: true,
          order: prev.projects.length,
          isMissing: false
        }
      ]
    }));
  }

  function removeProject(index) {
    applyUpdate((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== index).map((p, idx) => ({ ...p, order: idx }))
    }));
  }

  const skillsSection = useMemo(
    () => form.sections.find((s) => s.type === 'SKILLS')?.items || [],
    [form.sections]
  );

  function setSectionItems(type, items) {
    applyUpdate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.type === type ? { ...s, items } : s))
    }));
  }

  function addSkill() {
    const val = skillInput.trim();
    if (!val || skillsSection.includes(val)) return;
    setSectionItems('SKILLS', [...skillsSection, val]);
    setSkillInput('');
  }

  function addStructuredItem(type, fields) {
    const existing = form.sections.find((s) => s.type === type)?.items || [];
    const emptyItem = Object.fromEntries(fields.map((f) => [f.key, '']));
    setSectionItems(type, [...existing, emptyItem]);
  }

  async function handlePublishToggle() {
    setSaveState('saving');
    setStatusMessage('');
    setSlugSuggestions([]);
    try {
      const updated =
        form.status === 'PUBLISHED'
          ? await unpublishPortfolio()
          : await publishPortfolio(form.slug);
      isDirtyRef.current = false;
      setForm(normalizePortfolioState(updated));
      setSaveState('saved');
      setStatusMessage(
        updated.status === 'PUBLISHED' ? `Live at /u/${updated.slug}` : 'Portfolio unpublished'
      );
    } catch (err) {
      setSaveState('error');
      setStatusMessage(err.message || 'Publish action failed.');
      if (Array.isArray(err.details?.suggestions)) {
        setSlugSuggestions(err.details.suggestions);
      }
    }
  }

  if (loading) {
    return <div className="editor-loading">Loading portfolio editor…</div>;
  }

  if (needsCreate) {
    return (
      <div className="editor-empty">
        <h2>You don&apos;t have a portfolio yet</h2>
        <p>Create a blank draft portfolio now, or generate one from your GitHub username.</p>
        <button type="button" className="btn-primary" onClick={handleCreatePortfolio}>
          <Plus size={16} /> Create Draft Portfolio
        </button>
      </div>
    );
  }

  const visibleProjects = form.projects.filter((p) => p.visible !== false);
  const nonEmptyExtraSections = form.sections.filter(
    (s) => s.type !== 'SKILLS' && Array.isArray(s.items) && s.items.length > 0
  );

  return (
    <div className="editor-shell">
      <header className="editor-topbar">
        <div>
          <h2>Portfolio Editor</h2>
          <span className={`autosave-badge is-${saveState}`}>
            {saveState === 'saving' && 'Saving…'}
            {saveState === 'saved' && (
              <>
                <Check size={14} /> Saved
              </>
            )}
            {saveState === 'error' && 'Error saving'}
            {saveState === 'idle' && 'Autosave active'}
          </span>
        </div>

        <div className="editor-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleUndo}
            disabled={history.length === 0}
          >
            <RotateCcw size={15} /> Undo
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => persistChanges(form)}
            disabled={saveState === 'saving'}
          >
            Save now
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handlePublishToggle}
            disabled={form.status === 'TAKEN_DOWN'}
          >
            <Globe size={15} /> {form.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
          </button>
        </div>
      </header>

      {form.status === 'TAKEN_DOWN' && (
        <div className="editor-banner is-error" role="alert">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} />
            <strong>Taken down by Admin:</strong> {form.takedownReason || 'Policy violation'}
          </span>
        </div>
      )}

      {statusMessage && (
        <div className={`editor-banner ${saveState === 'error' ? 'is-error' : 'is-success'}`}>
          <span>{statusMessage}</span>
          {slugSuggestions.length > 0 && (
            <div className="slug-suggestions">
              Try:
              {slugSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => applyUpdate((prev) => ({ ...prev, slug: s }))}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="editor-split">
        <section className="editor-panel">
          <nav className="editor-tabs" aria-label="Editor sections">
            {[
              ['profile', 'Profile'],
              ['projects', `Projects (${form.projects.length})`],
              ['sections', 'Sections'],
              ['theme', 'Theme & URL']
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={activeTab === key ? 'is-active' : ''}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          {activeTab === 'profile' && (
            <div className="editor-group">
              <label>Full Name</label>
              <input
                type="text"
                value={form.profile.name}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, name: e.target.value }
                  }))
                }
                placeholder="Your full name"
              />

              <label>Headline</label>
              <input
                type="text"
                value={form.headline.value}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    headline: { value: e.target.value, isEdited: true }
                  }))
                }
                placeholder="e.g. Full-Stack Developer"
              />

              <label>Location</label>
              <input
                type="text"
                value={form.profile.location}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, location: e.target.value }
                  }))
                }
                placeholder="City, Country"
              />

              <label>Website / Blog</label>
              <input
                type="url"
                value={form.profile.blog}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, blog: e.target.value }
                  }))
                }
                placeholder="https://yoursite.dev"
              />

              <label>About / Bio</label>
              <textarea
                rows={5}
                value={form.bio.value}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    bio: { value: e.target.value, isEdited: true }
                  }))
                }
                placeholder="Write a concise developer bio..."
              />
            </div>
          )}

          {activeTab === 'projects' && (
            <div className="editor-group">
              <div className="group-head">
                <h3>Projects (drag or use arrows to reorder)</h3>
                <button type="button" className="btn-secondary" onClick={addCustomProject}>
                  <Plus size={15} /> Custom Project
                </button>
              </div>

              {form.projects.map((proj, index) => (
                <article
                  key={proj._id || proj.repoId || `custom-${index}`}
                  className={`project-form ${!proj.visible ? 'is-hidden' : ''}`}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) moveProject(dragIndex, index);
                    setDragIndex(null);
                  }}
                >
                  <div className="project-toolbar">
                    <span className="drag-handle">
                      <GripVertical size={15} /> #{index + 1}
                      {proj.repoId === null && <em className="badge-custom">Custom</em>}
                      {proj.isMissing && <em className="badge-missing">Deleted on GitHub</em>}
                    </span>
                    <div className="toolbar-btns">
                      <button
                        type="button"
                        title="Move up"
                        disabled={index === 0}
                        onClick={() => moveProject(index, index - 1)}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        disabled={index === form.projects.length - 1}
                        onClick={() => moveProject(index, index + 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        title={proj.visible ? 'Hide project' : 'Show project'}
                        onClick={() => updateProject(index, { visible: !proj.visible })}
                      >
                        {proj.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      {proj.repoId === null && (
                        <button
                          type="button"
                          className="remove-btn"
                          title="Delete custom project"
                          onClick={() => removeProject(index)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <label>Title</label>
                  <input
                    type="text"
                    value={proj.title}
                    onChange={(e) => updateProject(index, { title: e.target.value })}
                  />

                  <label>Description</label>
                  <textarea
                    rows={3}
                    value={proj.description.value}
                    onChange={(e) =>
                      updateProject(index, {
                        description: { value: e.target.value, isEdited: true }
                      })
                    }
                  />

                  <label>Tags</label>
                  <div className="editor-inline">
                    <input
                      type="text"
                      value={tagDrafts[index] || ''}
                      onChange={(e) => setTagDrafts((prev) => ({ ...prev, [index]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addProjectTag(index);
                        }
                      }}
                      placeholder="Add tag (e.g. React)"
                    />
                    <button type="button" className="btn-secondary" onClick={() => addProjectTag(index)}>
                      Add
                    </button>
                  </div>
                  {proj.tags.length > 0 && (
                    <div className="skill-list">
                      {proj.tags.map((tag) => (
                        <span className="skill-tag" key={tag}>
                          {tag}
                          <button
                            type="button"
                            onClick={() =>
                              updateProject(index, {
                                tags: proj.tags.filter((t) => t !== tag)
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="two-col">
                    <div>
                      <label>Live URL</label>
                      <input
                        type="url"
                        value={proj.liveUrl}
                        onChange={(e) => updateProject(index, { liveUrl: e.target.value })}
                        placeholder="https://..."
                      />
                    </div>
                    <div>
                      <label>Repo URL</label>
                      <input
                        type="url"
                        value={proj.repoUrl}
                        onChange={(e) => updateProject(index, { repoUrl: e.target.value })}
                        placeholder="https://github.com/..."
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'sections' && (
            <div className="editor-group">
              <h3>Skills</h3>
              <div className="editor-inline">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add a skill (e.g. TypeScript)"
                />
                <button type="button" className="btn-primary" onClick={addSkill}>
                  Add
                </button>
              </div>
              <div className="skill-list">
                {skillsSection.map((skill) => (
                  <span className="skill-tag" key={skill}>
                    {skill}
                    <button
                      type="button"
                      onClick={() =>
                        setSectionItems(
                          'SKILLS',
                          skillsSection.filter((s) => s !== skill)
                        )
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              {STRUCTURED_SECTIONS.map((sec) => {
                const items = form.sections.find((s) => s.type === sec.type)?.items || [];
                return (
                  <div className="structured-section" key={sec.type}>
                    <div className="group-head">
                      <h3>{sec.heading}</h3>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => addStructuredItem(sec.type, sec.fields)}
                      >
                        <Plus size={15} /> {sec.addLabel}
                      </button>
                    </div>
                    {items.map((item, idx) => (
                      <div className="project-form" key={idx}>
                        <div className="two-col">
                          {sec.fields.map((field) => (
                            <input
                              key={field.key}
                              type="text"
                              placeholder={field.placeholder}
                              value={item[field.key] || ''}
                              onChange={(e) =>
                                setSectionItems(
                                  sec.type,
                                  items.map((entry, i) =>
                                    i === idx ? { ...entry, [field.key]: e.target.value } : entry
                                  )
                                )
                              }
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          className="remove-btn"
                          onClick={() =>
                            setSectionItems(
                              sec.type,
                              items.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'theme' && (
            <div className="editor-group">
              <label>Public Slug (/u/:slug)</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) =>
                  applyUpdate((prev) => ({
                    ...prev,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                  }))
                }
                placeholder="your-slug"
              />

              <label>Template</label>
              <select
                value={form.templateId}
                onChange={(e) => applyUpdate((prev) => ({ ...prev, templateId: e.target.value }))}
              >
                <option value="minimal">Minimal</option>
                <option value="bento">Bento</option>
                <option value="terminal">Terminal</option>
              </select>

              <div className="two-col">
                <div>
                  <label>Accent Color</label>
                  <input
                    type="color"
                    value={form.theme.accent}
                    onChange={(e) =>
                      applyUpdate((prev) => ({
                        ...prev,
                        theme: { ...prev.theme, accent: e.target.value }
                      }))
                    }
                  />
                </div>
                <div>
                  <label>Mode</label>
                  <select
                    value={form.theme.mode}
                    onChange={(e) =>
                      applyUpdate((prev) => ({
                        ...prev,
                        theme: { ...prev.theme, mode: e.target.value }
                      }))
                    }
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="preview-pane">
          <div className="preview-toolbar">
            <span>
              Live Preview · <strong>{form.templateId}</strong> ({form.status})
            </span>
            <div className="device-toggle">
              <button
                type="button"
                className={device === 'desktop' ? 'is-active' : ''}
                onClick={() => setDevice('desktop')}
                aria-label="Desktop preview"
              >
                <Monitor size={15} /> Desktop
              </button>
              <button
                type="button"
                className={device === 'mobile' ? 'is-active' : ''}
                onClick={() => setDevice('mobile')}
                aria-label="Mobile preview"
              >
                <Smartphone size={15} /> Mobile
              </button>
            </div>
          </div>

          <div
            className={`preview-frame is-${device} is-${form.theme.mode} tpl-${form.templateId}`}
            style={{ '--preview-accent': form.theme.accent }}
          >
            <div className="preview-hero">
              <h3>{form.profile.name || form.profile.githubUsername || 'Your Name'}</h3>
              <p className="preview-headline">{form.headline.value || 'Developer Headline'}</p>
              <p className="preview-bio">{form.bio.value || 'Your bio will appear here.'}</p>
            </div>

            {skillsSection.length > 0 && (
              <div className="preview-skills">
                {skillsSection.map((skill) => (
                  <span key={skill}>{skill}</span>
                ))}
              </div>
            )}

            <div className="preview-projects">
              {visibleProjects.map((proj, idx) => (
                <div className="preview-card" key={proj._id || proj.repoId || idx}>
                  <h4>{proj.title}</h4>
                  <p>{proj.description.value || 'No description yet.'}</p>
                  <div className="preview-tags">
                    {(proj.tags || []).map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {nonEmptyExtraSections.map((sec) => (
              <div className="preview-extra-section" key={sec.type}>
                <h4>{sec.type}</h4>
                <ul>
                  {sec.items.map((item, idx) => (
                    <li key={idx}>
                      {typeof item === 'string'
                        ? item
                        : Object.values(item).filter(Boolean).join(' · ') || 'Untitled'}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
