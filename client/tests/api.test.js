import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  createVisitorPreview,
  getGitHubOAuthStatus,
  getMe,
  getPublicPortfolio,
  getResumePdfUrl,
  startGeneration,
  syncMyPortfolio
} from '../src/services/api.js';

function makeResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: () => null
    },
    json: async () => body
  };
}

test('createVisitorPreview calls POST /preview without requiring auth', async () => {
  let seen = null;
  const mockFetch = async (url, init) => {
    seen = { url, init };
    return makeResponse(200, {
      success: true,
      data: { slug: 'torvalds', status: 'PREVIEW', projects: [] }
    });
  };

  const result = await createVisitorPreview('torvalds', { fetchImpl: mockFetch });
  assert.match(seen.url, /\/preview$/);
  assert.equal(seen.init.method, 'POST');
  assert.equal(JSON.parse(seen.init.body).username, 'torvalds');
  assert.equal(result.slug, 'torvalds');
});

test('startGeneration and syncMyPortfolio map PS01 endpoints and structured ApiError', async () => {
  const okFetch = async (url, init) => {
    if (url.endsWith('/generations')) {
      return makeResponse(202, {
        success: true,
        data: { jobId: 'job-1', status: 'RUNNING' }
      });
    }
    assert.match(url, /\/portfolios\/me\/sync$/);
    assert.equal(init.method, 'POST');
    return makeResponse(200, {
      success: true,
      data: { slug: 'aman-codes' },
      meta: { newRepos: 1 }
    });
  };

  const job = await startGeneration('aman-codes', { fetchImpl: okFetch });
  assert.equal(job.jobId, 'job-1');

  const synced = await syncMyPortfolio({ fetchImpl: okFetch });
  assert.equal(synced.meta.newRepos, 1);

  const errFetch = async () =>
    makeResponse(404, {
      success: false,
      error: { code: 'PORTFOLIO_NOT_FOUND', message: 'Portfolio not found' }
    });

  await assert.rejects(
    () => getPublicPortfolio('unpublished', { fetchImpl: errFetch }),
    (err) => err instanceof ApiError && err.status === 404 && err.code === 'PORTFOLIO_NOT_FOUND'
  );
});

test('getResumePdfUrl formats /public/portfolios/:slug/resume.pdf path', () => {
  assert.match(getResumePdfUrl('aman-codes'), /\/public\/portfolios\/aman-codes\/resume\.pdf$/);
});

test('getGitHubOAuthStatus calls GET /auth/github/status without auth', async () => {
  let seen = null;
  const mockFetch = async (url, init) => {
    seen = { url, init };
    return makeResponse(200, {
      success: true,
      data: { provider: 'github', enabled: false }
    });
  };

  const status = await getGitHubOAuthStatus({ fetchImpl: mockFetch });
  assert.match(seen.url, /\/auth\/github\/status$/);
  assert.equal(seen.init.headers.Authorization, undefined);
  assert.equal(status.enabled, false);
});

test('getMe rejects with REQUEST_TIMEOUT when request exceeds timeoutMs', async () => {
  const hangingFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  await assert.rejects(
    () => getMe({ fetchImpl: hangingFetch, timeoutMs: 10 }),
    (err) => err instanceof ApiError && err.code === 'REQUEST_TIMEOUT'
  );
});
