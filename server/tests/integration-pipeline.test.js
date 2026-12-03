import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pickFeaturedRepositories } from '../src/services/portfolio-score.service.js';
import { regeneratePortfolioCopy } from '../src/services/ai.service.js';
import { buildResumeHtml, generateResumePdf } from '../src/services/resume.service.js';

describe('Member 3 end-to-end service pipeline (fixtures)', () => {
  it('ranks repos -> generates AI/fallback copy preserving edits -> produces 1-page resume PDF & HTML', async () => {
    const fixedNow = new Date('2026-06-01T00:00:00.000Z').getTime();
    const profile = {
      name: 'Devika Joshi',
      login: 'devika-j',
      location: 'Bengaluru',
      email: 'devika@example.com',
      public_repos: 10
    };

    const rawRepos = [
      {
        id: 1,
        name: 'forked-lib',
        fork: true,
        size: 100,
        stargazers_count: 500,
        pushed_at: '2026-05-25T00:00:00.000Z'
      },
      {
        id: 2,
        name: 'empty-repo',
        size: 0,
        pushed_at: '2026-05-25T00:00:00.000Z'
      },
      {
        id: 3,
        name: 'cloud-notes',
        size: 240,
        stargazers_count: 42,
        pushed_at: '2026-05-20T00:00:00.000Z',
        homepage: 'https://cloudnotes.dev',
        html_url: 'https://github.com/devika-j/cloud-notes',
        language: 'TypeScript',
        topics: ['react', 'express'],
        readmeExcerpt: '# Cloud Notes\n![Preview](img.png)\n## Setup\n' + 'Notes sync engine. '.repeat(120)
      },
      {
        id: 4,
        name: 'cli-bench',
        size: 90,
        stargazers_count: 14,
        pushed_at: '2026-05-15T00:00:00.000Z',
        html_url: 'https://github.com/devika-j/cli-bench',
        language: 'Go',
        topics: ['cli', 'benchmark'],
        readmeExcerpt: '# CLI Bench\nFast HTTP benchmark CLI.'
      }
    ];

    const ranked = pickFeaturedRepositories(rawRepos, 6, { now: fixedNow });
    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].repo.name, 'cloud-notes');

    const existingPortfolio = {
      bio: { value: 'Manually refined developer summary for Devika.', isEdited: true },
      projects: [
        {
          repoId: '3',
          title: 'Cloud Notes',
          description: { value: 'Hand-edited summary of Cloud Notes.', isEdited: true },
          tags: ['TypeScript', 'React', 'Express'],
          liveUrl: 'https://cloudnotes.dev',
          repoUrl: 'https://github.com/devika-j/cloud-notes',
          visible: true,
          order: 1
        },
        {
          repoId: '4',
          title: 'CLI Bench',
          description: { value: 'Old description', isEdited: false },
          tags: ['Go'],
          repoUrl: 'https://github.com/devika-j/cli-bench',
          visible: false, // Hidden by user in editor
          order: 0
        }
      ]
    };

    const regenerated = await regeneratePortfolioCopy(
      {
        profile,
        repos: ranked.map((r) => r.repo),
        existingPortfolio
      },
      { apiKey: '' } // Exercise fallback path
    );

    assert.equal(regenerated.bio.value, 'Manually refined developer summary for Devika.');
    assert.equal(regenerated.projects[0].description.value, 'Hand-edited summary of Cloud Notes.');

    const finalPortfolio = {
      ...profile,
      slug: 'devika-j',
      headline: regenerated.headline,
      bio: regenerated.bio,
      projects: regenerated.projects
    };

    const html = buildResumeHtml(finalPortfolio);
    assert.ok(html.includes('Cloud Notes'));
    assert.equal(html.includes('CLI Bench'), false);

    const pdfBytes = await generateResumePdf(finalPortfolio);
    assert.ok(Buffer.isBuffer(pdfBytes));
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
    const pageCount = (pdfBytes.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
    assert.equal(pageCount, 1);
  });
});
