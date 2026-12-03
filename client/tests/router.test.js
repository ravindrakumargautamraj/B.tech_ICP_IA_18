import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRoute, normalizePath } from '../src/utils/router.js';

test('normalizePath trims query strings, hashes, and trailing slashes', () => {
  assert.equal(normalizePath('/dashboard/?tab=1#top'), '/dashboard');
  assert.equal(normalizePath('/'), '/');
});

test('matchRoute resolves application routes and public slug parameters', () => {
  assert.equal(matchRoute('/').name, 'landing');
  assert.equal(matchRoute('/login').name, 'login');
  assert.equal(matchRoute('/register').name, 'register');
  assert.equal(matchRoute('/dashboard/').name, 'dashboard');
  assert.equal(matchRoute('/editor').name, 'editor');
  assert.equal(matchRoute('/admin').name, 'admin');

  const pub = matchRoute('/u/ada-lovelace');
  assert.equal(pub.name, 'public');
  assert.equal(pub.params.slug, 'ada-lovelace');

  assert.equal(matchRoute('/unknown/route').name, 'not-found');
});
