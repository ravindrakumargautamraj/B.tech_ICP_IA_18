export const TEMPLATE_IDS = ['minimal', 'bento', 'terminal'];

export const PORTFOLIO_STATUSES = [
  'DRAFT',
  'GENERATING',
  'READY',
  'FAILED',
  'PUBLISHED',
  'TAKEN_DOWN'
];

export const TEMPLATE_METADATA = [
  {
    id: 'minimal',
    name: 'Minimal',
    summary: 'Clean editorial layout focused on typography, readability, and project clarity.'
  },
  {
    id: 'bento',
    name: 'Bento',
    summary: 'Modular grid cards highlighting developer metrics, skills, and featured repositories.'
  },
  {
    id: 'terminal',
    name: 'Terminal',
    summary: 'Monospace command-line inspired showcase tailored for systems and open-source builders.'
  }
];

const LOCAL_DRAFT_KEY = 'devfolio_local_portfolio_draft_v1';

export function readFieldValue(field) {
  if (field && typeof field === 'object' && !Array.isArray(field)) {
    return typeof field.value === 'string' ? field.value : '';
  }
  return typeof field === 'string' ? field : '';
}

export function isFieldEdited(field) {
  return Boolean(field && typeof field === 'object' && field.isEdited === true);
}

export function toEditableField(value, isEdited = true) {
  return {
    value: String(value ?? ''),
    isEdited: Boolean(isEdited)
  };
}

export function createSlug(rawValue) {
  return String(rawValue || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'developer';
}

/**
 * Normalize backend Portfolio.js documents and flat editor forms into a single consistent model.
 */
export function normalizePortfolio(raw = {}) {
  const templateId = TEMPLATE_IDS.includes(raw?.templateId) ? raw.templateId : 'minimal';
  const themeMode = raw?.theme?.mode === 'light' ? 'light' : 'dark';
  const themeAccent = typeof raw?.theme?.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.theme.accent)
    ? raw.theme.accent
    : '#4f46e5';

  const rawProjects = Array.isArray(raw?.projects) ? raw.projects : [];
  const projects = rawProjects
    .map((proj, index) => ({
      repoId: proj?.repoId != null ? String(proj.repoId) : null,
      title: String(proj?.title || proj?.name || ''),
      description: {
        value: readFieldValue(proj?.description),
        isEdited: isFieldEdited(proj?.description)
      },
      tags: Array.isArray(proj?.tags)
        ? proj.tags.map((t) => String(t).trim()).filter(Boolean)
        : [],
      repoUrl: String(proj?.repoUrl || proj?.link || ''),
      liveUrl: String(proj?.liveUrl || ''),
      visible: proj?.visible !== false,
      order: Number.isFinite(Number(proj?.order)) ? Number(proj.order) : index,
      score: typeof proj?.score === 'number' ? proj.score : null
    }))
    .sort((a, b) => a.order - b.order);

  return {
    _id: raw?._id || null,
    slug: createSlug(raw?.slug || raw?.githubUsername || raw?.name || 'developer'),
    status: PORTFOLIO_STATUSES.includes(raw?.status) ? raw.status : 'DRAFT',
    name: String(raw?.name || ''),
    email: String(raw?.email || ''),
    location: String(raw?.location || ''),
    githubUsername: String(raw?.githubUsername || ''),
    headline: {
      value: readFieldValue(raw?.headline) || String(raw?.role || ''),
      isEdited: isFieldEdited(raw?.headline)
    },
    bio: {
      value: readFieldValue(raw?.bio),
      isEdited: isFieldEdited(raw?.bio)
    },
    skills: Array.isArray(raw?.skills)
      ? raw.skills.map((s) => String(s).trim()).filter(Boolean)
      : [],
    projects,
    links: {
      github: String(raw?.links?.github || raw?.github || ''),
      linkedin: String(raw?.links?.linkedin || raw?.linkedin || ''),
      website: String(raw?.links?.website || raw?.website || '')
    },
    templateId,
    theme: {
      accent: themeAccent,
      mode: themeMode
    },
    updatedAt: raw?.updatedAt || null
  };
}

/**
 * Convert editor state into a payload compatible with Member 4's PATCH /api/v1/portfolios/me.
 */
export function serializePortfolioPatch(portfolio) {
  const normalized = normalizePortfolio(portfolio);
  return {
    slug: normalized.slug,
    name: normalized.name,
    email: normalized.email,
    location: normalized.location,
    githubUsername: normalized.githubUsername,
    skills: normalized.skills,
    links: normalized.links,
    headline: {
      value: normalized.headline.value,
      isEdited: normalized.headline.isEdited
    },
    bio: {
      value: normalized.bio.value,
      isEdited: normalized.bio.isEdited
    },
    projects: normalized.projects.map((proj, index) => ({
      repoId: proj.repoId,
      title: proj.title,
      description: {
        value: proj.description.value,
        isEdited: proj.description.isEdited
      },
      tags: proj.tags,
      repoUrl: proj.repoUrl,
      liveUrl: proj.liveUrl,
      visible: proj.visible !== false,
      order: index,
      ...(proj.score != null ? { score: proj.score } : {})
    })),
    templateId: normalized.templateId,
    theme: normalized.theme
  };
}

/**
 * Reorder a project item up (-1) or down (+1) and normalize sequential `order` indices.
 */
export function reorderProject(projects, index, direction) {
  const list = Array.isArray(projects) ? [...projects] : [];
  const targetIndex = index + direction;
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return list;
  }
  const [moved] = list.splice(index, 1);
  list.splice(targetIndex, 0, moved);
  return list.map((item, idx) => ({ ...item, order: idx }));
}

/**
 * Seed a starter portfolio draft from a Member 2 GitHub preview profile response.
 */
export function buildDraftFromGithubProfile(profile) {
  if (!profile) return normalizePortfolio({});
  const login = String(profile.login || 'developer');
  const displayName = String(profile.name || login);
  return normalizePortfolio({
    slug: createSlug(login),
    status: 'DRAFT',
    name: displayName,
    email: profile.email || '',
    location: profile.location || '',
    githubUsername: login,
    headline: {
      value: profile.company ? `Software Developer at ${profile.company}` : 'Software Developer & Open Source Builder',
      isEdited: false
    },
    bio: {
      value: profile.bio || `${displayName} builds software projects on GitHub.`,
      isEdited: false
    },
    skills: ['JavaScript', 'React', 'Node.js'],
    projects: [],
    links: {
      github: profile.html_url || `https://github.com/${login}`,
      linkedin: '',
      website: profile.blog || ''
    },
    templateId: 'minimal',
    theme: { accent: '#4f46e5', mode: 'dark' }
  });
}

export function saveLocalDraft(portfolio) {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    const normalized = normalizePortfolio(portfolio);
    globalThis.localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadLocalDraft() {
  if (typeof globalThis.localStorage === 'undefined') return null;
  try {
    const raw = globalThis.localStorage.getItem(LOCAL_DRAFT_KEY);
    return raw ? normalizePortfolio(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
