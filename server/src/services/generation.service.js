import { EventEmitter } from 'node:events';
import Generation from '../models/Generation.js';
import Portfolio from '../models/Portfolio.js';
import User from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { describeProject, generateBio } from './ai.service.js';
import { fetchGithubSnapshotData } from './github.service.js';
import { isRepoExcluded, pickFeaturedRepositories, scoreRepository } from './portfolio-score.service.js';

const SLUG_REGEX = /^[a-z0-9-]{3,30}$/;

/**
 * In-memory SSE event hub keyed by generation jobId.
 * Buffers emitted events so late-connecting SSE clients replay history cleanly.
 */
const activeJobs = new Map();

function createJobBus(jobId) {
  const bus = {
    emitter: new EventEmitter(),
    events: [],
    done: false
  };
  activeJobs.set(String(jobId), bus);
  return bus;
}

function emitJobEvent(jobId, event, data) {
  const bus = activeJobs.get(String(jobId));
  if (!bus) return;
  const entry = { event, data };
  bus.events.push(entry);
  if (event === 'complete' || event === 'error') {
    bus.done = true;
    setTimeout(() => {
      activeJobs.delete(String(jobId));
    }, 5 * 60_000).unref?.();
  }
  bus.emitter.emit('sse', entry);
}

export function getJobBus(jobId) {
  return activeJobs.get(String(jobId)) || null;
}

function sanitizeSlugCandidate(raw, fallbackSuffix = '') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  if (SLUG_REGEX.test(cleaned)) return cleaned;
  const padded = `${cleaned || 'user'}-${fallbackSuffix || 'dev'}`.slice(0, 30).replace(/-+$/g, '');
  return SLUG_REGEX.test(padded) ? padded : `user-${Date.now().toString().slice(-6)}`;
}

async function resolveAvailableSlug(preferred, ownerId, PortfolioModel) {
  const base = sanitizeSlugCandidate(preferred, String(ownerId).slice(-6));
  const candidates = [
    base,
    sanitizeSlugCandidate(`${base}-dev`),
    sanitizeSlugCandidate(`${base}-io`),
    sanitizeSlugCandidate(`${base}-${String(ownerId).slice(-4)}`)
  ];

  for (const candidate of candidates) {
    const taken = await PortfolioModel.findOne({ slug: candidate, ownerId: { $ne: ownerId } }).lean();
    if (!taken) return candidate;
  }
  return sanitizeSlugCandidate(`u-${String(ownerId).slice(-8)}`);
}

function buildScoreMap(repos = []) {
  const eligible = repos.filter((r) => !isRepoExcluded(r));
  const map = new Map();
  for (const r of eligible) {
    map.set(String(r.id), scoreRepository(r));
  }
  return map;
}

/**
 * Build merged project entries + AI descriptions + bio from a cached/fetched Snapshot.
 * Shared by both saved Generation pipeline and unsaved Visitor Preview.
 */
export async function buildPortfolioFromSnapshot(snapshot, existingPortfolio = null, options = {}) {
  const profile = snapshot.profile || {};
  const repos = Array.isArray(snapshot.repos) ? snapshot.repos : [];
  const scoreMap = buildScoreMap(repos);
  const featured = pickFeaturedRepositories(repos, 6);
  const featuredIds = new Set(featured.map((f) => String(f.repo.id)));

  const existingProjects = Array.isArray(existingPortfolio?.projects) ? existingPortfolio.projects : [];
  const existingByRepoId = new Map();
  for (const proj of existingProjects) {
    if (proj?.repoId != null) {
      existingByRepoId.set(String(proj.repoId), proj);
    }
  }

  const orderedCandidates = [
    ...featured.map((item) => ({ repo: item.repo, score: item.score, featured: true })),
    ...repos
      .filter((r) => !isRepoExcluded(r) && !featuredIds.has(String(r.id)))
      .sort((a, b) => (scoreMap.get(String(b.id)) ?? 0) - (scoreMap.get(String(a.id)) ?? 0))
      .slice(0, 24)
      .map((r) => ({ repo: r, score: scoreMap.get(String(r.id)) ?? 0, featured: false }))
  ];

  let aiPending = false;
  const totalFeatured = featured.length;
  const generatedProjects = [];

  for (let i = 0; i < orderedCandidates.length; i += 1) {
    const { repo, score, featured: isFeatured } = orderedCandidates[i];
    const repoKey = String(repo.id);
    const prev = existingByRepoId.get(repoKey);

    let descResult;
    if (isFeatured) {
      if (options.onAiProgress) {
        options.onAiProgress({ done: i, total: totalFeatured });
      }
      descResult = await describeProject(repo, {
        ...options.aiOptions,
        existingProject: prev
      });
      if (descResult.source === 'fallback') {
        aiPending = true;
      }
      if (options.onAiProgress) {
        options.onAiProgress({ done: i + 1, total: totalFeatured });
      }
    } else if (prev?.description?.isEdited) {
      descResult = {
        description: prev.description.value,
        tags: prev.tags?.length ? prev.tags : [repo.language].filter(Boolean),
        preserved: true
      };
    } else {
      descResult = {
        description: prev?.description?.value || repo.description || `${repo.name} repository on GitHub.`,
        tags: prev?.tags?.length ? prev.tags : [...new Set([repo.language, ...(repo.topics || [])].filter(Boolean))].slice(0, 5),
        preserved: false
      };
    }

    generatedProjects.push({
      ...(prev?._id ? { _id: prev._id } : {}),
      repoId: repoKey,
      title: prev?.title || repo.name,
      description: {
        value: descResult.description,
        isEdited: Boolean(prev?.description?.isEdited)
      },
      tags: descResult.tags || [],
      liveUrl: prev?.liveUrl || repo.homepage || '',
      repoUrl: prev?.repoUrl || repo.html_url || repo.repoUrl || '',
      image: prev?.image || '',
      visible: prev?.visible !== undefined ? prev.visible : isFeatured,
      order: prev?.order !== undefined ? prev.order : i,
      score: Math.round(score),
      stars: Number(repo.stars ?? repo.stargazers_count ?? 0),
      language: repo.language || '',
      isMissing: false
    });
  }

  const customProjects = existingProjects
    .filter((p) => p?.repoId == null)
    .map((p) => (p.toObject ? p.toObject() : p));

  const bioResult = await generateBio(
    profile,
    generatedProjects.filter((p) => p.visible),
    {
      ...options.aiOptions,
      existingBio: existingPortfolio?.bio,
      existingHeadline: existingPortfolio?.headline
    }
  );
  if (bioResult.source === 'fallback') {
    aiPending = true;
  }

  const headline = existingPortfolio?.headline?.isEdited
    ? existingPortfolio.headline
    : { value: bioResult.headline || 'Software Developer', isEdited: false };

  const bio = existingPortfolio?.bio?.isEdited
    ? existingPortfolio.bio
    : { value: bioResult.bio, isEdited: false };

  return {
    profile: {
      name: profile.name || profile.login || snapshot.githubUsername,
      avatarUrl: profile.avatarUrl || profile.avatar_url || '',
      location: profile.location || '',
      blog: profile.blog || '',
      githubUsername: (profile.login || snapshot.githubUsername || '').toLowerCase()
    },
    headline,
    bio,
    languages: snapshot.languages || {},
    contributions: snapshot.contributions || null,
    projects: [...generatedProjects, ...customProjects],
    featuredCount: totalFeatured,
    emptyRepos: repos.length === 0,
    aiPending
  };
}

/**
 * Unsaved preview generation for any GitHub username (rate-limited by IP on route).
 */
export async function generatePreviewPortfolio(rawUsername, options = {}) {
  const tracker = { githubCalls: 0, cacheHits: 0 };
  const snapshotResult = await fetchGithubSnapshotData(rawUsername, {
    ...options,
    tracker
  });

  const built = await buildPortfolioFromSnapshot(snapshotResult.snapshot, null, {
    aiOptions: options.aiOptions
  });

  return {
    slug: snapshotResult.snapshot.githubUsername,
    status: 'PREVIEW',
    ...built,
    templateId: 'minimal',
    theme: { accent: '#4F46E5', mode: 'dark', fontPair: 'sans' },
    meta: {
      githubCalls: snapshotResult.githubCalls,
      cacheHits: snapshotResult.cacheHits,
      cacheHit: snapshotResult.cacheHit,
      staleFallback: snapshotResult.staleFallback,
      rateLimitMessage: snapshotResult.rateLimitMessage || null,
      fetchedAt: snapshotResult.snapshot.fetchedAt
    }
  };
}

/**
 * Start an asynchronous generation job for an authenticated Creator and return its jobId.
 */
export async function startGenerationJob({ userId, username }, options = {}) {
  const cleanUsername = String(username || '').trim().toLowerCase();
  if (!cleanUsername || !/^[a-z0-9-]{1,39}$/i.test(cleanUsername)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Valid GitHub username is required');
  }

  const GenerationModel = options.GenerationModel || Generation;
  const PortfolioModel = options.PortfolioModel || Portfolio;
  const UserModel = options.UserModel || User;

  const existingRunning = await GenerationModel.findOne({ userId, status: 'RUNNING' }).lean();
  if (existingRunning) {
    throw new ApiError(409, 'GENERATION_IN_PROGRESS', 'A portfolio generation is already running for your account');
  }

  const user = await UserModel.findById(userId).select('+githubToken').lean();
  let portfolio = await PortfolioModel.findOne({ ownerId: userId });

  if (portfolio?.status === 'TAKEN_DOWN') {
    throw new ApiError(403, 'PORTFOLIO_TAKEN_DOWN', 'This portfolio was taken down by an administrator');
  }

  const previousStatus = portfolio?.status || 'DRAFT';
  if (!portfolio) {
    const slug = await resolveAvailableSlug(cleanUsername, userId, PortfolioModel);
    portfolio = await PortfolioModel.create({
      ownerId: userId,
      slug,
      status: 'GENERATING',
      profile: { githubUsername: cleanUsername }
    });
  } else {
    portfolio.status = 'GENERATING';
    await portfolio.save();
  }

  const generation = await GenerationModel.create({
    userId,
    username: cleanUsername,
    status: 'RUNNING',
    steps: [],
    portfolioId: portfolio._id,
    startedAt: new Date()
  });

  const jobId = String(generation._id);
  createJobBus(jobId);

  const runPromise = runGenerationPipeline({
    jobId,
    generation,
    portfolio,
    previousStatus,
    user,
    rawUsername: username.trim(),
    options
  });

  if (options.awaitCompletion) {
    await runPromise;
  } else {
    runPromise.catch(() => {});
  }

  return {
    jobId,
    portfolioId: String(portfolio._id),
    username: cleanUsername,
    status: 'RUNNING'
  };
}

async function runGenerationPipeline({
  jobId,
  generation,
  portfolio,
  previousStatus,
  user,
  rawUsername,
  options = {}
}) {
  const tracker = { githubCalls: 0, cacheHits: 0 };
  const stepsLog = [];

  const recordStep = (payload) => {
    emitJobEvent(jobId, 'step', payload);
    if (payload.status === 'done' || payload.status === 'failed') {
      stepsLog.push({
        step: payload.step,
        status: payload.status,
        ms: payload.ms,
        error: payload.error
      });
    }
  };

  try {
    const snapshotResult = await fetchGithubSnapshotData(rawUsername, {
      ...options,
      user,
      tracker,
      onProgress: recordStep
    });

    if (snapshotResult.cacheHit) {
      recordStep({ step: 'FETCH_PROFILE', status: 'done', ms: 0, cacheHit: true });
      recordStep({
        step: 'FETCH_REPOS',
        status: 'done',
        count: snapshotResult.snapshot.repos?.length || 0,
        apiCalls: 0,
        cacheHit: true
      });
    }

    const scoreStart = Date.now();
    const built = await buildPortfolioFromSnapshot(snapshotResult.snapshot, portfolio, {
      aiOptions: options.aiOptions,
      onAiProgress: ({ done, total }) => {
        emitJobEvent(jobId, 'step', {
          step: 'AI_DESCRIBE',
          status: done >= total ? 'done' : 'running',
          done,
          total
        });
      }
    });
    recordStep({ step: 'SCORE_REPOS', status: 'done', featured: built.featuredCount, ms: Date.now() - scoreStart });
    stepsLog.push({ step: 'AI_DESCRIBE', status: 'done' });

    const buildStart = Date.now();
    portfolio.profile = built.profile;
    portfolio.headline = built.headline;
    portfolio.bio = built.bio;
    portfolio.languages = built.languages;
    portfolio.projects = built.projects;
    portfolio.snapshotId = snapshotResult.snapshot._id;
    portfolio.lastSyncedAt = new Date();
    portfolio.status = previousStatus === 'PUBLISHED' ? 'PUBLISHED' : 'READY';
    await portfolio.save();

    recordStep({ step: 'BUILD_PORTFOLIO', status: 'done', ms: Date.now() - buildStart });

    generation.status = 'COMPLETED';
    generation.steps = stepsLog;
    generation.githubCalls = snapshotResult.githubCalls;
    generation.cacheHits = snapshotResult.cacheHits;
    generation.portfolioId = portfolio._id;
    generation.finishedAt = new Date();
    await generation.save();

    emitJobEvent(jobId, 'complete', {
      portfolioId: String(portfolio._id),
      slug: portfolio.slug,
      featured: built.featuredCount,
      emptyRepos: built.emptyRepos,
      aiPending: built.aiPending,
      githubCalls: snapshotResult.githubCalls,
      cacheHits: snapshotResult.cacheHits,
      staleFallback: snapshotResult.staleFallback
    });
  } catch (err) {
    const code = err?.code || 'GENERATION_FAILED';
    const message = err?.message || 'Portfolio generation failed';

    portfolio.status = previousStatus === 'PUBLISHED' ? 'PUBLISHED' : 'FAILED';
    await portfolio.save().catch(() => {});

    generation.status = 'FAILED';
    generation.steps = [...stepsLog, { step: 'FAILED', status: 'failed', error: message }];
    generation.githubCalls = tracker.githubCalls;
    generation.cacheHits = tracker.cacheHits;
    generation.error = message;
    generation.finishedAt = new Date();
    await generation.save().catch(() => {});

    emitJobEvent(jobId, 'error', { code, message });
  }
}
