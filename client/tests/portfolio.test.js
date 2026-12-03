import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeoDescription,
  computeLanguageBreakdown,
  normalizePortfolio
} from '../src/utils/portfolio.js';

test('normalizePortfolio preserves schema fields, strips HTML, and sorts visible projects', () => {
  const normalized = normalizePortfolio({
    slug: 'Aman-Codes',
    templateId: 'terminal',
    theme: { accent: '#A3E635', mode: 'dark', fontPair: 'mono' },
    profile: { name: '<b>Aman</b>', githubUsername: 'Aman-Codes' },
    headline: { value: 'Systems Engineer', isEdited: true },
    bio: { value: '<script>x</script>Builds CLI tools.', isEdited: false },
    sections: [{ type: 'SKILLS', items: ['Go', 'Rust'] }],
    projects: [
      { title: 'Second', order: 2, visible: false, description: { value: 'Hidden', isEdited: false } },
      { title: 'First', order: 0, visible: true, description: { value: 'Visible', isEdited: true } }
    ]
  });

  assert.equal(normalized.slug, 'aman-codes');
  assert.equal(normalized.templateId, 'terminal');
  assert.equal(normalized.theme.fontPair, 'mono');
  assert.equal(normalized.profile.name, 'Aman');
  assert.equal(normalized.bio.value, 'x Builds CLI tools.');
  assert.deepEqual(normalized.skills, ['Go', 'Rust']);
  assert.equal(normalized.projects[0].title, 'First');
  assert.equal(normalized.projects[1].visible, false);
});

test('computeLanguageBreakdown aggregates top 6 + Other with percentages', () => {
  const breakdown = computeLanguageBreakdown(
    {
      TypeScript: 500,
      Python: 200,
      Go: 100,
      Rust: 50,
      Java: 50,
      C: 50,
      Shell: 25,
      HTML: 25
    },
    6
  );

  assert.equal(breakdown.length, 7);
  assert.equal(breakdown[0].name, 'TypeScript');
  assert.equal(breakdown[0].percent, 50);
  assert.equal(breakdown[6].name, 'Other');
  assert.equal(breakdown[6].bytes, 50);
});

test('buildSeoDescription caps meta description cleanly at 160 chars', () => {
  const desc = buildSeoDescription({
    bio: { value: 'A'.repeat(250), isEdited: true }
  });
  assert.ok(desc.length <= 160);
  assert.ok(desc.endsWith('...'));
});
