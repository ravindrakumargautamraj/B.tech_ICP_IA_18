import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Portfolio from '../src/models/Portfolio.js';
import Event from '../src/models/Event.js';
import { requireAuth } from '../src/middlewares/auth.middleware.js';
import { getPortfolioAnalytics } from '../src/services/analytics.service.js';
import { encryptToken, decryptToken } from '../src/utils/crypto.js';
import { stripMongoOperators } from '../src/middlewares/sanitize.middleware.js';
import { buildVisitorHash } from '../src/utils/visitorHash.js';

const TEST_SECRET = 'test-jwt-secret-member4';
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

describe('Member 4 — Security utilities', () => {
  it('encrypts and decrypts GitHub OAuth tokens with AES-256-GCM', () => {
    const cipher = encryptToken('gho_secret_token_123', TEST_ENC_KEY);
    assert.notEqual(cipher, 'gho_secret_token_123');
    assert.equal(cipher.split(':').length, 3);
    assert.equal(decryptToken(cipher, TEST_ENC_KEY), 'gho_secret_token_123');
  });

  it('strips MongoDB operator keys ($) and dotted keys in-place', () => {
    const payload = { email: 'a@b.com', $ne: 'x', nested: { 'a.b': 1, ok: 2 } };
    stripMongoOperators(payload);
    assert.equal(payload.$ne, undefined);
    assert.equal(payload.nested['a.b'], undefined);
    assert.equal(payload.nested.ok, 2);
  });

  it('hashes visitor identity deterministically per day without storing raw IP', () => {
    const req = { ip: '203.0.113.10', headers: { 'user-agent': 'Mozilla/5.0' } };
    const h1 = buildVisitorHash(req, new Date('2026-06-01T10:00:00Z'));
    const h2 = buildVisitorHash(req, new Date('2026-06-01T22:00:00Z'));
    const h3 = buildVisitorHash(req, new Date('2026-06-02T01:00:00Z'));
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
    assert.equal(h1.includes('203.0.113.10'), false);
  });
});

describe('Member 4 — Auth, Ownership 403, Slug 409, Public 404, Admin RBAC', () => {
  const originalFindOneUser = User.findOne;
  const originalFindByIdUser = User.findById;
  const originalFindByIdPortfolio = Portfolio.findById;
  const originalFindOnePortfolio = Portfolio.findOne;
  const originalFindPortfolio = Portfolio.find;
  const originalCreatePortfolio = Portfolio.create;
  const originalAggregateEvent = Event.aggregate;
  const prevSecret = process.env.JWT_SECRET;

  afterEach(() => {
    User.findOne = originalFindOneUser;
    User.findById = originalFindByIdUser;
    Portfolio.findById = originalFindByIdPortfolio;
    Portfolio.findOne = originalFindOnePortfolio;
    Portfolio.find = originalFindPortfolio;
    Portfolio.create = originalCreatePortfolio;
    Event.aggregate = originalAggregateEvent;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  it('returns 400 VALIDATION_ERROR in standard PS01 shape on invalid /auth/register', async () => {
    const res = await requestApp('POST', '/api/v1/auth/register', {
      body: { name: 'A', email: 'not-an-email', password: '123' }
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.success, false);
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(res.json.error.details));
  });

  it('returns 200 on POST /api/v1/auth/logout', async () => {
    const res = await requestApp('POST', '/api/v1/auth/logout');
    assert.equal(res.status, 200);
    assert.equal(res.json.success, true);
  });

  it('enforces ownership on PATCH /api/v1/portfolios/:id returning 403 FORBIDDEN for another creator', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const ownerId = new mongoose.Types.ObjectId();
    const attackerId = new mongoose.Types.ObjectId();
    const portfolioId = new mongoose.Types.ObjectId();

    Portfolio.findById = async () => ({
      _id: portfolioId,
      ownerId,
      slug: 'owner-slug'
    });

    const attackerToken = jwt.sign({ sub: String(attackerId), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('PATCH', `/api/v1/portfolios/${portfolioId}`, {
      headers: { Authorization: `Bearer ${attackerToken}` },
      body: { bio: 'Hacked bio' }
    });

    assert.equal(res.status, 403);
    assert.equal(res.json.success, false);
    assert.equal(res.json.error.code, 'FORBIDDEN');
  });

  it('returns 409 SLUG_TAKEN with 3 suggestions when slug already exists', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const userId = new mongoose.Types.ObjectId();
    const portfolioId = new mongoose.Types.ObjectId();

    let callCount = 0;
    Portfolio.findOne = () => {
      callCount += 1;
      if (callCount === 1) {
        return Promise.resolve({ _id: portfolioId, ownerId: userId, slug: 'old-slug' });
      }
      return {
        lean: async () => ({ _id: new mongoose.Types.ObjectId(), slug: 'rahul' })
      };
    };
    Portfolio.find = () => ({
      select: () => ({
        lean: async () => []
      })
    });

    const token = jwt.sign({ sub: String(userId), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('PATCH', '/api/v1/portfolios/me', {
      headers: { Authorization: `Bearer ${token}` },
      body: { slug: 'rahul' }
    });

    assert.equal(res.status, 409);
    assert.equal(res.json.error.code, 'SLUG_TAKEN');
    assert.equal(res.json.error.details.suggestions.length, 3);
  });

  it('returns 404 on GET /api/v1/public/portfolios/:slug for unpublished/missing portfolios', async () => {
    Portfolio.findOne = () => ({
      populate: () => ({
        lean: async () => null
      })
    });

    const res = await requestApp('GET', '/api/v1/public/portfolios/draft-user');
    assert.equal(res.status, 404);
    assert.equal(res.json.success, false);
  });

  it('blocks CREATOR role from /api/v1/admin/* with 403 FORBIDDEN', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const creatorToken = jwt.sign({ sub: String(new mongoose.Types.ObjectId()), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('GET', '/api/v1/admin/stats', {
      headers: { Authorization: `Bearer ${creatorToken}` }
    });
    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, 'FORBIDDEN');
  });

  it('requires takedown reason on PATCH /api/v1/admin/portfolios/:id', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    Portfolio.findById = async () => ({
      _id: new mongoose.Types.ObjectId(),
      status: 'PUBLISHED'
    });

    const adminToken = jwt.sign({ sub: String(new mongoose.Types.ObjectId()), role: 'ADMIN' }, TEST_SECRET);
    const res = await requestApp('PATCH', `/api/v1/admin/portfolios/${new mongoose.Types.ObjectId()}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { action: 'TAKE_DOWN' }
    });

    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
  });

  it('creates a draft portfolio on POST /api/v1/portfolios', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const userId = new mongoose.Types.ObjectId();

    Portfolio.findOne = () => ({ lean: async () => null });
    Portfolio.create = async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc });

    const token = jwt.sign({ sub: String(userId), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('POST', '/api/v1/portfolios', {
      headers: { Authorization: `Bearer ${token}` },
      body: { slug: 'new-creator' }
    });

    assert.equal(res.status, 201);
    assert.equal(res.json.success, true);
    assert.equal(res.json.data.slug, 'new-creator');
    assert.equal(res.json.data.status, 'DRAFT');
  });

  it('enforces ownership on DELETE /api/v1/portfolios/:id returning 403 for another creator', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const ownerId = new mongoose.Types.ObjectId();
    const attackerId = new mongoose.Types.ObjectId();
    const portfolioId = new mongoose.Types.ObjectId();

    Portfolio.findById = async () => ({
      _id: portfolioId,
      ownerId,
      deleteOne: async () => {}
    });

    const attackerToken = jwt.sign({ sub: String(attackerId), role: 'CREATOR' }, TEST_SECRET);
    const res = await requestApp('DELETE', `/api/v1/portfolios/${portfolioId}`, {
      headers: { Authorization: `Bearer ${attackerToken}` }
    });

    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, 'FORBIDDEN');
  });

  it('returns 401 INVALID_CREDENTIALS when login password is wrong', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const hash = await bcrypt.hash('CorrectPass@123', 4);
    User.findOne = () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(),
        name: 'Prakhar',
        email: 'prakhar@demo.com',
        passwordHash: hash,
        role: 'CREATOR',
        isActive: true
      })
    });

    const res = await requestApp('POST', '/api/v1/auth/login', {
      body: { email: 'prakhar@demo.com', password: 'WrongPassword!' }
    });

    assert.equal(res.status, 401);
    assert.equal(res.json.error.code, 'INVALID_CREDENTIALS');
  });

  it('returns 403 ACCOUNT_DISABLED when an inactive user attempts to login', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const hash = await bcrypt.hash('CorrectPass@123', 4);
    User.findOne = () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(),
        name: 'Disabled User',
        email: 'disabled@demo.com',
        passwordHash: hash,
        role: 'CREATOR',
        isActive: false
      })
    });

    const res = await requestApp('POST', '/api/v1/auth/login', {
      body: { email: 'disabled@demo.com', password: 'CorrectPass@123' }
    });

    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, 'ACCOUNT_DISABLED');
  });

  it('blocks deactivated users and revoked tokenVersion when requireAuth checks DB', async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    const uid = new mongoose.Types.ObjectId();
    const token = jwt.sign({ sub: String(uid), role: 'CREATOR', tokenVersion: 0 }, TEST_SECRET);

    const makeMockRes = () => {
      const r = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
      return r;
    };

    User.findById = () => ({ select: () => ({ lean: async () => ({ _id: uid, role: 'CREATOR', isActive: false, tokenVersion: 0 }) }) });
    const resDisabled = makeMockRes();
    await requireAuth({ headers: { authorization: `Bearer ${token}` }, _forceDbAuthCheck: true }, resDisabled, () => {});
    assert.equal(resDisabled.statusCode, 403);
    assert.equal(resDisabled.body.error.code, 'ACCOUNT_DISABLED');

    User.findById = () => ({ select: () => ({ lean: async () => ({ _id: uid, role: 'CREATOR', isActive: true, tokenVersion: 1 }) }) });
    const resRevoked = makeMockRes();
    await requireAuth({ headers: { authorization: `Bearer ${token}` }, _forceDbAuthCheck: true }, resRevoked, () => {});
    assert.equal(resRevoked.statusCode, 401);
    assert.equal(resRevoked.body.error.code, 'TOKEN_REVOKED');

    User.findById = () => ({ select: () => ({ lean: async () => ({ _id: uid, role: 'ADMIN', isActive: true, tokenVersion: 0 }) }) });
    const reqPromoted = { headers: { authorization: `Bearer ${token}` }, _forceDbAuthCheck: true };
    let nextCalled = false;
    await requireAuth(reqPromoted, makeMockRes(), () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(reqPromoted.user.role, 'ADMIN');
  });

  it('applies date-range filter across all analytics aggregations', async () => {
    const matchStages = [];
    Event.aggregate = async (pipeline) => {
      matchStages.push(pipeline[0].$match);
      return [];
    };

    await getPortfolioAnalytics({ _id: new mongoose.Types.ObjectId(), projects: [] }, 7);
    assert.equal(matchStages.length, 4);
    for (const match of matchStages) {
      assert.ok(match.at && match.at.$gte instanceof Date);
    }
  });

  it('reports GitHub OAuth status and redirects browser errors instead of dumping raw JSON', async () => {
    const prevId = process.env.GITHUB_CLIENT_ID;
    const prevSecret = process.env.GITHUB_CLIENT_SECRET;
    const prevEnc = process.env.TOKEN_ENC_KEY;
    const prevClient = process.env.CLIENT_URL;

    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;
    delete process.env.TOKEN_ENC_KEY;
    process.env.CLIENT_URL = 'http://localhost:5173';

    try {
      const statusDisabled = await requestApp('GET', '/api/v1/auth/github/status');
      assert.equal(statusDisabled.status, 200);
      assert.equal(statusDisabled.json.data.enabled, false);

      const apiErr = await requestApp('GET', '/api/v1/auth/github');
      assert.equal(apiErr.status, 501);
      assert.equal(apiErr.json.error.code, 'OAUTH_NOT_CONFIGURED');

      const browserErr = await requestApp('GET', '/api/v1/auth/github', {
        headers: { accept: 'text/html,application/xhtml+xml' }
      });
      assert.equal(browserErr.status, 302);
      assert.match(browserErr.headers.location, /^http:\/\/localhost:5173\/login\?oauth_error=OAUTH_NOT_CONFIGURED/);

      process.env.GITHUB_CLIENT_ID = 'gh_client_id';
      process.env.GITHUB_CLIENT_SECRET = 'gh_client_secret';
      process.env.TOKEN_ENC_KEY = TEST_ENC_KEY;

      const statusEnabled = await requestApp('GET', '/api/v1/auth/github/status');
      assert.equal(statusEnabled.status, 200);
      assert.equal(statusEnabled.json.data.enabled, true);
    } finally {
      if (prevId === undefined) delete process.env.GITHUB_CLIENT_ID;
      else process.env.GITHUB_CLIENT_ID = prevId;
      if (prevSecret === undefined) delete process.env.GITHUB_CLIENT_SECRET;
      else process.env.GITHUB_CLIENT_SECRET = prevSecret;
      if (prevEnc === undefined) delete process.env.TOKEN_ENC_KEY;
      else process.env.TOKEN_ENC_KEY = prevEnc;
      if (prevClient === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = prevClient;
    }
  });
});
