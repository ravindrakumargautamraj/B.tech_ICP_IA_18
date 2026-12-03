import { Octokit } from 'octokit';
import ApiQuota from '../models/ApiQuota.js';
import Snapshot from '../models/Snapshot.js';
import { ApiError } from '../utils/apiError.js';
import { decryptToken } from '../utils/crypto.js';
import { cleanReadmeExcerpt } from './ai.service.js';
import { isRepoExcluded, scoreRepository } from './portfolio-score.service.js';

const MAX_REPOS_TO_FETCH = 400;
const MAX_REPOS_TO_SCORE = 300;
const TOP_README_CANDIDATES = 12;
const README_CONCURRENCY = 4;
const MAX_README_CHARS = 6000;

/**
 * Resolve the GitHub token to spend: prefer the authenticated user's encrypted OAuth token,
 * otherwise fall back to the server's GITHUB_APP_TOKEN (read dynamically after dotenv loads).
 */
export function resolveGithubAuth(options = {}) {
  if (options.token) {
    return { token: options.token, tokenType: options.tokenType || 'USER' };
  }

  const encrypted = options.encryptedToken || options.user?.githubToken;
  if (encrypted && process.env.TOKEN_ENC_KEY) {
    try {
      const decrypted = decryptToken(encrypted);
      if (decrypted) {
        return { token: decrypted, tokenType: 'USER' };
      }
    } catch {
      // Fall back to app token if stored token cannot be decrypted
    }
  }

  const appToken = process.env.GITHUB_APP_TOKEN?.trim() || undefined;
  return { token: appToken, tokenType: 'APP' };
}

export function createOctokitClient(token) {
  return new Octokit({
    auth: token || undefined,
    userAgent: 'gh-portfolio-generator/1.0'
  });
}

function getHeader(headers = {}, name) {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

function parseRateLimitHeaders(headers = {}) {
  const rawRemaining = getHeader(headers, 'x-ratelimit-remaining');
  const rawReset = getHeader(headers, 'x-ratelimit-reset');
  const remaining = rawRemaining !== undefined ? Number(rawRemaining) : null;
  const resetEpochSec = rawReset !== undefined ? Number(rawReset) : null;
  const resetAt = Number.isFinite(resetEpochSec) ? new Date(resetEpochSec * 1000) : null;

  return {
    remaining: Number.isFinite(remaining) ? remaining : null,
    resetAt
  };
}

async function recordQuotaSample(tokenType, headers, quotaRecorder) {
  const { remaining, resetAt } = parseRateLimitHeaders(headers);
  if (remaining === null) return null;

  const sample = { tokenType, remaining, resetAt, sampledAt: new Date() };
  try {
    if (typeof quotaRecorder === 'function') {
      await quotaRecorder(sample);
    } else if (ApiQuota?.db?.readyState === 1) {
      await ApiQuota.create(sample);
    }
  } catch {
    // Quota logging must never break user generation/preview flows
  }
  return sample;
}

function buildRateLimitError(headers = {}) {
  const { resetAt } = parseRateLimitHeaders(headers);
  const diffMs = resetAt ? resetAt.getTime() - Date.now() : 60 * 60_000;
  const minutes = Math.max(1, Math.ceil(diffMs / 60_000));
  return new ApiError(
    429,
    'GITHUB_RATE_LIMITED',
    `GitHub API rate limit exceeded. Try again in ${minutes} min.`,
    {
      resetAt: resetAt ? resetAt.toISOString() : null,
      minutesRemaining: minutes
    }
  );
}

function buildUserNotFoundMessage(username) {
  const raw = String(username || '').trim();
  const normalized = raw.toLowerCase();
  if (raw && raw !== normalized) {
    return `No GitHub user '${raw}'. Did you mean '${normalized}'?`;
  }
  return `No GitHub user '${raw || username}'`;
}

/**
 * Single "only door" wrapper for every GitHub REST/GraphQL call.
 * Handles If-None-Match ETags (304 Not Modified), call/cacheHit counters,
 * ApiQuota logging, and 404/403 rate-limit error normalization.
 */
export async function githubRequest({
  etag,
  tokenType = 'APP',
  tracker,
  quotaRecorder,
  notFoundMessage,
  execute
}) {
  const headers = {
    Accept: 'application/vnd.github+json'
  };
  if (etag) {
    headers['If-None-Match'] = etag;
  }

  try {
    const response = await execute(headers);
    const resHeaders = response?.headers || {};
    await recordQuotaSample(tokenType, resHeaders, quotaRecorder);

    if (response?.status === 304) {
      if (tracker) tracker.cacheHits += 1;
      return {
        data: null,
        etag: getHeader(resHeaders, 'etag') || etag || null,
        notModified: true,
        headers: resHeaders
      };
    }

    if (tracker) tracker.githubCalls += 1;
    return {
      data: response?.data ?? response,
      etag: getHeader(resHeaders, 'etag') || null,
      notModified: false,
      headers: resHeaders
    };
  } catch (err) {
    const status = err?.status || err?.response?.status;
    const resHeaders = err?.response?.headers || {};

    if (status === 304) {
      if (tracker) tracker.cacheHits += 1;
      return {
        data: null,
        etag: getHeader(resHeaders, 'etag') || etag || null,
        notModified: true,
        headers: resHeaders
      };
    }

    await recordQuotaSample(tokenType, resHeaders, quotaRecorder);

    if (status === 404) {
      throw new ApiError(404, 'GITHUB_USER_NOT_FOUND', notFoundMessage || 'GitHub resource not found');
    }

    const remaining = getHeader(resHeaders, 'x-ratelimit-remaining');
    const isRateLimited =
      status === 429 ||
      (status === 403 && (remaining === '0' || /rate limit/i.test(err?.message || '')));

    if (isRateLimited) {
      throw buildRateLimitError(resHeaders);
    }

    if (status === 403) {
      throw new ApiError(403, 'GITHUB_FORBIDDEN', err?.message || 'GitHub API access forbidden');
    }

    if (status === 401) {
      throw new ApiError(401, 'GITHUB_UNAUTHORIZED', 'GitHub token is invalid or expired');
    }

    throw new ApiError(502, 'GITHUB_API_ERROR', err?.message || 'Failed to communicate with GitHub API');
  }
}

export async function getProfile(username, options = {}) {
  const { octokit, tokenType } = getClientAndMeta(options);
  return githubRequest({
    etag: options.etag,
    tokenType,
    tracker: options.tracker,
    quotaRecorder: options.quotaRecorder,
    notFoundMessage: buildUserNotFoundMessage(username),
    execute: (headers) =>
      octokit.rest.users.getByUsername({
        username,
        headers
      })
  });
}

export async function listRepos(username, options = {}) {
  const { octokit, tokenType } = getClientAndMeta(options);
  const perPage = 100;
  const maxRepos = options.maxRepos || MAX_REPOS_TO_FETCH;
  const maxPages = Math.max(1, Math.ceil(maxRepos / perPage));

  const firstPage = await githubRequest({
    etag: options.etag,
    tokenType,
    tracker: options.tracker,
    quotaRecorder: options.quotaRecorder,
    notFoundMessage: buildUserNotFoundMessage(username),
    execute: (headers) =>
      octokit.rest.repos.listForUser({
        username,
        type: 'owner',
        sort: 'updated',
        direction: 'desc',
        per_page: perPage,
        page: 1,
        headers
      })
  });

  if (firstPage.notModified) {
    return { data: null, etag: firstPage.etag, notModified: true };
  }

  const allRepos = Array.isArray(firstPage.data) ? [...firstPage.data] : [];
  let currentPage = 1;

  while (
    Array.isArray(firstPage.data) &&
    firstPage.data.length === perPage &&
    allRepos.length < maxRepos &&
    currentPage < maxPages
  ) {
    currentPage += 1;
    const nextPage = await githubRequest({
      tokenType,
      tracker: options.tracker,
      quotaRecorder: options.quotaRecorder,
      execute: (headers) =>
        octokit.rest.repos.listForUser({
          username,
          type: 'owner',
          sort: 'updated',
          direction: 'desc',
          per_page: perPage,
          page: currentPage,
          headers
        })
    });

    const pageItems = Array.isArray(nextPage.data) ? nextPage.data : [];
    allRepos.push(...pageItems);
    if (pageItems.length < perPage) break;
  }

  return {
    data: allRepos.slice(0, maxRepos),
    etag: firstPage.etag,
    notModified: false
  };
}

export async function getReadme(owner, repo, options = {}) {
  const { octokit, tokenType } = getClientAndMeta(options);
  const maxChars = options.maxChars || MAX_README_CHARS;

  try {
    const result = await githubRequest({
      etag: options.etag,
      tokenType,
      tracker: options.tracker,
      quotaRecorder: options.quotaRecorder,
      execute: (headers) =>
        octokit.rest.repos.getReadme({
          owner,
          repo,
          headers
        })
    });

    if (result.notModified) {
      return { data: null, etag: result.etag, notModified: true };
    }

    const encoded = result.data?.content || '';
    const encoding = result.data?.encoding || 'base64';
    const rawText = encoded ? Buffer.from(encoded, encoding).toString('utf8') : '';
    const cleaned = cleanReadmeExcerpt(rawText, maxChars);

    return {
      data: cleaned,
      etag: result.etag,
      notModified: false
    };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { data: '', etag: null, notModified: false };
    }
    throw err;
  }
}

/**
 * Fetch 1-year contribution calendar via GitHub GraphQL API (requires a token).
 * Gracefully returns null if no token is configured or GraphQL fails.
 */
export async function fetchContributionsGraphQL(username, options = {}) {
  const { octokit, token, tokenType } = getClientAndMeta(options);
  if (!token || typeof octokit.graphql !== 'function') {
    return null;
  }

  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                color
              }
            }
          }
        }
      }
    }
  `;

  try {
    if (options.tracker) options.tracker.githubCalls += 1;
    const data = await octokit.graphql(query, { login: username });
    const calendar = data?.user?.contributionsCollection?.contributionCalendar;
    if (!calendar) return null;
    if (options.quotaRecorder) {
      await options.quotaRecorder({ tokenType, remaining: null, sampledAt: new Date() }).catch(() => {});
    }
    return {
      totalContributions: calendar.totalContributions || 0,
      weeks: Array.isArray(calendar.weeks) ? calendar.weeks : []
    };
  } catch {
    return null;
  }
}

function getClientAndMeta(options = {}) {
  const { token, tokenType } = resolveGithubAuth(options);
  if (options.octokit) {
    return { octokit: options.octokit, token, tokenType };
  }
  return {
    octokit: createOctokitClient(token),
    token,
    tokenType
  };
}

/**
 * Aggregate language bytes across non-fork repositories, returning top 6 + "Other".
 * Uses explicit byte maps when present, otherwise weights primary language by repo size (in bytes).
 */
export function aggregateLanguages(repos = [], { topN = 6 } = {}) {
  const totals = new Map();

  for (const repo of Array.isArray(repos) ? repos : []) {
    if (!repo || repo.fork || repo.isFork) continue;

    if (repo.languages && typeof repo.languages === 'object' && !Array.isArray(repo.languages)) {
      for (const [lang, bytes] of Object.entries(repo.languages)) {
        const val = Number(bytes) || 0;
        if (lang && val > 0) {
          totals.set(lang, (totals.get(lang) || 0) + val);
        }
      }
    } else if (repo.language) {
      const estimatedBytes = Math.max(1024, (Number(repo.size) || 1) * 1024);
      totals.set(repo.language, (totals.get(repo.language) || 0) + estimatedBytes);
    }
  }

  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const result = {};
  let otherBytes = 0;

  sorted.forEach(([lang, bytes], index) => {
    if (index < topN) {
      result[lang] = bytes;
    } else {
      otherBytes += bytes;
    }
  });

  if (otherBytes > 0) {
    result.Other = otherBytes;
  }

  return result;
}

export function normalizeProfileForSnapshot(rawProfile = {}) {
  return {
    id: rawProfile.id,
    login: rawProfile.login,
    name: rawProfile.name || rawProfile.login || '',
    bio: rawProfile.bio || '',
    avatarUrl: rawProfile.avatar_url || rawProfile.avatarUrl || '',
    avatar_url: rawProfile.avatar_url || rawProfile.avatarUrl || '',
    htmlUrl: rawProfile.html_url || rawProfile.htmlUrl || '',
    html_url: rawProfile.html_url || rawProfile.htmlUrl || '',
    company: rawProfile.company || '',
    location: rawProfile.location || '',
    blog: rawProfile.blog || '',
    email: rawProfile.email || '',
    followers: Number(rawProfile.followers) || 0,
    following: Number(rawProfile.following) || 0,
    publicRepos: Number(rawProfile.public_repos ?? rawProfile.publicRepos) || 0,
    public_repos: Number(rawProfile.public_repos ?? rawProfile.publicRepos) || 0
  };
}

export function normalizeRepoForSnapshot(rawRepo = {}, readmeExcerpt = '', etag = null) {
  return {
    id: String(rawRepo.id),
    name: rawRepo.name,
    description: rawRepo.description || '',
    homepage: rawRepo.homepage || '',
    html_url: rawRepo.html_url || rawRepo.repoUrl || '',
    repoUrl: rawRepo.html_url || rawRepo.repoUrl || '',
    stars: Number(rawRepo.stargazers_count ?? rawRepo.stars ?? 0),
    stargazers_count: Number(rawRepo.stargazers_count ?? rawRepo.stars ?? 0),
    forks: Number(rawRepo.forks_count ?? rawRepo.forks ?? 0),
    size: Number(rawRepo.size ?? 0),
    language: rawRepo.language || '',
    topics: Array.isArray(rawRepo.topics) ? rawRepo.topics : [],
    isFork: Boolean(rawRepo.fork || rawRepo.isFork),
    fork: Boolean(rawRepo.fork || rawRepo.isFork),
    archived: Boolean(rawRepo.archived),
    pushedAt: rawRepo.pushed_at || rawRepo.pushedAt || null,
    pushed_at: rawRepo.pushed_at || rawRepo.pushedAt || null,
    readmeExcerpt: readmeExcerpt || '',
    etag: etag || null
  };
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;

  async function runNext() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runNext());
  await Promise.all(workers);
  return results;
}

/**
 * Fetch and cache a full GitHub Snapshot for `username`.
 * - Within TTL (and not forceRefresh), serves directly from MongoDB with ZERO GitHub API calls.
 * - On forceRefresh (Sync) or expired TTL, sends conditional If-None-Match ETags.
 * - Fetches READMEs ONLY for the top ~12 candidate repos by pre-score.
 * - On 403/429 rate-limit, returns stale cached snapshot if available with warning metadata.
 */
export async function fetchGithubSnapshotData(rawUsername, options = {}) {
  const username = String(rawUsername || '').trim().toLowerCase();
  if (!username || !/^[a-z0-9-]{1,39}$/i.test(username)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Valid GitHub username is required');
  }

  const tracker = options.tracker || { githubCalls: 0, cacheHits: 0 };
  const snapshotModel = options.SnapshotModel || Snapshot;
  const forceRefresh = Boolean(options.forceRefresh);
  const ttlHours = Number(options.ttlHours ?? process.env.SNAPSHOT_TTL_HOURS ?? 24);

  const existingSnapshot = await snapshotModel.findOne({ githubUsername: username }).lean();
  const isFresh =
    existingSnapshot &&
    existingSnapshot.expiresAt &&
    new Date(existingSnapshot.expiresAt).getTime() > Date.now();

  if (isFresh && !forceRefresh) {
    tracker.cacheHits += 1;
    return {
      snapshot: existingSnapshot,
      cacheHit: true,
      staleFallback: false,
      githubCalls: tracker.githubCalls,
      cacheHits: tracker.cacheHits
    };
  }

  const storedEtags = existingSnapshot?.etags || {};
  const existingReadmesByRepoId = new Map(
    (existingSnapshot?.repos || []).map((r) => [String(r.id), { readmeExcerpt: r.readmeExcerpt || '', etag: r.etag || null }])
  );

  try {
    if (options.onProgress) {
      options.onProgress({ step: 'FETCH_PROFILE', status: 'running' });
    }
    const profileStart = Date.now();
    const profileRes = await getProfile(rawUsername.trim(), {
      ...options,
      etag: storedEtags.profile,
      tracker
    });
    const profile = profileRes.notModified && existingSnapshot?.profile
      ? existingSnapshot.profile
      : normalizeProfileForSnapshot(profileRes.data);

    if (options.onProgress) {
      options.onProgress({
        step: 'FETCH_PROFILE',
        status: 'done',
        ms: Date.now() - profileStart,
        notModified: profileRes.notModified
      });
    }

    if (options.onProgress) {
      options.onProgress({ step: 'FETCH_REPOS', status: 'running' });
    }
    const reposStart = Date.now();
    const reposRes = await listRepos(profile.login || username, {
      ...options,
      etag: storedEtags.repos,
      tracker
    });
    const rawRepos = reposRes.notModified && Array.isArray(existingSnapshot?.repos)
      ? existingSnapshot.repos
      : reposRes.data || [];

    if (options.onProgress) {
      options.onProgress({
        step: 'FETCH_REPOS',
        status: 'done',
        count: rawRepos.length,
        apiCalls: tracker.githubCalls,
        ms: Date.now() - reposStart
      });
    }

    // Pre-score eligible repos (cap 300 most recent) and pick top 12 for README fetching
    const eligible = rawRepos.filter((r) => !isRepoExcluded(r));
    const sortedRecent = [...eligible]
      .sort((a, b) => new Date(b.pushed_at || b.pushedAt || 0) - new Date(a.pushed_at || a.pushedAt || 0))
      .slice(0, MAX_REPOS_TO_SCORE);

    const preScored = sortedRecent
      .map((r) => ({ repo: r, preScore: scoreRepository({ ...r, readmeExcerpt: '' }) }))
      .sort((a, b) => b.preScore - a.preScore);

    const readmeCandidates = preScored.slice(0, TOP_README_CANDIDATES).map((item) => item.repo);
    const readmeById = new Map();
    const nextEtags = {
      ...storedEtags,
      profile: profileRes.etag || storedEtags.profile || null,
      repos: reposRes.etag || storedEtags.repos || null
    };

    if (readmeCandidates.length > 0) {
      if (options.onProgress) {
        options.onProgress({
          step: 'FETCH_READMES',
          status: 'running',
          total: readmeCandidates.length
        });
      }
      const readmeStart = Date.now();
      await mapWithConcurrency(readmeCandidates, README_CONCURRENCY, async (repo) => {
        const repoId = String(repo.id);
        const etagKey = `readme:${repo.name}`;
        const prev = existingReadmesByRepoId.get(repoId);
        const readmeRes = await getReadme(profile.login || username, repo.name, {
          ...options,
          etag: storedEtags[etagKey] || prev?.etag,
          tracker
        });

        const text = readmeRes.notModified ? (prev?.readmeExcerpt || '') : (readmeRes.data || '');
        if (readmeRes.etag) {
          nextEtags[etagKey] = readmeRes.etag;
        }
        readmeById.set(repoId, { text, etag: readmeRes.etag || prev?.etag || null });
      });

      if (options.onProgress) {
        options.onProgress({
          step: 'FETCH_READMES',
          status: 'done',
          count: readmeCandidates.length,
          ms: Date.now() - readmeStart
        });
      }
    }

    const normalizedRepos = rawRepos.map((repo) => {
      const repoId = String(repo.id);
      const readmeInfo = readmeById.get(repoId) || existingReadmesByRepoId.get(repoId);
      return normalizeRepoForSnapshot(
        repo,
        readmeInfo?.text ?? readmeInfo?.readmeExcerpt ?? '',
        readmeInfo?.etag ?? repo.etag ?? null
      );
    });

    const languages = aggregateLanguages(normalizedRepos, { topN: 6 });
    const contributions = await fetchContributionsGraphQL(profile.login || username, {
      ...options,
      tracker
    });

    const now = new Date();
    const snapshotPayload = {
      githubUsername: (profile.login || username).toLowerCase(),
      profile,
      repos: normalizedRepos,
      languages,
      contributions: contributions ?? existingSnapshot?.contributions ?? null,
      etags: nextEtags,
      fetchedAt: now,
      expiresAt: new Date(now.getTime() + ttlHours * 3600_000)
    };

    const savedSnapshot = await snapshotModel.findOneAndUpdate(
      { githubUsername: snapshotPayload.githubUsername },
      { $set: snapshotPayload },
      { upsert: true, new: true, lean: true }
    );

    return {
      snapshot: savedSnapshot || snapshotPayload,
      cacheHit: false,
      staleFallback: false,
      githubCalls: tracker.githubCalls,
      cacheHits: tracker.cacheHits
    };
  } catch (err) {
    if (err instanceof ApiError && err.status === 429 && existingSnapshot) {
      tracker.cacheHits += 1;
      return {
        snapshot: existingSnapshot,
        cacheHit: true,
        staleFallback: true,
        rateLimitMessage: err.message,
        githubCalls: tracker.githubCalls,
        cacheHits: tracker.cacheHits
      };
    }
    throw err;
  }
}

/**
 * Backward-compatible helpers kept for existing callers/routes.
 */
export async function fetchGithubProfile(username, options = {}) {
  const res = await getProfile(username, options);
  return res.data;
}

export async function fetchGithubRepos(username, options = {}) {
  const res = await listRepos(username, options);
  return (res.data || []).filter((repo) => !isRepoExcluded(repo));
}
