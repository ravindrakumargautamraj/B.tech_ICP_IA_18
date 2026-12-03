import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReadmeQuality,
  computeRecencyFactor,
  isRepoExcluded,
  pickFeaturedRepositories,
  scoreRepository
} from '../src/services/portfolio-score.service.js';

const FIXED_NOW = new Date('2026-06-01T00:00:00.000Z').getTime();

function daysAgoIso(days) {
  return new Date(FIXED_NOW - days * 86400000).toISOString();
}

describe('portfolio-score.service', () => {
  it('excludes forks, archived repos, and empty (size === 0) repos', () => {
    const forkRest = { name: 'forked', fork: true, size: 100, stargazers_count: 500 };
    const forkSnapshot = { name: 'forked-snap', isFork: true, size: 100, stars: 500 };
    const archivedRepo = { name: 'old', archived: true, size: 100, stargazers_count: 200 };
    const emptyRepo = { name: 'empty', fork: false, archived: false, size: 0, stargazers_count: 50 };

    assert.equal(isRepoExcluded(forkRest), true);
    assert.equal(isRepoExcluded(forkSnapshot), true);
    assert.equal(isRepoExcluded(archivedRepo), true);
    assert.equal(isRepoExcluded(emptyRepo), true);

    assert.equal(scoreRepository(forkRest, { now: FIXED_NOW }), -1);
    assert.equal(scoreRepository(forkSnapshot, { now: FIXED_NOW }), -1);
    assert.equal(scoreRepository(archivedRepo, { now: FIXED_NOW }), -1);
    assert.equal(scoreRepository(emptyRepo, { now: FIXED_NOW }), -1);
  });

  it('implements star saturation at 100 stars and exact recency curve', () => {
    assert.equal(computeRecencyFactor(daysAgoIso(10), FIXED_NOW), 1);
    assert.equal(computeRecencyFactor(daysAgoIso(29), FIXED_NOW), 1);
    assert.equal(computeRecencyFactor(daysAgoIso(30), FIXED_NOW), 1);
    assert.equal(computeRecencyFactor(daysAgoIso(380), FIXED_NOW), 0.5);
    assert.equal(computeRecencyFactor(daysAgoIso(730), FIXED_NOW), 0);
    assert.equal(computeRecencyFactor(daysAgoIso(900), FIXED_NOW), 0);

    const repo100 = {
      name: 'stars-100',
      size: 50,
      stargazers_count: 100,
      pushed_at: daysAgoIso(10),
      topics: []
    };
    const repo5000 = {
      name: 'stars-5000',
      size: 50,
      stargazers_count: 5000,
      pushed_at: daysAgoIso(10),
      topics: []
    };

    const score100 = scoreRepository(repo100, { now: FIXED_NOW });
    const score5000 = scoreRepository(repo5000, { now: FIXED_NOW });
    assert.equal(score100, 55); // 30 (stars cap) + 25 (recency < 30d)
    assert.equal(score5000, 55);
  });

  it('scores readme quality from length, headings, images, and setup section', () => {
    assert.equal(computeReadmeQuality(''), 0);
    const richReadme = [
      '# Awesome App',
      '![Banner](https://example.com/banner.png)',
      '## Installation',
      'Run `npm install` and `npm start`.',
      'A'.repeat(1800)
    ].join('\n\n');

    assert.equal(computeReadmeQuality(richReadme), 1);
  });

  it('selects top 6 eligible repos and breaks score ties by most recent push', () => {
    const sampleRepos = [
      {
        name: 'excluded-fork',
        fork: true,
        size: 100,
        stargazers_count: 999,
        pushed_at: daysAgoIso(1),
        homepage: 'https://example.com',
        topics: ['react']
      },
      {
        name: 'excluded-archived',
        archived: true,
        size: 100,
        stargazers_count: 999,
        pushed_at: daysAgoIso(1)
      },
      {
        name: 'excluded-empty',
        size: 0,
        stargazers_count: 50,
        pushed_at: daysAgoIso(1)
      },
      {
        name: 'tie-older',
        size: 120,
        stargazers_count: 10,
        pushed_at: daysAgoIso(20),
        homepage: 'https://older.dev',
        topics: ['node']
      },
      {
        name: 'tie-newer',
        size: 120,
        stargazers_count: 10,
        pushed_at: daysAgoIso(5),
        homepage: 'https://newer.dev',
        topics: ['node']
      },
      {
        name: 'top-star-project',
        size: 300,
        stars: 150,
        pushedAt: daysAgoIso(12),
        homepage: 'https://top.dev',
        topics: ['typescript', 'nextjs'],
        readmeExcerpt: '# Top\n![img](a.png)\n## Setup\n' + 'x'.repeat(1800)
      },
      {
        name: 'mid-project-1',
        size: 40,
        stargazers_count: 15,
        pushed_at: daysAgoIso(90),
        topics: ['python']
      },
      {
        name: 'mid-project-2',
        size: 40,
        stargazers_count: 8,
        pushed_at: daysAgoIso(45),
        homepage: 'https://mid2.dev'
      },
      {
        name: 'low-project-1',
        size: 20,
        stargazers_count: 1,
        pushed_at: daysAgoIso(400)
      },
      {
        name: 'low-project-2',
        size: 20,
        stargazers_count: 0,
        pushed_at: daysAgoIso(800)
      }
    ];

    const featured = pickFeaturedRepositories(sampleRepos, 6, { now: FIXED_NOW });
    assert.equal(featured.length, 6);

    const names = featured.map((f) => f.repo.name);
    assert.equal(names[0], 'top-star-project');
    assert.equal(featured[0].score, 100);

    // tie-newer and tie-older both have < 30d recency (25) + 10 stars + homepage (15) + topics (10)
    // so exact score tie must put tie-newer before tie-older
    const newerIdx = names.indexOf('tie-newer');
    const olderIdx = names.indexOf('tie-older');
    assert.ok(newerIdx !== -1 && olderIdx !== -1);
    assert.ok(newerIdx < olderIdx);
    assert.equal(featured[newerIdx].score, featured[olderIdx].score);

    // Excluded repos must never appear
    assert.equal(names.includes('excluded-fork'), false);
    assert.equal(names.includes('excluded-archived'), false);
    assert.equal(names.includes('excluded-empty'), false);
    // 7th eligible repo should be dropped
    assert.equal(names.includes('low-project-2'), false);
  });

  it('returns fewer than 6 projects cleanly when fewer than 6 are eligible', () => {
    const repos = [
      { name: 'only-fork', fork: true, size: 10 },
      { name: 'valid-one', size: 25, stargazers_count: 5, pushed_at: daysAgoIso(10) },
      { name: 'valid-two', size: 15, stargazers_count: 2, pushed_at: daysAgoIso(100) },
      { name: 'only-empty', size: 0 }
    ];

    const featured = pickFeaturedRepositories(repos, 6, { now: FIXED_NOW });
    assert.equal(featured.length, 2);
    assert.deepEqual(
      featured.map((f) => f.repo.name),
      ['valid-one', 'valid-two']
    );
  });
});
