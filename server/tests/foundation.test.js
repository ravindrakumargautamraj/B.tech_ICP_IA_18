import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { z } from 'zod';
import app from '../src/app.js';
import Portfolio from '../src/models/Portfolio.js';
import Generation from '../src/models/Generation.js';
import Event from '../src/models/Event.js';
import ApiQuota from '../src/models/ApiQuota.js';
import Template from '../src/models/Template.js';
import { requireAuth, requireRole } from '../src/middlewares/auth.middleware.js';
import { validateBody } from '../src/middlewares/validate.middleware.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

describe('Backend foundation — Models', () => {
  it('validates Portfolio schema defaults, enums, and editable fields', () => {
    const doc = new Portfolio({
      ownerId: new mongoose.Types.ObjectId(),
      slug: '  Divyanshu-Dev  ',
      headline: { value: 'Full-Stack Developer', isEdited: true },
      bio: { value: 'Builds web apps.' },
      projects: [
        {
          repoId: '123',
          title: 'Demo',
          description: { value: 'Fast API', isEdited: false },
          tags: ['Node.js'],
          order: 0
        }
      ],
      sections: [{ type: 'SKILLS', items: ['TypeScript', 'MongoDB'] }]
    });

    const err = doc.validateSync();
    assert.equal(err, undefined);
    assert.equal(doc.slug, 'divyanshu-dev');
    assert.equal(doc.status, 'DRAFT');
    assert.equal(doc.templateId, 'minimal');
    assert.equal(doc.theme.accent, '#4F46E5');
    assert.equal(doc.theme.mode, 'dark');
    assert.equal(doc.theme.fontPair, 'sans');
    assert.equal(doc.bio.isEdited, false);
    assert.equal(doc.projects[0].visible, true);
    assert.equal(doc.projects[0].isMissing, false);
  });

  it('validates Generation, Event, ApiQuota, and Template schemas', () => {
    const gen = new Generation({
      userId: new mongoose.Types.ObjectId(),
      username: 'Aman-Codes',
      steps: [{ step: 'FETCH_PROFILE', status: 'done', ms: 120 }]
    });
    assert.equal(gen.validateSync(), undefined);
    assert.equal(gen.username, 'aman-codes');
    assert.equal(gen.status, 'RUNNING');
    assert.equal(gen.githubCalls, 0);

    const evt = new Event({
      portfolioId: new mongoose.Types.ObjectId(),
      type: 'RESUME_DOWNLOAD',
      visitorHash: 'hash123'
    });
    assert.equal(evt.validateSync(), undefined);

    const quota = new ApiQuota({ tokenType: 'APP', remaining: 4991 });
    assert.equal(quota.validateSync(), undefined);

    const tpl = new Template({ key: 'Bento', name: 'Bento Grid' });
    assert.equal(tpl.validateSync(), undefined);
    assert.equal(tpl.key, 'bento');
    assert.equal(tpl.isActive, true);
  });
});

describe('Backend foundation — Auth & Validation middlewares', () => {
  it('requireAuth returns 401 when token is missing or invalid, and attaches req.user when valid', () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'test-secret-for-unit-tests';

    try {
      // Missing header
      const resMissing = createMockRes();
      let nextCalled = false;
      requireAuth({ headers: {} }, resMissing, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(resMissing.statusCode, 401);
      assert.equal(resMissing.body.error.code, 'UNAUTHENTICATED');

      // Invalid token
      const resInvalid = createMockRes();
      requireAuth({ headers: { authorization: 'Bearer bad.token.here' } }, resInvalid, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, false);
      assert.equal(resInvalid.statusCode, 401);

      // Valid token
      const token = jwt.sign({ sub: 'user-123', role: 'CREATOR' }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const reqValid = { headers: { authorization: `Bearer ${token}` } };
      const resValid = createMockRes();
      requireAuth(reqValid, resValid, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(reqValid.user.id, 'user-123');
      assert.equal(reqValid.user.role, 'CREATOR');
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });

  it('requireRole returns 403 for disallowed role and calls next for allowed role', () => {
    const guardAdmin = requireRole('ADMIN');
    const res403 = createMockRes();
    let called = false;
    guardAdmin({ user: { id: 'u1', role: 'CREATOR' } }, res403, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(res403.statusCode, 403);
    assert.equal(res403.body.error.code, 'FORBIDDEN');

    const resOk = createMockRes();
    guardAdmin({ user: { id: 'a1', role: 'ADMIN' } }, resOk, () => {
      called = true;
    });
    assert.equal(called, true);
  });

  it('validateBody returns 400 VALIDATION_ERROR on invalid body and parses valid body', () => {
    const schema = z.object({
      username: z.string().trim().min(1)
    });
    const middleware = validateBody(schema);

    const resBad = createMockRes();
    let called = false;
    middleware({ body: { username: '' } }, resBad, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(resBad.statusCode, 400);
    assert.equal(resBad.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(resBad.body.error.details));

    const reqGood = { body: { username: '  rahul-dev  ' } };
    const resGood = createMockRes();
    middleware(reqGood, resGood, () => {
      called = true;
    });
    assert.equal(called, true);
    assert.equal(reqGood.body.username, 'rahul-dev');
  });
});

async function runAppRequest(method, url, headers = {}) {
  const socket = new PassThrough();
  socket.remoteAddress = '127.0.0.1';
  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = url;
  req.originalUrl = url;
  req.headers = headers;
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
      resolve({ status: res.statusCode, headers: responseHeaders, body: text ? JSON.parse(text) : null });
    };
    app.handle(req, res, reject);
  });
}

describe('Backend foundation — Root & CORS', () => {
  it('GET / returns 200 status payload instead of 404 NOT_FOUND', async () => {
    const res = await runAppRequest('GET', '/');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'ok');
    assert.equal(res.body.data.health, '/api/v1/health');
  });

  it('allows configured & deployed Vercel origin in CORS and omits untrusted origins', async () => {
    const allowed = await runAppRequest('GET', '/api/v1/health', {
      origin: 'https://b-tech-icp-ia-18.vercel.app'
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers['access-control-allow-origin'], 'https://b-tech-icp-ia-18.vercel.app');

    const blocked = await runAppRequest('GET', '/api/v1/health', {
      origin: 'https://untrusted.example.com'
    });
    assert.equal(blocked.headers['access-control-allow-origin'], undefined);
  });
});
