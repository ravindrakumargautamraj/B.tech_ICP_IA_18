import { stripHtmlText } from './validation.js';

export const TEMPLATE_IDS = ['minimal', 'bento', 'terminal'];
export const FONT_PAIRS = ['sans', 'serif', 'mono'];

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
    tagline: 'Editorial Serif & Clean Rhythm',
    summary: 'Crisp editorial typography with serif headings, balanced spacing, and distraction-free project cards.'
  },
  {
    id: 'bento',
    name: 'Bento',
    tagline: 'Modular Grid & Visual Metrics',
    summary: 'Asymmetric bento cards showcasing bio, language donut, contribution heatmap, and top repositories.'
  },
  {
    id: 'terminal',
    name: 'Terminal',
    tagline: 'Monospace Developer Shell',
    summary: 'Command-line inspired showcase with typed hero prompt, stack readout, and repository listings.'
  }
];

export const FONT_PAIR_METADATA = [
  { id: 'sans', label: 'Modern Sans (Inter / System)' },
  { id: 'serif', label: 'Editorial Serif (Georgia)' },
  { id: 'mono', label: 'Developer Mono (JetBrains / Fira)' }
];

export const LANGUAGE_COLORS = [
  '#4F46E5',
  '#A3E635',
  '#0EA5E9',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#8B5CF6'
];

export function readFieldValue(field) {
  if (field && typeof field === 'object' && !Array.isArray(field)) {
    return stripHtmlText(typeof field.value === 'string' ? field.value : '');
  }
  return stripHtmlText(typeof field === 'string' ? field : '');
}

export function isFieldEdited(field) {
  return Boolean(field && typeof field === 'object' && field.isEdited === true);
}

export function createSlug(rawValue) {
  return (
    String(rawValue || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'developer'
  );
}

/**
 * Normalize backend Portfolio.js, Preview, and Public Portfolio payloads into one uniform UI shape.
 */
export function normalizePortfolio(raw = {}) {
  const snapshot = raw?.snapshotId && typeof raw.snapshotId === 'object' ? raw.snapshotId : null;
  const profileObj = raw?.profile && typeof raw.profile === 'object' ? raw.profile : {};

  const templateId = TEMPLATE_IDS.includes(raw?.templateId) ? raw.templateId : 'minimal';
  const themeMode = raw?.theme?.mode === 'light' ? 'light' : 'dark';
  const themeAccent =
    typeof raw?.theme?.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.theme.accent)
      ? raw.theme.accent
      : '#4F46E5';
  const fontPair = FONT_PAIRS.includes(raw?.theme?.fontPair) ? raw.theme.fontPair : 'sans';

  const rawProjects = Array.isArray(raw?.projects) ? raw.projects : [];
  const projects = rawProjects
    .map((proj, index) => ({
      _id: proj?._id ? String(proj._id) : undefined,
      repoId: proj?.repoId != null ? String(proj.repoId) : null,
      title: stripHtmlText(String(proj?.title || proj?.name || '')),
      description: {
        value: readFieldValue(proj?.description),
        isEdited: isFieldEdited(proj?.description)
      },
      tags: Array.isArray(proj?.tags)
        ? proj.tags.map((t) => stripHtmlText(String(t))).filter(Boolean)
        : [],
      repoUrl: String(proj?.repoUrl || proj?.html_url || proj?.link || ''),
      liveUrl: String(proj?.liveUrl || proj?.homepage || ''),
      image: String(proj?.image || ''),
      visible: proj?.visible !== false,
      order: Number.isFinite(Number(proj?.order)) ? Number(proj.order) : index,
      score: typeof proj?.score === 'number' ? proj.score : null,
      stars: Number(proj?.stars ?? proj?.stargazers_count ?? 0),
      language: stripHtmlText(String(proj?.language || '')),
      isMissing: Boolean(proj?.isMissing)
    }))
    .sort((a, b) => a.order - b.order);

  const sections = Array.isArray(raw?.sections)
    ? raw.sections
        .filter((s) => s && s.type && Array.isArray(s.items))
        .map((s) => ({
          type: String(s.type).toUpperCase(),
          items: s.items
        }))
    : [];

  const skillsSection = sections.find((s) => s.type === 'SKILLS')?.items || [];
  const skillsFromInput = Array.isArray(raw?.skills) ? raw.skills : [];
  const skills = [...new Set([...skillsSection, ...skillsFromInput].map((s) => stripHtmlText(String(s))).filter(Boolean))];

  const githubUsername = stripHtmlText(
    profileObj.githubUsername || raw?.githubUsername || profileObj.login || raw?.slug || ''
  ).toLowerCase();

  const languages =
    raw?.languages && typeof raw.languages === 'object' && Object.keys(raw.languages).length > 0
      ? raw.languages
      : snapshot?.languages && typeof snapshot.languages === 'object'
        ? snapshot.languages
        : {};

  const contributions = raw?.contributions || snapshot?.contributions || null;

  return {
    _id: raw?._id || raw?.id || null,
    slug: createSlug(raw?.slug || githubUsername || profileObj.name || 'developer'),
    status: PORTFOLIO_STATUSES.includes(raw?.status) || raw?.status === 'PREVIEW' ? raw.status : 'DRAFT',
    takedownReason: stripHtmlText(String(raw?.takedownReason || '')),
    profile: {
      name: stripHtmlText(String(profileObj.name || raw?.name || githubUsername || 'Developer')),
      avatarUrl: String(profileObj.avatarUrl || profileObj.avatar_url || raw?.avatarUrl || ''),
      location: stripHtmlText(String(profileObj.location || raw?.location || '')),
      blog: String(profileObj.blog || raw?.blog || raw?.links?.website || ''),
      githubUsername
    },
    headline: {
      value: readFieldValue(raw?.headline),
      isEdited: isFieldEdited(raw?.headline)
    },
    bio: {
      value: readFieldValue(raw?.bio),
      isEdited: isFieldEdited(raw?.bio)
    },
    languages,
    contributions,
    projects,
    sections,
    skills,
    templateId,
    theme: {
      accent: themeAccent,
      mode: themeMode,
      fontPair
    },
    lastSyncedAt: raw?.lastSyncedAt || snapshot?.fetchedAt || null,
    updatedAt: raw?.updatedAt || null,
    meta: raw?.meta || null
  };
}

/**
 * Convert `{ Language: bytes }` map into sorted chart segments (top 6 + Other) with percentages.
 */
export function computeLanguageBreakdown(languages = {}, maxSlices = 6) {
  if (!languages || typeof languages !== 'object') return [];
  const entries = Object.entries(languages)
    .map(([name, bytes]) => ({ name: stripHtmlText(name), bytes: Number(bytes) || 0 }))
    .filter((entry) => entry.name && entry.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes);

  if (entries.length === 0) return [];
  const totalBytes = entries.reduce((sum, item) => sum + item.bytes, 0);
  if (totalBytes <= 0) return [];

  const top = entries.slice(0, maxSlices);
  const restBytes = entries.slice(maxSlices).reduce((sum, item) => sum + item.bytes, 0);
  if (restBytes > 0) {
    const existingOther = top.find((item) => item.name.toLowerCase() === 'other');
    if (existingOther) {
      existingOther.bytes += restBytes;
    } else {
      top.push({ name: 'Other', bytes: restBytes });
    }
  }

  return top.map((item, index) => ({
    ...item,
    percent: Number(((item.bytes / totalBytes) * 100).toFixed(1)),
    color: LANGUAGE_COLORS[index % LANGUAGE_COLORS.length]
  }));
}

export function formatRelativeDate(dateInput) {
  if (!dateInput) return 'Never';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export function buildSeoDescription(portfolio) {
  const normalized = normalizePortfolio(portfolio);
  const bio = normalized.bio.value;
  const headline = normalized.headline.value;
  const name = normalized.profile.name;
  const text = bio || headline || `${name}'s developer portfolio generated from GitHub repositories.`;
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}
