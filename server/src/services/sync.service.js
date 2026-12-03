import Portfolio from '../models/Portfolio.js';
import User from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { describeProject, generateBio } from './ai.service.js';
import { fetchGithubSnapshotData } from './github.service.js';
import { isRepoExcluded, pickFeaturedRepositories, scoreRepository } from './portfolio-score.service.js';

const SYNC_COOLDOWN_MS = 10 * 60_000;
const activeSyncLocks = new Set();

/**
 * Pure merge helper implementing PS01 sync rules:
 * - Preserves any field with `isEdited: true` (headline, bio, project.description).
 * - Marks deleted GitHub repos with `isMissing: true` instead of removing them.
 * - Adds new repos at the bottom as `visible: false` unless they score into the top 6.
 * - Preserves custom projects (`repoId: null`) untouched.
 */
export async function mergePortfolioWithSnapshot(portfolioDoc, snapshot, options = {}) {
  const profile = snapshot.profile || {};
  const snapshotRepos = Array.isArray(snapshot.repos) ? snapshot.repos : [];
  const snapshotById = new Map(snapshotRepos.map((r) => [String(r.id), r]));

  const existingProjects = (portfolioDoc.projects || []).map((p) => (p.toObject ? p.toObject() : { ...p }));
  const existingRepoIds = new Set();

  // Compute top-6 cutoff score across all eligible snapshot repos
  const topSix = pickFeaturedRepositories(snapshotRepos, 6);
  const topSixIds = new Set(topSix.map((item) => String(item.repo.id)));
  const topSixCutoff = topSix.length >= 6 ? topSix[5].score : 0;

  let updatedCount = 0;
  let missingCount = 0;
  let addedCount = 0;
  let preservedEdits = 0;

  const mergedProjects = [];

  for (const proj of existingProjects) {
    if (proj.repoId == null) {
      mergedProjects.push(proj);
      continue;
    }

    const repoKey = String(proj.repoId);
    existingRepoIds.add(repoKey);
    const freshRepo = snapshotById.get(repoKey);

    if (!freshRepo) {
      missingCount += 1;
      mergedProjects.push({
        ...proj,
        isMissing: true
      });
      continue;
    }

    const newScore = isRepoExcluded(freshRepo) ? 0 : Math.round(scoreRepository(freshRepo));
    const descriptionEdited = Boolean(proj.description?.isEdited);
    let nextDescription = proj.description || { value: '', isEdited: false };
    let nextTags = proj.tags || [];

    if (descriptionEdited) {
      preservedEdits += 1;
    } else if (freshRepo.description && !nextDescription.value) {
      nextDescription = { value: freshRepo.description, isEdited: false };
    }

    if (!descriptionEdited && nextTags.length === 0) {
      nextTags = [...new Set([freshRepo.language, ...(freshRepo.topics || [])].filter(Boolean))].slice(0, 5);
    }

    updatedCount += 1;
    mergedProjects.push({
      ...proj,
      stars: Number(freshRepo.stars ?? freshRepo.stargazers_count ?? proj.stars ?? 0),
      language: freshRepo.language || proj.language || '',
      score: newScore,
      liveUrl: proj.liveUrl || freshRepo.homepage || '',
      repoUrl: proj.repoUrl || freshRepo.html_url || freshRepo.repoUrl || '',
      description: nextDescription,
      tags: nextTags,
      isMissing: false
    });
  }

  // Handle newly discovered non-excluded repos from GitHub
  const newRepos = snapshotRepos.filter((r) => !existingRepoIds.has(String(r.id)) && !isRepoExcluded(r));
  let maxOrder = mergedProjects.reduce((max, p) => Math.max(max, Number(p.order ?? 0)), -1);

  for (const repo of newRepos) {
    const score = scoreRepository(repo);
    const qualifiesTopSix = topSixIds.has(String(repo.id)) || (topSix.length < 6 && score >= topSixCutoff);

    let descriptionText = repo.description || `${repo.name} repository on GitHub.`;
    let tags = [...new Set([repo.language, ...(repo.topics || [])].filter(Boolean))].slice(0, 5);

    if (qualifiesTopSix) {
      const aiRes = await describeProject(repo, options.aiOptions || {});
      descriptionText = aiRes.description;
      tags = aiRes.tags;
    }

    maxOrder += 1;
    addedCount += 1;
    mergedProjects.push({
      repoId: String(repo.id),
      title: repo.name,
      description: { value: descriptionText, isEdited: false },
      tags,
      liveUrl: repo.homepage || '',
      repoUrl: repo.html_url || repo.repoUrl || '',
      image: '',
      visible: qualifiesTopSix,
      order: maxOrder,
      score: Math.round(score),
      stars: Number(repo.stars ?? repo.stargazers_count ?? 0),
      language: repo.language || '',
      isMissing: false
    });
  }

  let nextHeadline = portfolioDoc.headline || { value: '', isEdited: false };
  if (nextHeadline.isEdited) {
    preservedEdits += 1;
  }

  let nextBio = portfolioDoc.bio || { value: '', isEdited: false };
  if (nextBio.isEdited) {
    preservedEdits += 1;
  } else if (!nextBio.value) {
    const bioRes = await generateBio(
      profile,
      mergedProjects.filter((p) => p.visible),
      options.aiOptions || {}
    );
    nextBio = { value: bioRes.bio, isEdited: false };
    if (!nextHeadline.isEdited && !nextHeadline.value && bioRes.headline) {
      nextHeadline = { value: bioRes.headline, isEdited: false };
    }
  }

  return {
    patch: {
      profile: {
        name: portfolioDoc.profile?.name || profile.name || profile.login || '',
        avatarUrl: profile.avatarUrl || profile.avatar_url || portfolioDoc.profile?.avatarUrl || '',
        location: portfolioDoc.profile?.location || profile.location || '',
        blog: portfolioDoc.profile?.blog || profile.blog || '',
        githubUsername: (profile.login || snapshot.githubUsername || portfolioDoc.profile?.githubUsername || '').toLowerCase()
      },
      headline: nextHeadline,
      bio: nextBio,
      languages: snapshot.languages || portfolioDoc.languages || {},
      projects: mergedProjects,
      snapshotId: snapshot._id,
      lastSyncedAt: options.now || new Date()
    },
    summary: {
      added: addedCount,
      updated: updatedCount,
      missing: missingCount,
      preservedEdits
    }
  };
}

/**
 * Sync an authenticated creator's portfolio with fresh GitHub data using ETags.
 * Enforces 10-minute cooldown (429) and single concurrent job lock per user (409 SYNC_IN_PROGRESS).
 */
export async function syncMyPortfolio(userId, options = {}) {
  const PortfolioModel = options.PortfolioModel || Portfolio;
  const UserModel = options.UserModel || User;
  const now = options.now || new Date();
  const lockKey = String(userId);

  if (activeSyncLocks.has(lockKey)) {
    throw new ApiError(409, 'SYNC_IN_PROGRESS', 'A sync is already in progress for your portfolio');
  }

  activeSyncLocks.add(lockKey);
  try {
    const portfolio = await PortfolioModel.findOne({ ownerId: userId });
    if (!portfolio) {
      throw new ApiError(404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    if (portfolio.status === 'TAKEN_DOWN') {
      throw new ApiError(403, 'PORTFOLIO_TAKEN_DOWN', 'This portfolio was taken down by an administrator');
    }

    const user = await UserModel.findById(userId).select('+githubToken').lean();
    const isAdmin = user?.role === 'ADMIN';

    if (!isAdmin && !options.skipCooldown && portfolio.lastSyncedAt) {
      const elapsed = now.getTime() - new Date(portfolio.lastSyncedAt).getTime();
      if (elapsed < SYNC_COOLDOWN_MS) {
        const waitMin = Math.max(1, Math.ceil((SYNC_COOLDOWN_MS - elapsed) / 60_000));
        throw new ApiError(
          429,
          'SYNC_COOLDOWN',
          `Portfolio was synced recently. Please wait ${waitMin} min before syncing again.`,
          { retryAfterSeconds: Math.ceil((SYNC_COOLDOWN_MS - elapsed) / 1000) }
        );
      }
    }

    const githubUsername = portfolio.profile?.githubUsername || user?.githubUsername;
    if (!githubUsername) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'No GitHub username is linked to this portfolio yet');
    }

    const snapshotResult = await fetchGithubSnapshotData(githubUsername, {
      ...options,
      user,
      forceRefresh: true
    });

    const { patch, summary } = await mergePortfolioWithSnapshot(portfolio, snapshotResult.snapshot, {
      aiOptions: options.aiOptions,
      now
    });

    portfolio.profile = patch.profile;
    portfolio.headline = patch.headline;
    portfolio.bio = patch.bio;
    portfolio.languages = patch.languages;
    portfolio.projects = patch.projects;
    portfolio.snapshotId = patch.snapshotId;
    portfolio.lastSyncedAt = patch.lastSyncedAt;
    await portfolio.save();

    return {
      portfolio,
      summary: {
        ...summary,
        githubCalls: snapshotResult.githubCalls,
        cacheHits: snapshotResult.cacheHits,
        staleFallback: snapshotResult.staleFallback
      }
    };
  } finally {
    activeSyncLocks.delete(lockKey);
  }
}

export function clearSyncLockForTest(userId) {
  activeSyncLocks.delete(String(userId));
}
