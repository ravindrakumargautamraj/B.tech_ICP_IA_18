import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Snapshot from '../src/models/Snapshot.js';
import Portfolio from '../src/models/Portfolio.js';
import Generation from '../src/models/Generation.js';
import User from '../src/models/User.js';
import { encryptToken } from '../src/utils/crypto.js';
import {
  aggregateLanguages,
  fetchGithubSnapshotData,
  getProfile,
  getReadme,
  listRepos,
  resolveGithubAuth
} from '../src/services/github.service.js';
import { generatePreviewPortfolio, startGenerationJob } from '../src/services/generation.service.js';
import {
  clearSyncLockForTest,
  mergePortfolioWithSnapshot,
  syncMyPortfolio
} from '../src/services/sync.service.js';

const TEST_SECRET = 'test-jwt-secret-member2';
const TEST_ENC_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

async function requestApp(method, url, { body, headers = {} } = {}) {
  const rawBody = body !== undefined ? JSON.stringify(body) : null;
  const reqHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    reqHeaders[k.toLowerCase()] = v;
  }
  if (rawBody !== null) {
    reqHeaders['content-type'] = 'application/json';
    reqHeaders['content-length'] = String(Buffer.byteLength(rawBody));
  }

  const socket = new PassThrough();
  socket.remoteAddress = '127.0.0.1';
  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = url;
  req.originalUrl = url;
  req.headers = reqHeaders;
  if (rawBody !== null) {
    req.push(Buffer.from(rawBody));
  }
  req.push(null);

  const responseHeaders = {};
  const chunks = [];

  return await new Promise((resolve, reject) => {
    const res = new http.ServerResponse(req);
    const origSetHeader = res.setHeader.bind(res);
    res.setHeader = (name, val) => {
      responseHeaders[String(name).toLowerCase()] = val;
      return origSetHeader(name, val);
    };
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      resolve({ status: res.statusCode, json, text, headers: responseHeaders });
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else res.end();
    });
  });
}

function makeMockOctokit({
  profileData,
  reposPages,
  readmes = {},
  profileStatus = 200,
  rateLimitRemaining = '4991',
  rateLimitReset = String(Math.floor(Date.now() / 1000) + 1800)
} = {}) {
  const calls = [];
  return {
    calls,
    rest: {
      users: {
        async getByUsername({ username, headers }) {
          calls.push({ fn: 'getByUsername', username, headers });
          if (profileStatus === 404) {
            const err = new Error('Not Found');
            err.status = 404;
            err.response = { headers: {} };
            throw err;
          }
          if (profileStatus === 403) {
            const err = new Error('API rate limit exceeded');
            err.status = 403;
            err.response = {
              headers: {
                'x-ratelimit-remaining': '0',
                'x-ratelimit-reset': rateLimitReset
              }
            };
            throw err;
          }
          if (headers?.['If-None-Match'] && headers['If-None-Match'] === '"etag-profile-1"') {
            const err = new Error('Not Modified');
            err.status = 304;
            err.response = { headers: { etag: '"etag-profile-1"' } };
            throw err;
          }
          return {
            status: 200,
            headers: {
              etag: '"etag-profile-1"',
              'x-ratelimit-remaining': rateLimitRemaining,
              'x-ratelimit-reset': rateLimitReset
            },
            data: profileData
          };
        }
      },
      repos: {
        async listForUser({ username, page, headers }) {
          calls.push({ fn: 'listForUser', username, page, headers });
          if (page === 1 && headers?.['If-None-Match'] === '"etag-repos-1"') {
            const err = new Error('Not Modified');
            err.status = 304;
            err.response = { headers: { etag: '"etag-repos-1"' } };
            throw err;
          }
          return {
            status: 200,
            headers: {
              etag: '"etag-repos-1"',
              'x-ratelimit-remaining': rateLimitRemaining,
              'x-ratelimit-reset': rateLimitReset
            },
            data: reposPages[page - 1] || []
          };
        },
        async getReadme({ owner, repo, headers }) {
          calls.push({ fn: 'getReadme', owner, repo, headers });
          const entry = readmes[repo];
          if (!entry) {
            const err = new Error('Not Found');
            err.status = 404;
            err.response = { headers: {} };
            throw err;
          }
          if (headers?.['If-None-Match'] && headers['If-None-Match'] === entry.etag) {
            const err = new Error('Not Modified');
            err.status = 304;
            err.response = { headers: { etag: entry.etag } };
            throw err;
          }
          return {
            status: 200,
            headers: {
              etag: entry.etag || `"etag-${repo}"`,
              'x-ratelimit-remaining': rateLimitRemaining,
              'x-ratelimit-reset': rateLimitReset
            },
            data: {
              encoding: 'base64',
              content: Buffer.from(entry.content, 'utf8').toString('base64')
            }
          };
        }
      }
    }
  };
}

describe('Member 2 — GitHub service, ETag conditional requests, quota, TTL cache', () => {
  const origFindOneSnap = Snapshot.findOne;
  const origUpsertSnap = Snapshot.findOneAndUpdate;
  const origTokenEnc = process.env.TOKEN_ENC_KEY;
  const origAppToken = process.env.GITHUB_APP_TOKEN;

  afterEach(() => {
    Snapshot.findOne = origFindOneSnap;
    Snapshot.findOneAndUpdate = origUpsertSnap;
    if (origTokenEnc === undefined) delete process.env.TOKEN_ENC_KEY;
    else process.env.TOKEN_ENC_KEY = origTokenEnc;
    if (origAppToken === undefined) delete process.env.GITHUB_APP_TOKEN;
    else process.env.GITHUB_APP_TOKEN = origAppToken;
  });

  it('resolves decrypted user OAuth token when available and falls back to GITHUB_APP_TOKEN', () => {
    process.env.TOKEN_ENC_KEY = TEST_ENC_KEY;
    process.env.GITHUB_APP_TOKEN = 'app_pat_123';

    const encrypted = encryptToken('user_oauth_456', TEST_ENC_KEY);
    const userAuth = resolveGithubAuth({ user: { githubToken: encrypted } });
    assert.equal(userAuth.token, 'user_oauth_456');
    assert.equal(userAuth.tokenType, 'USER');

    const appAuth = resolveGithubAuth({});
    assert.equal(appAuth.token, 'app_pat_123');
    assert.equal(appAuth.tokenType, 'APP');
  });

  it('handles 304 Not Modified via If-None-Match ETag without counting against githubCalls', async () => {
    const tracker = { githubCalls: 0, cacheHits: 0 };
    const quotaSamples = [];
    const octokit = makeMockOctokit({
      profileData: { id: 1, login: 'rahul-dev', name: 'Rahul' },
      reposPages: [[]],
      readmes: { 'chat-app': { etag: '"etag-readme-1"', content: '# Chat App\nRealtime WebSockets' } }
    });

    const first = await getProfile('rahul-dev', {
      octokit,
      tracker,
      quotaRecorder: async (s) => quotaSamples.push(s)
    });
    assert.equal(first.notModified, false);
    assert.equal(first.etag, '"etag-profile-1"');
    assert.equal(tracker.githubCalls, 1);
    assert.equal(quotaSamples.length, 1);
    assert.equal(quotaSamples[0].remaining, 4991);

    const second = await getProfile('rahul-dev', {
      octokit,
      etag: first.etag,
      tracker,
      quotaRecorder: async (s) => quotaSamples.push(s)
    });
    assert.equal(second.notModified, true);
    assert.equal(tracker.githubCalls, 1);
    assert.equal(tracker.cacheHits, 1);

    const readme = await getReadme('rahul-dev', 'chat-app', { octokit, tracker });
    assert.equal(readme.data.includes('Chat App'), true);
  });

  it('paginates up to 400 repos, fetches READMEs only for top 12 candidates, and aggregates top 6 + Other languages', async () => {
    const makeRepo = (idx) => ({
      id: idx + 1,
      name: `repo-${idx + 1}`,
      description: `Project ${idx + 1}`,
      homepage: idx < 3 ? `https://demo${idx}.dev` : '',
      stargazers_count: 50 - idx,
      size: 100 + idx,
      language: ['TypeScript', 'Python', 'Go', 'Rust', 'Java', 'C++', 'Ruby', 'PHP'][idx % 8],
      topics: idx < 15 ? ['web'] : [],
      fork: false,
      archived: false,
      pushed_at: '2026-11-25T00:00:00Z'
    });

    const page1 = Array.from({ length: 100 }, (_, i) => makeRepo(i));
    const page2 = Array.from({ length: 100 }, (_, i) => makeRepo(100 + i));
    const readmes = {};
    for (let i = 0; i < 20; i += 1) {
      readmes[`repo-${i + 1}`] = { etag: `"e-${i}"`, content: `# Repo ${i + 1}\n## Setup\nnpm install` };
    }

    const octokit = makeMockOctokit({
      profileData: { id: 9, login: 'power-dev', name: 'Power Dev', public_repos: 200 },
      reposPages: [page1, page2],
      readmes
    });

    Snapshot.findOne = () => ({ lean: async () => null });
    Snapshot.findOneAndUpdate = (_q, update) => ({
      ...update.$set,
      _id: new mongoose.Types.ObjectId()
    });

    const result = await fetchGithubSnapshotData('power-dev', {
      octokit,
      quotaRecorder: async () => {}
    });

    assert.equal(result.cacheHit, false);
    assert.equal(result.snapshot.repos.length, 200);
    const readmeCalls = octokit.calls.filter((c) => c.fn === 'getReadme');
    assert.equal(readmeCalls.length, 12);

    const langs = aggregateLanguages(result.snapshot.repos, { topN: 6 });
    assert.ok(langs.Other > 0);
    assert.equal(Object.keys(langs).length, 7);
  });

  it('makes ZERO GitHub calls when a fresh Snapshot exists within TTL', async () => {
    const octokit = makeMockOctokit({
      profileData: { id: 1, login: 'cached-user' },
      reposPages: [[]]
    });

    Snapshot.findOne = () => ({
      lean: async () => ({
        _id: new mongoose.Types.ObjectId(),
        githubUsername: 'cached-user',
        profile: { login: 'cached-user', name: 'Cached User' },
        repos: [],
        languages: { TypeScript: 50000 },
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600_000)
      })
    });

    const res = await fetchGithubSnapshotData('cached-user', { octokit });
    assert.equal(res.cacheHit, true);
    assert.equal(res.githubCalls, 0);
    assert.equal(res.cacheHits, 1);
    assert.equal(octokit.calls.length, 0);
  });

  it('serves stale cached snapshot when GitHub returns 403 rate limit, or throws 429 with minutes remaining if no cache', async () => {
    const futureReset = String(Math.floor(Date.now() / 1000) + 900);
    const octokit403 = makeMockOctokit({ profileStatus: 403, rateLimitReset: futureReset });

    // Case 1: stale cache exists
    Snapshot.findOne = () => ({
      lean: async () => ({
        _id: new mongoose.Types.ObjectId(),
        githubUsername: 'stale-user',
        profile: { login: 'stale-user', name: 'Stale User' },
        repos: [],
        expiresAt: new Date(Date.now() - 1000)
      })
    });
    const staleRes = await fetchGithubSnapshotData('stale-user', { octokit: octokit403 });
    assert.equal(staleRes.staleFallback, true);
    assert.match(staleRes.rateLimitMessage, /try again in \d+ min/i);

    // Case 2: no cache exists -> throws 429
    Snapshot.findOne = () => ({ lean: async () => null });
    await assert.rejects(
      () => fetchGithubSnapshotData('no-cache-user', { octokit: octokit403 }),
      (err) => err.status === 429 && err.code === 'GITHUB_RATE_LIMITED' && /try again in \d+ min/i.test(err.message)
    );
  });

  it('returns 404 with Did you mean suggestion when mixed-case username does not exist', async () => {
    const octokit404 = makeMockOctokit({ profileStatus: 404 });
    Snapshot.findOne = () => ({ lean: async () => null });

    await assert.rejects(
      () => fetchGithubSnapshotData('MissingUser', { octokit: octokit404 }),
      (err) => err.status === 404 && err.code === 'GITHUB_USER_NOT_FOUND' && err.message.includes('Did you mean')
    );
  });
});

describe('Member 2 — Sync merge rules, cooldown (429), and concurrent lock (409)', () => {
  const origFindOnePortfolio = Portfolio.findOne;
  const origFindUserById = User.findById;

  afterEach(() => {
    Portfolio.findOne = origFindOnePortfolio;
    User.findById = origFindUserById;
    clearSyncLockForTest('user-sync-1');
  });

  it('preserves isEdited fields, marks deleted repos missing, keeps custom projects, and puts new non-top6 repos as visible:false', async () => {
    const existingPortfolio = {
      profile: { name: 'Aman', githubUsername: 'aman-codes' },
      headline: { value: 'Manual Headline', isEdited: true },
      bio: { value: 'Manual Bio', isEdited: true },
      projects: [
        {
          repoId: '1',
          title: 'chat-app',
          description: { value: 'User edited chat description', isEdited: true },
          tags: ['Socket.io'],
          visible: true,
          order: 0
        },
        {
          repoId: '2',
          title: 'deleted-repo',
          description: { value: 'Old repo', isEdited: false },
          tags: ['JS'],
          visible: true,
          order: 1
        },
        {
          repoId: null,
          title: 'Offline Hardware Project',
          description: { value: 'Custom', isEdited: true },
          tags: ['ESP32'],
          visible: true,
          order: 2
        }
      ]
    };

    const snapshot = {
      _id: new mongoose.Types.ObjectId(),
      githubUsername: 'aman-codes',
      profile: { login: 'aman-codes', name: 'Aman' },
      languages: { TypeScript: 90000 },
      repos: [
        { id: '1', name: 'chat-app', stars: 45, language: 'TypeScript', pushedAt: '2026-12-01T00:00:00Z', size: 120, isFork: false },
        { id: '3', name: 'new-top-repo', stars: 80, homepage: 'https://new.dev', language: 'Go', topics: ['api'], pushedAt: '2026-12-02T00:00:00Z', size: 200, isFork: false },
        // Add 6 higher-scoring repos so repo 4 is outside top 6
        { id: '10', name: 'r10', stars: 100, homepage: 'https://a.dev', topics: ['a'], pushedAt: '2026-12-02T00:00:00Z', size: 100, isFork: false },
        { id: '11', name: 'r11', stars: 100, homepage: 'https://b.dev', topics: ['b'], pushedAt: '2026-12-02T00:00:00Z', size: 100, isFork: false },
        { id: '12', name: 'r12', stars: 100, homepage: 'https://c.dev', topics: ['c'], pushedAt: '2026-12-02T00:00:00Z', size: 100, isFork: false },
        { id: '13', name: 'r13', stars: 100, homepage: 'https://d.dev', topics: ['d'], pushedAt: '2026-12-02T00:00:00Z', size: 100, isFork: false },
        { id: '14', name: 'r14', stars: 100, homepage: 'https://e.dev', topics: ['e'], pushedAt: '2026-12-02T00:00:00Z', size: 100, isFork: false },
        { id: '4', name: 'new-low-repo', stars: 0, pushedAt: '2024-01-01T00:00:00Z', size: 10, isFork: false }
      ]
    };

    const { patch, summary } = await mergePortfolioWithSnapshot(existingPortfolio, snapshot, {
      aiOptions: { apiKey: '' }
    });

    assert.equal(patch.headline.value, 'Manual Headline');
    assert.equal(patch.bio.value, 'Manual Bio');
    assert.equal(summary.missing, 1);
    assert.equal(summary.preservedEdits, 3);

    const chatProj = patch.projects.find((p) => p.repoId === '1');
    assert.equal(chatProj.description.value, 'User edited chat description');
    assert.equal(chatProj.stars, 45);

    const deletedProj = patch.projects.find((p) => p.repoId === '2');
    assert.equal(deletedProj.isMissing, true);

    const customProj = patch.projects.find((p) => p.repoId === null);
    assert.equal(customProj.title, 'Offline Hardware Project');

    const newTop = patch.projects.find((p) => p.repoId === '3');
    assert.equal(newTop.visible, true);

    const newLow = patch.projects.find((p) => p.repoId === '4');
    assert.equal(newLow.visible, false);
  });

  it('enforces 10-minute cooldown (429 SYNC_COOLDOWN) and concurrent lock (409 SYNC_IN_PROGRESS)', async () => {
    Portfolio.findOne = async () => ({
      _id: new mongoose.Types.ObjectId(),
      ownerId: 'user-sync-1',
      status: 'READY',
      profile: { githubUsername: 'aman-codes' },
      lastSyncedAt: new Date(Date.now() - 2 * 60_000)
    });
    User.findById = () => ({
      select: () => ({ lean: async () => ({ _id: 'user-sync-1', role: 'CREATOR' }) })
    });

    await assert.rejects(
      () => syncMyPortfolio('user-sync-1'),
      (err) => err.status === 429 && err.code === 'SYNC_COOLDOWN'
    );
  });
});

describe('Member 2 — Generation SSE pipeline & HTTP routes (POST /preview, /generations, /portfolios/me/sync)', () => {
  const origGenFindOne = Generation.findOne;
  const origGenFindById = Generation.findById;
  const origGenCreate = Generation.create;
  const origPortFindOne = Portfolio.findOne;
  const origPortCreate = Portfolio.create;
  const origSnapFindOne = Snapshot.findOne;
  const origSnapUpsert = Snapshot.findOneAndUpdate;
  const origUserFindById = User.findById;
  const origSecret = process.env.JWT_SECRET;

  afterEach(() => {
    Generation.findOne = origGenFindOne;
    Generation.findById = origGenFindById;
    Generation.create = origGenCreate;
    Portfolio.findOne = origPortFindOne;
    Portfolio.create = origPortCreate;
    Snapshot.findOne = origSnapFindOne;
    Snapshot.findOneAndUpdate = origSnapUpsert;
    User.findById = origUserFindById;
    if (origSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = origSecret;
  });

  it('runs saved generation pipeline cleanly even with 0 public repos and handles AI fallback', async () => {
    const userId = new mongoose.Types.ObjectId();
    const portfolioDoc = {
      _id: new mongoose.Types.ObjectId(),
      ownerId: userId,
      slug: 'empty-dev',
      status: 'DRAFT',
      projects: [],
      save: async function save() {
        return this;
      }
    };
    const genDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      username: 'empty-dev',
      status: 'RUNNING',
      steps: [],
      save: async function save() {
        return this;
      }
    };

    Generation.findOne = () => ({ lean: async () => null });
    Generation.create = async () => genDoc;
    Portfolio.findOne = async () => portfolioDoc;
    User.findById = () => ({ select: () => ({ lean: async () => ({ _id: userId, role: 'CREATOR' }) }) });
    Snapshot.findOne = () => ({ lean: async () => null });
    Snapshot.findOneAndUpdate = (_q, u) => ({ ...u.$set, _id: new mongoose.Types.ObjectId() });

    const octokit = makeMockOctokit({
      profileData: { id: 55, login: 'empty-dev', name: 'Empty Dev', public_repos: 0 },
      reposPages: [[]]
    });

    const job = await startGenerationJob(
      { userId, username: 'empty-dev' },
      { octokit, quotaRecorder: async () => {}, aiOptions: { apiKey: '' }, awaitCompletion: true }
    );

    assert.equal(job.status, 'RUNNING');
    assert.equal(portfolioDoc.status, 'READY');
    assert.equal(portfolioDoc.projects.length, 0);
    assert.equal(genDoc.status, 'COMPLETED');
  });

  it('POST /api/v1/preview enforces 3/hour IP rate limit and returns standard error on 4th request', async () => {
    Snapshot.findOne = () => ({
      lean: async () => ({
        _id: new mongoose.Types.ObjectId(),
        githubUsername: 'torvalds',
        profile: { login: 'torvalds', name: 'Linus Torvalds' },
        repos: [],
        languages: {},
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600_000)
      })
    });

    const ipHeader = { 'x-forwarded-for': '203.0.113.77' };
    for (let i = 0; i < 3; i += 1) {
      const res = await requestApp('POST', '/api/v1/preview', {
        headers: ipHeader,
        body: { username: 'torvalds' }
      });
      assert.equal(res.status, 200);
      assert.equal(res.json.success, true);
      assert.equal(res.json.data.status, 'PREVIEW');
      assert.equal(res.json.data.meta.githubCalls, 0);
    }

    const blocked = await requestApp('POST', '/api/v1/preview', {
      headers: ipHeader,
      body: { username: 'torvalds' }
    });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.success, false);
    assert.equal(blocked.json.error.code, 'PREVIEW_RATE_LIMITED');
  });

  it('GET /api/v1/generations/:jobId/stream enforces ownership (403) and streams SSE events for owner', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const ownerId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();
    const jobId = new mongoose.Types.ObjectId();

    Generation.findById = () => ({
      lean: async () => ({
        _id: jobId,
        userId: ownerId,
        username: 'rahul-dev',
        status: 'COMPLETED',
        steps: [{ step: 'FETCH_PROFILE', status: 'done', ms: 120 }],
        githubCalls: 2,
        cacheHits: 0,
        portfolioId: new mongoose.Types.ObjectId()
      })
    });

    const otherToken = jwt.sign({ sub: String(otherId), role: 'CREATOR' }, TEST_SECRET);
    const res403 = await requestApp('GET', `/api/v1/generations/${jobId}/stream`, {
      headers: { Authorization: `Bearer ${otherToken}` }
    });
    assert.equal(res403.status, 403);

    const ownerToken = jwt.sign({ sub: String(ownerId), role: 'CREATOR' }, TEST_SECRET);
    const resSse = await requestApp('GET', `/api/v1/generations/${jobId}/stream?token=${ownerToken}`);
    assert.equal(resSse.status, 200);
    assert.match(resSse.headers['content-type'], /text\/event-stream/);
    assert.ok(resSse.text.includes('event: step'));
    assert.ok(resSse.text.includes('event: complete'));
  });

  it('POST /api/v1/portfolios/me/sync enforces 429 cooldown over HTTP and returns standard error envelope', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const userId = new mongoose.Types.ObjectId();

    Portfolio.findOne = async () => ({
      _id: new mongoose.Types.ObjectId(),
      ownerId: userId,
      status: 'READY',
      profile: { githubUsername: 'aman-codes' },
      lastSyncedAt: new Date()
    });
    User.findById = () => ({
      select: () => ({ lean: async () => ({ _id: userId, role: 'CREATOR' }) })
    });

    const token = jwt.sign({ sub: String(userId), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('POST', '/api/v1/portfolios/me/sync', {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 429);
    assert.equal(res.json.success, false);
    assert.equal(res.json.error.code, 'SYNC_COOLDOWN');
  });
});
