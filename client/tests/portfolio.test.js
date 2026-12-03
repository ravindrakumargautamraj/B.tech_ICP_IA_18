import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftFromGithubProfile,
  normalizePortfolio,
  reorderProject,
  serializePortfolioPatch
} from '../src/utils/portfolio.js';

test('normalizePortfolio sorts projects by order and validates template/theme', () => {
  const normalized = normalizePortfolio({
    templateId: 'unknown-tpl',
    theme: { accent: 'invalid', mode: 'light' },
    bio: { value: 'Edited bio', isEdited: true },
    projects: [
      { title: 'Second', order: 2, visible: false, description: 'Plain desc' },
      { title: 'First', order: 0, description: { value: 'Keep me', isEdited: true } }
    ]
  });

  assert.equal(normalized.templateId, 'minimal');
  assert.equal(normalized.theme.accent, '#4f46e5');
  assert.equal(normalized.theme.mode, 'light');
  assert.equal(normalized.bio.value, 'Edited bio');
  assert.equal(normalized.bio.isEdited, true);
  assert.equal(normalized.projects[0].title, 'First');
  assert.equal(normalized.projects[0].description.isEdited, true);
  assert.equal(normalized.projects[1].title, 'Second');
  assert.equal(normalized.projects[1].visible, false);
});

test('reorderProject moves items safely and updates sequential order indices', () => {
  const projects = [
    { title: 'A', order: 0 },
    { title: 'B', order: 1 },
    { title: 'C', order: 2 }
  ];
  const movedUp = reorderProject(projects, 2, -1);
  assert.deepEqual(
    movedUp.map((p) => [p.title, p.order]),
    [
      ['A', 0],
      ['C', 1],
      ['B', 2]
    ]
  );

  // Out-of-bounds move returns unchanged order
  const unchanged = reorderProject(projects, 0, -1);
  assert.deepEqual(
    unchanged.map((p) => p.title),
    ['A', 'B', 'C']
  );
});

test('serializePortfolioPatch outputs Member 4 schema with preserved edit flags', () => {
  const patch = serializePortfolioPatch({
    slug: 'Octo Cat!',
    headline: { value: 'Systems Builder', isEdited: true },
    bio: { value: 'Custom bio', isEdited: true },
    templateId: 'terminal',
    theme: { accent: '#10b981', mode: 'dark' },
    projects: [
      {
        repoId: '42',
        title: 'repo-x',
        description: { value: 'Manually tuned', isEdited: true },
        tags: ['Node.js'],
        visible: true,
        order: 5
      }
    ]
  });

  assert.equal(patch.slug, 'octo-cat');
  assert.equal(patch.templateId, 'terminal');
  assert.deepEqual(patch.headline, { value: 'Systems Builder', isEdited: true });
  assert.deepEqual(patch.bio, { value: 'Custom bio', isEdited: true });
  assert.equal(patch.projects[0].order, 0);
  assert.equal(patch.projects[0].description.isEdited, true);
});

test('buildDraftFromGithubProfile seeds a clean draft from Member 2 preview payload', () => {
  const draft = buildDraftFromGithubProfile({
    login: 'octocat',
    name: 'The Octocat',
    bio: 'GitHub mascot',
    location: 'San Francisco',
    html_url: 'https://github.com/octocat',
    blog: 'https://github.blog'
  });

  assert.equal(draft.slug, 'octocat');
  assert.equal(draft.name, 'The Octocat');
  assert.equal(draft.bio.value, 'GitHub mascot');
  assert.equal(draft.bio.isEdited, false);
  assert.equal(draft.links.website, 'https://github.blog');
});
