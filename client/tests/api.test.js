import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  fetchGithubPreview,
  generatePreview,
  getMyPortfolio,
  loginUser,
  updateMyPortfolio
} from '../src/services/api.js';

function makeResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: () => 'application/json'
    },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

test('fetchGithubPreview and generatePreview decode Member 2 preview payloads', async () => {
  const mockFetch = async (url) => {
    assert.match(url, /\/github\/preview\/octocat$/);
    return makeResponse(200, {
      success: true,
      data: { login: 'octocat', name: 'Octo' },
      repositories: 12,
      cache: 'HIT'
    });
  };

  const full = await fetchGithubPreview('octocat', { fetchImpl: mockFetch });
  assert.equal(full.profile.login, 'octocat');
  assert.equal(full.repositories, 12);
  assert.equal(full.cache, 'HIT');

  const compat = await generatePreview('octocat', { fetchImpl: mockFetch });
  assert.equal(compat.login, 'octocat');
});

test('portfolio API calls include Bearer token and surface endpoint availability errors', async () => {
  let capturedAuth = '';
  const okFetch = async (_url, opts) => {
    capturedAuth = opts.headers.Authorization;
    return makeResponse(200, { success: true, data: { slug: 'octocat', templateId: 'bento' } });
  };

  const doc = await getMyPortfolio('jwt-123', { fetchImpl: okFetch });
  assert.equal(capturedAuth, 'Bearer jwt-123');
  assert.equal(doc.templateId, 'bento');

  const missingFetch = async () => makeResponse(404, { message: 'Not Found' });
  await assert.rejects(
    () => updateMyPortfolio('jwt-123', { templateId: 'minimal' }, { fetchImpl: missingFetch }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.isEndpointUnavailable, true);
      assert.equal(err.status, 404);
      return true;
    }
  );
});

test('loginUser sends POST JSON and throws ApiError on 401', async () => {
  const failFetch = async () => makeResponse(401, { success: false, message: 'Invalid email or password' });
  await assert.rejects(
    () => loginUser({ email: 'a@b.com', password: 'wrong' }, { fetchImpl: failFetch }),
    (err) => {
      assert.equal(err.isUnauthorized, true);
      assert.equal(err.message, 'Invalid email or password');
      return true;
    }
  );
});
