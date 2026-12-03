import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const AI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const MAX_README_CHARS = 6000;
const MAX_DESCRIPTION_CHARS = 220;
const MAX_BIO_CHARS = 500;
const MAX_HEADLINE_CHARS = 100;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESCRIBE_PROMPT_PATH = path.resolve(__dirname, '../../prompts/describe-project.md');
const WRITE_BIO_PROMPT_PATH = path.resolve(__dirname, '../../prompts/write-bio.md');

/**
 * Strip any accidental HTML tags from plain-text outputs.
 */
export function stripHtml(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const projectDescriptionSchema = z.object({
  description: z
    .string()
    .transform((val) => stripHtml(val))
    .refine((val) => val.length >= 1 && val.length <= MAX_DESCRIPTION_CHARS, {
      message: `description must be between 1 and ${MAX_DESCRIPTION_CHARS} characters`
    }),
  tags: z
    .array(
      z
        .string()
        .transform((val) => stripHtml(val))
        .refine((val) => val.length >= 1 && val.length <= 40, {
          message: 'each tag must be 1 to 40 characters'
        })
    )
    .min(1)
    .max(5)
});

export const bioResponseSchema = z.object({
  bio: z
    .string()
    .transform((val) => stripHtml(val))
    .refine((val) => val.length >= 1 && val.length <= MAX_BIO_CHARS, {
      message: `bio must be between 1 and ${MAX_BIO_CHARS} characters`
    }),
  headline: z
    .string()
    .transform((val) => stripHtml(val))
    .refine((val) => val.length >= 1 && val.length <= MAX_HEADLINE_CHARS, {
      message: `headline must be between 1 and ${MAX_HEADLINE_CHARS} characters`
    })
    .optional()
});

function loadPromptTemplate(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Strip HTML tags, comments, markdown badges/images, and collapse whitespace,
 * then cap the README excerpt at maxChars (default 6,000).
 */
export function cleanReadmeExcerpt(readme, maxChars = MAX_README_CHARS) {
  if (typeof readme !== 'string' || !readme.trim()) return '';

  let cleaned = readme
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/^\[[^\]]+\]:\s*https?:\/\/\S+.*$/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleaned.length > maxChars) {
    cleaned = cleaned.slice(0, maxChars).trimEnd();
  }

  return cleaned;
}

function getLanguageList(repo = {}) {
  if (Array.isArray(repo.languages)) {
    return repo.languages.map((l) => String(l).trim()).filter(Boolean);
  }
  if (repo.languages && typeof repo.languages === 'object') {
    return Object.keys(repo.languages).map((l) => String(l).trim()).filter(Boolean);
  }
  return repo.language ? [String(repo.language).trim()] : [];
}

function formatLanguages(repo) {
  const langs = getLanguageList(repo);
  return langs.length > 0 ? langs.join(', ') : 'Not specified';
}

function truncateText(text, maxChars) {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 3).trimEnd()}...`;
}

function humanizeRepoName(name) {
  if (!name) return 'This repository';
  return String(name)
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLowConfidenceReadme(cleanedReadme) {
  if (!cleanedReadme) return true;
  const nonAsciiCount = (cleanedReadme.match(/[^\x00-\x7F]/g) || []).length;
  return nonAsciiCount > cleanedReadme.length * 0.3;
}

/**
 * Build the project description prompt using the backend's fetched repo metadata
 * and cleaned README excerpt (<= 6,000 chars).
 */
export function buildDescribeProjectPrompt(repo = {}, readmeInput) {
  const rawReadme = readmeInput ?? repo.readmeExcerpt ?? repo.readme ?? '';
  const cleanedReadme = cleanReadmeExcerpt(rawReadme, MAX_README_CHARS);

  const template = loadPromptTemplate(DESCRIBE_PROMPT_PATH);
  const replacements = {
    '{{name}}': repo.name || 'Untitled project',
    '{{description}}': stripHtml(repo.description || '') || 'None provided',
    '{{language}}': repo.language || 'Not specified',
    '{{languages}}': formatLanguages(repo),
    '{{topics}}': Array.isArray(repo.topics) && repo.topics.length > 0 ? repo.topics.join(', ') : 'None',
    '{{homepage}}': repo.homepage || 'None',
    '{{readme}}': cleanedReadme || '(No README available — infer from repository name, topics, and languages.)'
  };

  if (template) {
    let prompt = template;
    for (const [token, value] of Object.entries(replacements)) {
      prompt = prompt.replaceAll(token, value);
    }
    return { prompt, cleanedReadme };
  }

  const prompt = [
    'Write a concise professional portfolio description in English for this GitHub project.',
    'Return JSON only: {"description":"max 220 characters","tags":["1 to 5 short technologies"]}.',
    `Project: ${replacements['{{name}}']}`,
    `Description: ${replacements['{{description}}']}`,
    `Primary Language: ${replacements['{{language}}']}`,
    `Languages: ${replacements['{{languages}}']}`,
    `Topics: ${replacements['{{topics}}']}`,
    `Homepage: ${replacements['{{homepage}}']}`,
    `README Excerpt:\n${replacements['{{readme}}']}`
  ].join('\n');

  return { prompt, cleanedReadme };
}

const TECH_KEYWORD_HINTS = [
  ['react', 'React'],
  ['next', 'Next.js'],
  ['express', 'Express'],
  ['node', 'Node.js'],
  ['mongodb', 'MongoDB'],
  ['mongoose', 'MongoDB'],
  ['postgres', 'PostgreSQL'],
  ['redis', 'Redis'],
  ['docker', 'Docker'],
  ['tailwind', 'Tailwind CSS'],
  ['graphql', 'GraphQL'],
  ['fastapi', 'FastAPI'],
  ['django', 'Django'],
  ['flask', 'Flask'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['cli', 'CLI'],
  ['api', 'REST API']
];

function inferFallbackTags(repo = {}, cleanedReadme = '') {
  const seen = new Set();
  const tags = [];
  const pushTag = (raw) => {
    const clean = stripHtml(String(raw || '')).slice(0, 40);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key) && tags.length < 5) {
      seen.add(key);
      tags.push(clean);
    }
  };

  for (const lang of getLanguageList(repo)) pushTag(lang);
  for (const topic of Array.isArray(repo.topics) ? repo.topics : []) pushTag(topic);

  if (tags.length < 3) {
    const corpus = `${repo.name || ''} ${repo.description || ''} ${cleanedReadme}`.toLowerCase();
    for (const [needle, label] of TECH_KEYWORD_HINTS) {
      if (corpus.includes(needle)) pushTag(label);
    }
  }

  if (tags.length === 0) pushTag('Software');
  return tags;
}

/**
 * Build useful fallback description and 1..5 tech tags when AI is unavailable or invalid.
 */
export function buildProjectFallback(repo = {}, cleanedReadme = '', fallbackReason = 'missing_api_key') {
  const cleanRepoDesc = stripHtml(repo.description || '');
  const tags = inferFallbackTags(repo, cleanedReadme);

  let description = cleanRepoDesc;
  if (!description) {
    const title = humanizeRepoName(repo.name);
    const langs = getLanguageList(repo);
    const techSummary = langs.length > 0 ? langs.slice(0, 2).join(' and ') : tags.slice(0, 2).join(' and ');
    description = `${title} is a software project built with ${techSummary}.`;
  }

  const validated = projectDescriptionSchema.parse({
    description: truncateText(description, MAX_DESCRIPTION_CHARS),
    tags
  });

  return {
    ...validated,
    source: 'fallback',
    lowConfidence: true,
    fallbackReason
  };
}

async function requestAiJson(prompt, apiKey, fetchFn) {
  const response = await fetchFn(`${AI_ENDPOINT}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    })
  });
  if (!response.ok) {
    throw new Error(`AI provider returned ${response.status}`);
  }
  const result = await response.json();
  return result?.candidates?.[0]?.content?.parts?.[0]?.text;
}

function parseWithSchema(rawText, schema) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { success: false };
  }
  const unwrapped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    const parsedJson = JSON.parse(unwrapped);
    return schema.safeParse(parsedJson);
  } catch {
    return { success: false };
  }
}

function getEditableFieldValue(field) {
  if (field && typeof field === 'object' && !Array.isArray(field)) {
    return typeof field.value === 'string' ? field.value : '';
  }
  return typeof field === 'string' ? field : '';
}

function isFieldEdited(field) {
  return Boolean(field && typeof field === 'object' && field.isEdited === true);
}

/**
 * Generate a concise project description and tech tags from already-fetched
 * repository metadata and README excerpt (without making GitHub API calls).
 * Preserves manually edited project descriptions when `existingProject` has `isEdited: true`.
 */
export async function describeProject(repo = {}, readmeOrOptions, maybeOptions = {}) {
  const isOptionsObj =
    typeof readmeOrOptions === 'object' && readmeOrOptions !== null && !Array.isArray(readmeOrOptions);
  const readmeInput = isOptionsObj ? undefined : readmeOrOptions;
  const options = isOptionsObj ? readmeOrOptions : maybeOptions;

  const existingDesc = options.existingDescription ?? options.existingProject?.description;
  if (isFieldEdited(existingDesc)) {
    const preservedTags =
      Array.isArray(options.existingProject?.tags) && options.existingProject.tags.length > 0
        ? options.existingProject.tags.slice(0, 5)
        : inferFallbackTags(repo);
    return {
      description: getEditableFieldValue(existingDesc),
      tags: preservedTags,
      source: 'preserved',
      preserved: true,
      lowConfidence: false
    };
  }

  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.AI_API_KEY;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const { prompt, cleanedReadme } = buildDescribeProjectPrompt(repo, readmeInput);
  const lowConfidence = isLowConfidenceReadme(cleanedReadme);

  if (!apiKey || typeof fetchFn !== 'function') {
    return buildProjectFallback(repo, cleanedReadme, 'missing_api_key');
  }

  try {
    const firstRaw = await requestAiJson(prompt, apiKey, fetchFn);
    const firstCheck = parseWithSchema(firstRaw, projectDescriptionSchema);
    if (firstCheck.success) {
      return {
        ...firstCheck.data,
        source: 'ai',
        lowConfidence
      };
    }

    const retryPrompt = `${prompt}\n\nIMPORTANT: Your previous response was invalid JSON or did not match the schema. Return ONLY valid JSON: {"description":"1 to 220 chars plain text","tags":["1 to 5 short strings"]}.`;
    const retryRaw = await requestAiJson(retryPrompt, apiKey, fetchFn);
    const retryCheck = parseWithSchema(retryRaw, projectDescriptionSchema);
    if (retryCheck.success) {
      return {
        ...retryCheck.data,
        source: 'ai',
        lowConfidence
      };
    }

    return buildProjectFallback(repo, cleanedReadme, 'invalid_ai_output');
  } catch {
    return buildProjectFallback(repo, cleanedReadme, 'provider_error');
  }
}

function summarizeProjectForBio(project = {}) {
  const title = stripHtml(project.title || project.name || 'Project');
  const desc = stripHtml(getEditableFieldValue(project.description) || '');
  const langs = [
    ...getLanguageList(project),
    ...(Array.isArray(project.tags) ? project.tags : []),
    ...(Array.isArray(project.topics) ? project.topics : [])
  ]
    .map((s) => stripHtml(String(s)))
    .filter(Boolean);
  const uniqueTech = [...new Set(langs)].slice(0, 4).join(', ');
  return `- ${title}${uniqueTech ? ` (${uniqueTech})` : ''}${desc ? `: ${desc}` : ''}`;
}

/**
 * Build the grounded bio prompt from GitHub profile and selected projects.
 */
export function buildWriteBioPrompt(profile = {}, projects = []) {
  const template = loadPromptTemplate(WRITE_BIO_PROMPT_PATH);
  const projectLines =
    Array.isArray(projects) && projects.length > 0
      ? projects.slice(0, 6).map(summarizeProjectForBio).join('\n')
      : '- No public repositories listed yet.';

  const replacements = {
    '{{name}}': stripHtml(profile.name || profile.login || 'Developer'),
    '{{login}}': stripHtml(profile.login || profile.githubUsername || 'unknown'),
    '{{githubBio}}': stripHtml(profile.bio || '') || 'None provided',
    '{{company}}': stripHtml(profile.company || '') || 'None provided',
    '{{location}}': stripHtml(profile.location || '') || 'Not specified',
    '{{publicRepos}}': String(profile.public_repos ?? profile.publicRepos ?? projects.length ?? 0),
    '{{projects}}': projectLines
  };

  if (template) {
    let prompt = template;
    for (const [token, value] of Object.entries(replacements)) {
      prompt = prompt.replaceAll(token, value);
    }
    return prompt;
  }

  return [
    'Write a concise grounded developer bio and short headline in English.',
    'Return JSON only: {"bio":"max 500 characters","headline":"optional max 100 characters"}.',
    `Name: ${replacements['{{name}}']}`,
    `GitHub Bio: ${replacements['{{githubBio}}']}`,
    `Company: ${replacements['{{company}}']}`,
    `Location: ${replacements['{{location}}']}`,
    `Projects:\n${projectLines}`
  ].join('\n');
}

/**
 * Build a deterministic, strictly grounded fallback bio and headline from profile + projects.
 */
export function buildBioFallback(profile = {}, projects = [], fallbackReason = 'missing_api_key') {
  const name = stripHtml(profile.name || profile.login || 'This developer');
  const existingProfileBio = stripHtml(profile.bio || '');
  const company = stripHtml(profile.company || '');
  const location = stripHtml(profile.location || '');

  const techCounts = new Map();
  const projectNames = [];
  for (const project of Array.isArray(projects) ? projects : []) {
    const pName = stripHtml(project.title || project.name || '');
    if (pName && projectNames.length < 2) projectNames.push(pName);

    const techItems = [
      ...getLanguageList(project),
      ...(Array.isArray(project.tags) ? project.tags : []),
      ...(Array.isArray(project.topics) ? project.topics : [])
    ];
    for (const rawTech of techItems) {
      const tech = stripHtml(String(rawTech || ''));
      if (!tech) continue;
      techCounts.set(tech, (techCounts.get(tech) || 0) + 1);
    }
  }

  const topTech = [...techCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tech]) => tech);

  const sentences = [];
  if (existingProfileBio) {
    sentences.push(`${name} — ${existingProfileBio.replace(/[.!?]+$/, '')}.`);
  } else if (topTech.length > 0) {
    sentences.push(`${name} is a software developer working with ${topTech.join(', ')}.`);
  } else {
    sentences.push(`${name} is a software developer building open-source and web projects.`);
  }

  if (projectNames.length > 0) {
    const techNote = topTech.length > 0 ? ` focusing on ${topTech.slice(0, 2).join(' and ')}` : '';
    sentences.push(`Recent work includes ${projectNames.join(' and ')}${techNote}.`);
  } else if (company || location) {
    const place = [company, location].filter(Boolean).join(' · ');
    sentences.push(`Based around ${place}.`);
  }

  const bio = truncateText(sentences.join(' '), MAX_BIO_CHARS);
  const headline = truncateText(
    topTech.length > 0 ? `${topTech.slice(0, 2).join(' & ')} Developer` : 'Software Developer',
    MAX_HEADLINE_CHARS
  );

  return {
    bio,
    headline,
    source: 'fallback',
    preserved: false,
    fallbackReason
  };
}

/**
 * Generate a grounded developer bio (and optional headline) with Zod validation,
 * single retry, fallback, and preservation of manually edited fields.
 */
export async function generateBio(profile = {}, projectsOrOptions = [], maybeOptions = {}) {
  const isOptionsObj =
    typeof projectsOrOptions === 'object' && projectsOrOptions !== null && !Array.isArray(projectsOrOptions);
  const projects = isOptionsObj ? [] : projectsOrOptions;
  const options = isOptionsObj ? projectsOrOptions : maybeOptions;

  const existingBio = options.existingBio ?? options.existingPortfolio?.bio;
  if (isFieldEdited(existingBio)) {
    return {
      bio: getEditableFieldValue(existingBio),
      headline: isFieldEdited(options.existingHeadline ?? options.existingPortfolio?.headline)
        ? getEditableFieldValue(options.existingHeadline ?? options.existingPortfolio?.headline)
        : undefined,
      source: 'preserved',
      preserved: true
    };
  }

  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.AI_API_KEY;
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  if (!apiKey || typeof fetchFn !== 'function') {
    return buildBioFallback(profile, projects, 'missing_api_key');
  }

  const prompt = buildWriteBioPrompt(profile, projects);

  try {
    const firstRaw = await requestAiJson(prompt, apiKey, fetchFn);
    const firstCheck = parseWithSchema(firstRaw, bioResponseSchema);
    if (firstCheck.success) {
      return {
        ...firstCheck.data,
        source: 'ai',
        preserved: false
      };
    }

    const retryPrompt = `${prompt}\n\nIMPORTANT: Your previous response was invalid JSON or exceeded length limits. Return ONLY valid JSON: {"bio":"1 to 500 chars plain text","headline":"optional 1 to 100 chars plain text"}.`;
    const retryRaw = await requestAiJson(retryPrompt, apiKey, fetchFn);
    const retryCheck = parseWithSchema(retryRaw, bioResponseSchema);
    if (retryCheck.success) {
      return {
        ...retryCheck.data,
        source: 'ai',
        preserved: false
      };
    }

    return buildBioFallback(profile, projects, 'invalid_ai_output');
  } catch {
    return buildBioFallback(profile, projects, 'provider_error');
  }
}

/**
 * Backward-compatible bio generator returning a string while honoring
 * grounded project context and manual-edit preservation.
 */
export async function writeBio(profile = {}, projectsOrOptions = [], maybeOptions = {}) {
  const result = await generateBio(profile, projectsOrOptions, maybeOptions);
  return result.bio;
}

/**
 * Regenerate AI fields (headline, bio, and project descriptions) for a portfolio
 * while strictly preserving any field marked `{ value, isEdited: true }`.
 */
export async function regeneratePortfolioCopy({ profile = {}, repos = [], existingPortfolio = null } = {}, options = {}) {
  const existingProjects = Array.isArray(existingPortfolio?.projects) ? existingPortfolio.projects : [];
  const existingByRepoId = new Map();
  for (const proj of existingProjects) {
    if (proj?.repoId != null) {
      existingByRepoId.set(String(proj.repoId), proj);
    }
  }

  let aiCallsSkippedForEdits = 0;
  const generatedProjects = [];

  for (let i = 0; i < repos.length; i += 1) {
    const repo = repos[i];
    const repoKey = repo.id != null ? String(repo.id) : null;
    const existingProject =
      (repoKey ? existingByRepoId.get(repoKey) : null) ??
      existingProjects.find((p) => p?.title === repo.name || p?.repoUrl === repo.html_url);

    const descResult = await describeProject(repo, {
      ...options,
      existingProject
    });

    if (descResult.preserved) aiCallsSkippedForEdits += 1;

    generatedProjects.push({
      repoId: repoKey,
      title: existingProject?.title || repo.name,
      description: {
        value: descResult.description,
        isEdited: Boolean(descResult.preserved)
      },
      tags: descResult.tags,
      liveUrl: existingProject?.liveUrl ?? repo.homepage ?? '',
      repoUrl: existingProject?.repoUrl ?? repo.html_url ?? repo.repoUrl ?? '',
      visible: existingProject?.visible ?? true,
      order: existingProject?.order ?? i,
      lowConfidence: Boolean(descResult.lowConfidence),
      source: descResult.source
    });
  }

  // Keep any custom projects (repoId == null) intact
  const customProjects = existingProjects.filter((p) => p?.repoId == null);

  const bioResult = await generateBio(profile, generatedProjects, {
    ...options,
    existingBio: existingPortfolio?.bio,
    existingHeadline: existingPortfolio?.headline
  });

  if (bioResult.preserved) aiCallsSkippedForEdits += 1;

  const existingHeadline = existingPortfolio?.headline;
  const headlineEdited = isFieldEdited(existingHeadline);
  if (headlineEdited) aiCallsSkippedForEdits += 1;

  const headline = headlineEdited
    ? { value: getEditableFieldValue(existingHeadline), isEdited: true }
    : { value: bioResult.headline || 'Software Developer', isEdited: false };

  const bio = isFieldEdited(existingPortfolio?.bio)
    ? { value: getEditableFieldValue(existingPortfolio.bio), isEdited: true }
    : { value: bioResult.bio, isEdited: false };

  return {
    headline,
    bio,
    projects: [...generatedProjects, ...customProjects],
    meta: {
      aiCallsSkippedForEdits,
      bioSource: bioResult.source
    }
  };
}
