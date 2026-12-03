import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const AI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const MAX_README_CHARS = 6000;
const MAX_DESCRIPTION_CHARS = 220;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESCRIBE_PROMPT_PATH = path.resolve(__dirname, '../../prompts/describe-project.md');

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
  // Flag non-ASCII heavy READMEs (e.g. Hindi/Devanagari) as low-confidence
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

function parseAndValidateProjectOutput(rawText) {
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
    return projectDescriptionSchema.safeParse(parsedJson);
  } catch {
    return { success: false };
  }
}

/**
 * Generate a concise project description and tech tags from already-fetched
 * repository metadata and README excerpt (without making GitHub API calls).
 * Validates with Zod, retries invalid output once, and falls back gracefully.
 */
export async function describeProject(repo = {}, readmeOrOptions, maybeOptions = {}) {
  const isOptionsObj =
    typeof readmeOrOptions === 'object' && readmeOrOptions !== null && !Array.isArray(readmeOrOptions);
  const readmeInput = isOptionsObj ? undefined : readmeOrOptions;
  const options = isOptionsObj ? readmeOrOptions : maybeOptions;

  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.AI_API_KEY;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const { prompt, cleanedReadme } = buildDescribeProjectPrompt(repo, readmeInput);
  const lowConfidence = isLowConfidenceReadme(cleanedReadme);

  if (!apiKey || typeof fetchFn !== 'function') {
    return buildProjectFallback(repo, cleanedReadme, 'missing_api_key');
  }

  try {
    const firstRaw = await requestAiJson(prompt, apiKey, fetchFn);
    const firstCheck = parseAndValidateProjectOutput(firstRaw);
    if (firstCheck.success) {
      return {
        ...firstCheck.data,
        source: 'ai',
        lowConfidence
      };
    }

    // Retry once when JSON parsing or Zod schema validation fails
    const retryPrompt = `${prompt}\n\nIMPORTANT: Your previous response was invalid JSON or did not match the schema. Return ONLY valid JSON: {"description":"1 to 220 chars plain text","tags":["1 to 5 short strings"]}.`;
    const retryRaw = await requestAiJson(retryPrompt, apiKey, fetchFn);
    const retryCheck = parseAndValidateProjectOutput(retryRaw);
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

export async function writeBio(profile) {
  const name = profile.name || profile.login;
  return `${name} is a developer who builds software projects and explores ${profile.company || 'modern technologies'}.`;
}
