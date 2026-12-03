const MAX_STARS = 100;
const LOG_101 = Math.log10(MAX_STARS + 1);
const MS_PER_DAY = 86400000;
const FULL_RECENCY_DAYS = 30;
const ZERO_RECENCY_DAYS = 730; // 2 years
const DEFAULT_MAX_REPOS_TO_SCORE = 300;

/**
 * Resolve a Date timestamp from either GitHub REST (`pushed_at`) or Snapshot (`pushedAt`).
 */
function getPushedTimestamp(repo) {
  const raw = repo?.pushed_at ?? repo?.pushedAt;
  if (!raw) return null;
  const ts = new Date(raw).getTime();
  return Number.isFinite(ts) ? ts : null;
}

/**
 * Determine whether a repository must be excluded from ranking.
 * Excludes forks, archived repositories, and empty repositories (size === 0).
 */
export function isRepoExcluded(repo) {
  if (!repo || typeof repo !== 'object') return true;
  const isFork = Boolean(repo.fork || repo.isFork);
  const isArchived = Boolean(repo.archived);
  const isEmpty = repo.size === 0 || repo.isEmpty === true;
  return isFork || isArchived || isEmpty;
}

/**
 * Compute README quality in [0, 1] from length, headings, images, and setup/usage sections.
 */
export function computeReadmeQuality(readmeText) {
  if (typeof readmeText !== 'string') return 0;
  const text = readmeText.trim();
  if (!text) return 0;

  const lengthScore = Math.min(text.length / 1800, 1) * 0.55;

  const headingMatches = text.match(/^#{1,6}\s+\S|<h[1-6]\b/gim) || [];
  let headingScore = 0;
  if (headingMatches.length >= 2) {
    headingScore = 0.15;
  } else if (headingMatches.length === 1) {
    headingScore = 0.08;
  }

  const hasImage = /!\[[^\]]*\]\([^)]+\)|<img\b/i.test(text);
  const imageScore = hasImage ? 0.15 : 0;

  const hasSetupSection = /(?:^#{1,6}\s+.*|\b)(?:install(?:ation)?|setup|getting started|quick start|usage|run locally)\b/im.test(text);
  const setupScore = hasSetupSection ? 0.15 : 0;

  return Math.min(1, lengthScore + headingScore + imageScore + setupScore);
}

/**
 * Compute recency factor in [0, 1]: 1.0 if < 30 days old, linear decay to 0 at 2 years (730 days).
 */
export function computeRecencyFactor(pushedAt, now = Date.now()) {
  if (!pushedAt) return 0;
  const pushedTs = typeof pushedAt === 'number' ? pushedAt : new Date(pushedAt).getTime();
  if (!Number.isFinite(pushedTs)) return 0;

  const nowTs = typeof now === 'number' ? now : new Date(now).getTime();
  const ageDays = Math.max(0, (nowTs - pushedTs) / MS_PER_DAY);

  if (ageDays < FULL_RECENCY_DAYS) return 1;
  if (ageDays >= ZERO_RECENCY_DAYS) return 0;
  return 1 - (ageDays - FULL_RECENCY_DAYS) / (ZERO_RECENCY_DAYS - FULL_RECENCY_DAYS);
}

/**
 * Score a single repository using the PS01 formula (0..100), or -1 if excluded.
 * Supports both GitHub REST payloads and MongoDB Snapshot repo objects.
 */
export function scoreRepository(repo, options = {}) {
  if (isRepoExcluded(repo)) return -1;

  const now = options.now ?? Date.now();
  const rawStars = Number(repo.stargazers_count ?? repo.stars ?? 0);
  const clampedStars = Math.max(0, Math.min(Number.isFinite(rawStars) ? rawStars : 0, MAX_STARS));
  const starScore = 30 * (Math.log10(clampedStars + 1) / LOG_101);

  const pushedTs = getPushedTimestamp(repo);
  const recencyScore = 25 * computeRecencyFactor(pushedTs, now);

  const readmeText = repo.readmeExcerpt ?? repo.readme ?? '';
  const readmeScore = 20 * computeReadmeQuality(readmeText);

  const hasHomepage = typeof repo.homepage === 'string' && repo.homepage.trim().length > 0;
  const homepageScore = hasHomepage ? 15 : 0;

  const hasTopics = Array.isArray(repo.topics) && repo.topics.length > 0;
  const topicsScore = hasTopics ? 10 : 0;

  return Number((starScore + recencyScore + readmeScore + homepageScore + topicsScore).toFixed(4));
}

/**
 * Rank eligible repositories and select up to `limit` (default 6) featured projects.
 * Ties are broken by most recent push timestamp.
 * Caps scoring to the 300 most recently pushed repos when given larger lists.
 */
export function pickFeaturedRepositories(repos, limitOrOptions = 6, maybeOptions = {}) {
  if (!Array.isArray(repos) || repos.length === 0) return [];

  const isOptionsObj = typeof limitOrOptions === 'object' && limitOrOptions !== null;
  const options = isOptionsObj ? limitOrOptions : maybeOptions;
  const limit = isOptionsObj ? (limitOrOptions.limit ?? 6) : limitOrOptions;
  const maxToScore = options.maxToScore ?? DEFAULT_MAX_REPOS_TO_SCORE;

  const candidates =
    repos.length > maxToScore
      ? [...repos]
          .sort((a, b) => (getPushedTimestamp(b) ?? 0) - (getPushedTimestamp(a) ?? 0))
          .slice(0, maxToScore)
      : repos;

  return candidates
    .map((repo) => ({
      repo,
      score: scoreRepository(repo, options)
    }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const pushDiff = (getPushedTimestamp(b.repo) ?? 0) - (getPushedTimestamp(a.repo) ?? 0);
      if (pushDiff !== 0) return pushDiff;
      return String(a.repo.name || '').localeCompare(String(b.repo.name || ''));
    })
    .slice(0, Math.max(0, limit));
}
