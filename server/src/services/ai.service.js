import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const MAX_README_CHARS = 6000;
const MAX_DESCRIPTION_CHARS = 220;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESCRIBE_PROMPT_PATH = path.resolve(__dirname, '../../prompts/describe-project.md');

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
    // Remove HTML comments
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // Remove linked markdown badges: [![alt](img)](url)
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' ')
    // Remove standalone markdown images: ![alt](url)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    // Replace markdown links [label](url) with just label
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Decode common HTML entities
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    // Remove reference-style badge definitions e.g. [license-shield]: https://...
    .replace(/^\[[^\]]+\]:\s*https?:\/\/\S+.*$/gm, '')
    // Collapse horizontal spaces/tabs
    .replace(/[ \t]+/g, ' ')
    // Trim spaces around newlines and collapse 3+ newlines to 2
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleaned.length > maxChars) {
    cleaned = cleaned.slice(0, maxChars).trimEnd();
  }

  return cleaned;
}

/**
 * Strip any accidental HTML tags from plain-text outputs.
 */
export function stripHtml(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatLanguages(repo) {
  if (Array.isArray(repo?.languages) && repo.languages.length > 0) {
    return repo.languages.join(', ');
  }
  if (repo?.languages && typeof repo.languages === 'object') {
    const keys = Object.keys(repo.languages);
    if (keys.length > 0) return keys.join(', ');
  }
  return repo?.language || 'Not specified';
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

function buildBasicFallback(repo = {}) {
  const baseDesc = stripHtml(repo.description || '') || `${repo.name || 'Project'} is a software project.`;
  const description = baseDesc.slice(0, MAX_DESCRIPTION_CHARS);
  const candidates = [
    ...(Array.isArray(repo.topics) ? repo.topics : []),
    ...(repo.language ? [repo.language] : [])
  ]
    .map((t) => String(t).trim())
    .filter(Boolean);
  const tags = [...new Set(candidates)].slice(0, 5);
  return {
    description,
    tags: tags.length > 0 ? tags : ['Software']
  };
}

/**
 * Generate a concise project description and tech tags from already-fetched
 * repository metadata and README excerpt (without making GitHub API calls).
 */
export async function describeProject(repo = {}, readmeOrOptions, maybeOptions = {}) {
  const isOptionsObj =
    typeof readmeOrOptions === 'object' && readmeOrOptions !== null && !Array.isArray(readmeOrOptions);
  const readmeInput = isOptionsObj ? undefined : readmeOrOptions;
  const options = isOptionsObj ? readmeOrOptions : maybeOptions;

  const apiKey = options.apiKey ?? process.env.AI_API_KEY;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const fallback = buildBasicFallback(repo);

  if (!apiKey || typeof fetchFn !== 'function') {
    return fallback;
  }

  const { prompt } = buildDescribeProjectPrompt(repo, readmeInput);

  try {
    const response = await fetchFn(`${AI_ENDPOINT}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const result = await response.json();
    const raw = result?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = JSON.parse(raw);

    if (
      typeof parsed?.description !== 'string' ||
      !Array.isArray(parsed?.tags) ||
      parsed.tags.length < 1 ||
      parsed.tags.length > 5
    ) {
      return fallback;
    }

    return {
      description: stripHtml(parsed.description).slice(0, MAX_DESCRIPTION_CHARS),
      tags: parsed.tags.map((t) => stripHtml(String(t))).filter(Boolean).slice(0, 5)
    };
  } catch {
    return fallback;
  }
}

export async function writeBio(profile) {
  const name = profile.name || profile.login;
  return `${name} is a developer who builds software projects and explores ${profile.company || 'modern technologies'}.`;
}
