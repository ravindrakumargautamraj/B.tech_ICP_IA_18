import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeHttpUrl,
  stripHtmlText,
  validateGithubUsername,
  validateLoginForm,
  validateRegisterForm,
  validateSlug
} from '../src/utils/validation.js';

test('validateGithubUsername accepts valid usernames and rejects invalid patterns', () => {
  assert.deepEqual(validateGithubUsername('aman-codes'), {
    valid: true,
    value: 'aman-codes',
    error: ''
  });
  assert.equal(validateGithubUsername('').valid, false);
  assert.equal(validateGithubUsername('-leading').valid, false);
  assert.equal(validateGithubUsername('double--dash').valid, false);
  assert.equal(validateGithubUsername('bad user').valid, false);
  assert.equal(validateGithubUsername('a'.repeat(40)).valid, false);
});

test('validateSlug enforces PS01 slug regex', () => {
  assert.equal(validateSlug('aman-codes'), '');
  assert.notEqual(validateSlug('ab'), '');
  assert.notEqual(validateSlug('Invalid_Slug'), '');
});

test('validateRegisterForm and validateLoginForm return clear field errors', () => {
  const regErr = validateRegisterForm({
    name: 'A',
    email: 'not-email',
    password: 'short',
    githubUsername: '-bad-'
  });
  assert.equal(regErr.valid, false);
  assert.ok(regErr.errors.name);
  assert.ok(regErr.errors.email);
  assert.ok(regErr.errors.password);
  assert.ok(regErr.errors.githubUsername);

  const regOk = validateRegisterForm({
    name: 'Aman Verma',
    email: 'aman@example.com',
    password: 'Password123',
    githubUsername: 'aman-codes'
  });
  assert.equal(regOk.valid, true);

  assert.equal(validateLoginForm({ email: 'aman@example.com', password: '' }).valid, false);
  assert.equal(validateLoginForm({ email: 'aman@example.com', password: 'secret' }).valid, true);
});

test('sanitizeHttpUrl blocks javascript: and data: schemes and stripHtmlText strips tags', () => {
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeHttpUrl('https://github.com/aman-codes'), 'https://github.com/aman-codes');
  assert.equal(stripHtmlText('Hello <script>alert(1)</script> <b>World</b>'), 'Hello alert(1) World');
});
