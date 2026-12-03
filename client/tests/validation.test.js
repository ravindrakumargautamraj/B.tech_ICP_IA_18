import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeHttpUrl,
  validateGithubUsername,
  validateLoginForm,
  validateRegisterForm
} from '../src/utils/validation.js';

test('validateGithubUsername accepts valid usernames and rejects malformed ones', () => {
  assert.deepEqual(validateGithubUsername('octocat'), { valid: true, value: 'octocat', error: '' });
  assert.equal(validateGithubUsername('a-b-123').valid, true);
  assert.equal(validateGithubUsername('').valid, false);
  assert.equal(validateGithubUsername('-leading').valid, false);
  assert.equal(validateGithubUsername('trailing-').valid, false);
  assert.equal(validateGithubUsername('bad--double').valid, false);
  assert.equal(validateGithubUsername('has spaces').valid, false);
  assert.equal(validateGithubUsername('a'.repeat(40)).valid, false);
});

test('validateRegisterForm enforces name, email, and 8+ character password', () => {
  const invalid = validateRegisterForm({ name: '', email: 'bad', password: 'short' });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);

  const valid = validateRegisterForm({
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    password: 'password123'
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('validateLoginForm requires email and non-empty password', () => {
  assert.equal(validateLoginForm({ email: 'ada@example.com', password: '' }).valid, false);
  assert.equal(validateLoginForm({ email: 'ada@example.com', password: 'secret' }).valid, true);
});

test('sanitizeHttpUrl allows safe protocols and strips unsafe schemes', () => {
  assert.equal(sanitizeHttpUrl('https://github.com/octocat'), 'https://github.com/octocat');
  assert.equal(sanitizeHttpUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(sanitizeHttpUrl('mailto:dev@example.com'), 'mailto:dev@example.com');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<script>'), '');
});
