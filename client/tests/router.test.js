import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRoute, normalizePath, parseQueryParams } from '../src/utils/router.js';

test('normalizePath trims query strings, hashes, and trailing slashes', () => {
  assert.equal(normalizePath('/app/editor/?tab=projects#top'), '/app/editor');
  assert.equal(normalizePath('/'), '/');
});

test('matchRoute resolves all PS01 screens and dynamic slug/username routes', () => {
  assert.equal(matchRoute('/').name, 'landing');
  assert.equal(matchRoute('/login').name, 'login');
  assert.equal(matchRoute('/signup').name, 'signup');
  assert.equal(matchRoute('/auth/callback').name, 'oauth-callback');
  assert.equal(matchRoute('/app').name, 'dashboard');
  assert.equal(matchRoute('/app/generate').name, 'generate');
  assert.equal(matchRoute('/app/editor').name, 'editor');
  assert.equal(matchRoute('/app/templates').name, 'templates');
  assert.equal(matchRoute('/app/analytics').name, 'analytics');
  assert.equal(matchRoute('/admin').name, 'admin');

  const preview = matchRoute('/preview/torvalds');
  assert.equal(preview.name, 'preview');
  assert.equal(preview.params.username, 'torvalds');

  const pub = matchRoute('/u/aman-codes');
  assert.equal(pub.name, 'public');
  assert.equal(pub.params.slug, 'aman-codes');

  const resume = matchRoute('/u/aman-codes/resume.pdf');
  assert.equal(resume.name, 'public-resume');
  assert.equal(resume.params.slug, 'aman-codes');

  assert.equal(matchRoute('/does-not-exist').name, 'not-found');
});

test('parseQueryParams parses query string values cleanly', () => {
  assert.deepEqual(parseQueryParams('?username=aman-codes&tab=1'), {
    username: 'aman-codes',
    tab: '1'
  });
});
