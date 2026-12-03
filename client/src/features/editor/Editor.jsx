import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Lock, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import {
  normalizePortfolio,
  reorderProject,
  serializePortfolioPatch,
  TEMPLATE_METADATA
} from '../../utils/portfolio.js';
import { validateEmail } from '../../utils/validation.js';
import PortfolioTemplateRenderer from '../../components/templates/PortfolioTemplates.jsx';
import { StatusBanner } from '../../components/Feedback.jsx';
import './editor.css';

const ACCENT_SWATCHES = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];

export default function Editor({
  initialPortfolio = null,
  initialBio = '',
  onSave = async () => {}
}) {
  const [form, setForm] = useState(() => {
    if (initialPortfolio) return normalizePortfolio(initialPortfolio);
    return normalizePortfolio({ bio: { value: initialBio, isEdited: Boolean(initialBio) } });
  });
  const [skillInput, setSkillInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (initialPortfolio) {
      setForm(normalizePortfolio(initialPortfolio));
      setDirty(false);
    }
  }, [initialPortfolio]);

  function updateForm(updater) {
    setDirty(true);
    setFeedback({ type: '', text: '' });
    setForm((prev) => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }));
  }

  function updateLink(key, value) {
    updateForm((prev) => ({
      ...prev,
      links: { ...prev.links, [key]: value }
    }));
  }

  function updateEditableField(field, value, isEdited = true) {
    updateForm((prev) => ({
      ...prev,
      [field]: { value, isEdited }
    }));
  }

  function addSkill() {
    const skill = skillInput.trim();
    if (!skill || form.skills.includes(skill)) return;
    updateForm((prev) => ({ ...prev, skills: [...prev.skills, skill] }));
    setSkillInput('');
  }

  function removeSkill(skill) {
    updateForm((prev) => ({
      ...prev,
      skills: prev.skills.filter((item) => item !== skill)
    }));
  }

  function addProject() {
    updateForm((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          repoId: null,
          title: '',
          description: { value: '', isEdited: true },
          tags: [],
          repoUrl: '',
          liveUrl: '',
          visible: true,
          order: prev.projects.length,
          score: null
        }
      ]
    }));
  }

  function updateProject(index, patch) {
    updateForm((prev) => {
      const next = [...prev.projects];
      next[index] = { ...next[index], ...patch };
      return { ...prev, projects: next };
    });
  }

  function moveProject(index, direction) {
    updateForm((prev) => ({
      ...prev,
      projects: reorderProject(prev.projects, index, direction)
    }));
  }

  function removeProject(index) {
    updateForm((prev) => ({
      ...prev,
      projects: prev.projects
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, order: idx }))
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    if (form.email && validateEmail(form.email)) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address before saving.' });
      return;
    }

    setSaving(true);
    try {
      const payload = serializePortfolioPatch(form);
      const result = await onSave(payload);
      setDirty(false);
      setFeedback({
        type: 'success',
        text: result?.message || 'Portfolio saved successfully!'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Something went wrong while saving.'
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`editor-workspace ${showLivePreview ? 'editor-split' : ''}`}>
      <form className="editor-panel" onSubmit={handleSave} noValidate>
        <div className="editor-topbar">
          <div>
            <h2>Portfolio Editor</h2>
            <p className="editor-sub">
              Manual edits are flagged as protected so AI regeneration never overwrites them.
            </p>
          </div>
          <div className="editor-topbar-actions">
            {dirty && <span className="badge badge-info">Unsaved changes</span>}
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setShowLivePreview((v) => !v)}
            >
              {showLivePreview ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              <span>{showLivePreview ? 'Hide preview' : 'Live preview'}</span>
            </button>
          </div>
        </div>

        {feedback.text && (
          <StatusBanner
            variant={feedback.type === 'error' ? 'error' : 'success'}
            title={feedback.type === 'error' ? 'Save failed' : 'Saved'}
          >
            {feedback.text}
          </StatusBanner>
        )}

        {/* Template & Theme */}
        <section className="editor-group">
          <h3>Template &amp; Theme</h3>
          <div className="editor-row-2">
            <div className="field">
              <label htmlFor="ed-template">Template</label>
              <select
                id="ed-template"
                value={form.templateId}
                onChange={(e) => updateForm({ templateId: e.target.value })}
              >
                {TEMPLATE_METADATA.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="ed-mode">Color mode</label>
              <select
                id="ed-mode"
                value={form.theme.mode}
                onChange={(e) =>
                  updateForm((prev) => ({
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

          <div className="field">
            <label htmlFor="ed-accent">Accent color</label>
            <div className="swatch-row">
              {ACCENT_SWATCHES.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`swatch-btn ${form.theme.accent === color ? 'swatch-active' : ''}`}
                  style={{ background: color }}
                  aria-label={`Select accent color ${color}`}
                  onClick={() =>
                    updateForm((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, accent: color }
                    }))
                  }
                />
              ))}
              <input
                id="ed-accent"
                type="color"
                value={form.theme.accent}
                onChange={(e) =>
                  updateForm((prev) => ({
                    ...prev,
                    theme: { ...prev.theme, accent: e.target.value }
                  }))
                }
                aria-label="Custom accent color"
              />
            </div>
          </div>
        </section>

        {/* Personal Info */}
        <section className="editor-group">
          <h3>Personal Information</h3>

          <div className="editor-row-2">
            <div className="field">
              <label htmlFor="ed-name">Full Name</label>
              <input
                id="ed-name"
                type="text"
                placeholder="Enter your full name"
                value={form.name}
                onChange={(e) => updateForm({ name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="ed-slug">Public Slug (/u/slug)</label>
              <input
                id="ed-slug"
                type="text"
                placeholder="e.g. octocat"
                value={form.slug}
                onChange={(e) => updateForm({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
              />
            </div>
          </div>

          <div className="editor-row-2">
            <div className="field">
              <label htmlFor="ed-email">Email Address</label>
              <input
                id="ed-email"
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => updateForm({ email: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="ed-location">Location</label>
              <input
                id="ed-location"
                type="text"
                placeholder="e.g. Bengaluru, India"
                value={form.location}
                onChange={(e) => updateForm({ location: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <div className="field-label-row">
              <label htmlFor="ed-headline">Headline / Role</label>
              <span className="edit-flag">
                {form.headline.isEdited ? (
                  <>
                    <Lock size={12} aria-hidden="true" /> Protected
                  </>
                ) : (
                  <>
                    <Sparkles size={12} aria-hidden="true" /> Auto
                  </>
                )}
              </span>
            </div>
            <input
              id="ed-headline"
              type="text"
              placeholder="e.g. Full-Stack Developer & Open Source Builder"
              value={form.headline.value}
              onChange={(e) => updateEditableField('headline', e.target.value, true)}
            />
          </div>
        </section>

        {/* Bio */}
        <section className="editor-group">
          <div className="field-label-row">
            <h3>About Me</h3>
            <div className="edit-flag-actions">
              <span className="edit-flag">
                {form.bio.isEdited ? (
                  <>
                    <Lock size={12} aria-hidden="true" /> Manual edit preserved
                  </>
                ) : (
                  <>
                    <Sparkles size={12} aria-hidden="true" /> AI / Starter
                  </>
                )}
              </span>
              {form.bio.isEdited && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => updateEditableField('bio', form.bio.value, false)}
                >
                  Allow AI refresh
                </button>
              )}
            </div>
          </div>
          <textarea
            aria-label="About me bio"
            placeholder="Write something about yourself..."
            value={form.bio.value}
            onChange={(e) => updateEditableField('bio', e.target.value, true)}
            rows={4}
          />
        </section>

        {/* Skills */}
        <section className="editor-group">
          <h3>Skills</h3>
          <div className="editor-inline">
            <input
              type="text"
              aria-label="Add skill"
              placeholder="Enter a skill (e.g. React)"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSkill();
                }
              }}
            />
            <button type="button" className="btn-secondary btn-sm" onClick={addSkill}>
              Add
            </button>
          </div>

          <div className="skill-list">
            {form.skills.map((skill, index) => (
              <span className="skill-tag" key={`${skill}-${index}`}>
                {skill}
                <button
                  type="button"
                  aria-label={`Remove skill ${skill}`}
                  onClick={() => removeSkill(skill)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>

        {/* Projects */}
        <section className="editor-group">
          <div className="field-label-row">
            <h3>Projects ({form.projects.length})</h3>
            <button type="button" className="btn-secondary btn-sm" onClick={addProject}>
              <Plus size={15} aria-hidden="true" /> Add Project
            </button>
          </div>

          {form.projects.length === 0 && (
            <p className="editor-empty">No projects yet. Add a custom project or sync GitHub on the Dashboard.</p>
          )}

          {form.projects.map((project, index) => (
            <div
              className={`project-form ${project.visible === false ? 'project-hidden' : ''}`}
              key={project.repoId || `proj-${index}`}
            >
              <div className="project-form-head">
                <strong>
                  #{index + 1} {project.title || 'Untitled Project'}
                </strong>
                <div className="project-controls">
                  <button
                    type="button"
                    className="icon-btn"
                    title="Move up"
                    aria-label={`Move project ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => moveProject(index, -1)}
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Move down"
                    aria-label={`Move project ${index + 1} down`}
                    disabled={index === form.projects.length - 1}
                    onClick={() => moveProject(index, 1)}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={project.visible ? 'Hide from portfolio & resume' : 'Show in portfolio & resume'}
                    aria-label={project.visible ? 'Hide project' : 'Show project'}
                    onClick={() => updateProject(index, { visible: !project.visible })}
                  >
                    {project.visible ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    title="Remove project"
                    aria-label={`Remove project ${index + 1}`}
                    onClick={() => removeProject(index)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor={`proj-title-${index}`}>Project Title</label>
                <input
                  id={`proj-title-${index}`}
                  type="text"
                  placeholder="Project title"
                  value={project.title}
                  onChange={(e) => updateProject(index, { title: e.target.value })}
                />
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor={`proj-desc-${index}`}>Description</label>
                  <span className="edit-flag">
                    {project.description?.isEdited ? 'Protected' : 'Auto'}
                  </span>
                </div>
                <textarea
                  id={`proj-desc-${index}`}
                  placeholder="Describe your project"
                  value={project.description?.value || ''}
                  onChange={(e) =>
                    updateProject(index, {
                      description: { value: e.target.value, isEdited: true }
                    })
                  }
                  rows={3}
                />
              </div>

              <div className="field">
                <label htmlFor={`proj-tags-${index}`}>Tags (comma-separated)</label>
                <input
                  id={`proj-tags-${index}`}
                  type="text"
                  placeholder="React, Node.js, MongoDB"
                  value={(project.tags || []).join(', ')}
                  onChange={(e) =>
                    updateProject(index, {
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean)
                    })
                  }
                />
              </div>

              <div className="editor-row-2">
                <div className="field">
                  <label htmlFor={`proj-repo-${index}`}>Repository URL</label>
                  <input
                    id={`proj-repo-${index}`}
                    type="url"
                    placeholder="https://github.com/..."
                    value={project.repoUrl}
                    onChange={(e) => updateProject(index, { repoUrl: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`proj-live-${index}`}>Live URL (optional)</label>
                  <input
                    id={`proj-live-${index}`}
                    type="url"
                    placeholder="https://yourapp.com"
                    value={project.liveUrl}
                    onChange={(e) => updateProject(index, { liveUrl: e.target.value })}
                  />
                </div>
              </div>
            </div>
          ))}
        </section>

        {/* Social Links */}
        <section className="editor-group">
          <h3>Social Links</h3>
          <div className="editor-row-3">
            <div className="field">
              <label htmlFor="ed-github">GitHub</label>
              <input
                id="ed-github"
                type="url"
                placeholder="https://github.com/username"
                value={form.links.github}
                onChange={(e) => updateLink('github', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ed-linkedin">LinkedIn</label>
              <input
                id="ed-linkedin"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={form.links.linkedin}
                onChange={(e) => updateLink('linkedin', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ed-website">Personal Website</label>
              <input
                id="ed-website"
                type="url"
                placeholder="https://yourwebsite.com"
                value={form.links.website}
                onChange={(e) => updateLink('website', e.target.value)}
              />
            </div>
          </div>
        </section>

        <button type="submit" disabled={saving} className="btn-primary save-btn">
          <Save size={16} aria-hidden="true" />
          <span>{saving ? 'Saving…' : 'Save Portfolio'}</span>
        </button>
      </form>

      {showLivePreview && (
        <aside className="editor-preview-pane" aria-label="Live portfolio preview">
          <div className="editor-preview-head">
            <h3>Live Preview ({form.templateId})</h3>
            <span>Updates as you type</span>
          </div>
          <PortfolioTemplateRenderer portfolio={form} />
        </aside>
      )}
    </div>
  );
}
