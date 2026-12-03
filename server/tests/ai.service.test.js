import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDescribeProjectPrompt,
  cleanReadmeExcerpt,
  describeProject,
  projectDescriptionSchema
} from '../src/services/ai.service.js';

function makeGeminiResponse(text) {
  return {
    ok: true,
    async json() {
      return {
        candidates: [{ content: { parts: [{ text }] } }]
      };
    }
  };
}

describe('ai.service — README cleaning & project descriptions', () => {
  it('strips badges, HTML tags/comments, and caps README excerpts at 6,000 characters', () => {
    const noisyReadme = [
      '<!-- hidden comment -->',
      '[![Build](https://img.shields.io/badge/build-passing-green)](https://ci.example.com)',
      '<h1>My App</h1>',
      '<p>Fast <strong>API</strong> &amp; dashboard.</p>',
      '![Architecture](https://example.com/arch.png)',
      'See [the docs](https://example.com/docs) for details.',
      'A'.repeat(7500)
    ].join('\n\n');

    const cleaned = cleanReadmeExcerpt(noisyReadme);
    assert.ok(cleaned.length <= 6000);
    assert.equal(cleaned.includes('<!--'), false);
    assert.equal(cleaned.includes('shields.io'), false);
    assert.equal(cleaned.includes('<h1>'), false);
    assert.equal(cleaned.includes('<strong>'), false);
    assert.equal(cleaned.includes('arch.png'), false);
    assert.ok(cleaned.includes('My App'));
    assert.ok(cleaned.includes('Fast API & dashboard.'));
    assert.ok(cleaned.includes('See the docs for details.'));
  });

  it('reuses backend-fetched repo.readmeExcerpt and metadata when building prompt and calling AI', async () => {
    const capturedRequests = [];
    const mockFetch = async (url, init) => {
      capturedRequests.push({ url, body: JSON.parse(init.body) });
      return makeGeminiResponse(
        JSON.stringify({
          description: 'Real-time collaborative whiteboard with room sync and export.',
          tags: ['React', 'Node.js', 'WebSockets']
        })
      );
    };

    const backendRepo = {
      name: 'sketch-sync',
      description: 'Whiteboard app',
      language: 'TypeScript',
      topics: ['canvas', 'websockets'],
      homepage: 'https://sketch-sync.dev',
      readmeExcerpt:
        '<h2>SketchSync</h2>\n[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)\nCollaborative drawing board built with WebSockets.'
    };

    const result = await describeProject(backendRepo, {
      apiKey: 'test-key-not-real',
      fetchFn: mockFetch
    });

    assert.equal(capturedRequests.length, 1);
    const sentPrompt = capturedRequests[0].body.contents[0].parts[0].text;
    assert.ok(sentPrompt.includes('sketch-sync'));
    assert.ok(sentPrompt.includes('TypeScript'));
    assert.ok(sentPrompt.includes('canvas, websockets'));
    assert.ok(sentPrompt.includes('Collaborative drawing board built with WebSockets.'));
    assert.equal(sentPrompt.includes('<h2>'), false);
    assert.equal(sentPrompt.includes('shields.io'), false);

    assert.equal(result.description, 'Real-time collaborative whiteboard with room sync and export.');
    assert.deepEqual(result.tags, ['React', 'Node.js', 'WebSockets']);
    assert.equal(result.source, 'ai');
    assert.equal(result.lowConfidence, false);
  });

  it('limits explicit README argument to 6,000 characters in prompt', () => {
    const longReadme = 'Feature overview line. '.repeat(500);
    const { cleanedReadme, prompt } = buildDescribeProjectPrompt(
      { name: 'big-repo', language: 'Python', topics: ['fastapi'] },
      longReadme
    );

    assert.equal(cleanedReadme.length, 6000);
    assert.ok(prompt.includes('big-repo'));
    assert.ok(prompt.includes('fastapi'));
  });
});

describe('ai.service — Zod validation, single retry & fallbacks', () => {
  it('retries once on invalid JSON and succeeds when the retry matches the Zod schema', async () => {
    let calls = 0;
    const mockFetch = async () => {
      calls += 1;
      if (calls === 1) {
        return makeGeminiResponse('{invalid json response');
      }
      return makeGeminiResponse(
        JSON.stringify({
          description: 'CLI task tracker with local JSON storage and tag filtering.',
          tags: ['Node.js', 'CLI']
        })
      );
    };

    const result = await describeProject(
      { name: 'task-cli', language: 'JavaScript', readmeExcerpt: 'Track tasks from terminal.' },
      { apiKey: 'test-key', fetchFn: mockFetch }
    );

    assert.equal(calls, 2);
    assert.equal(result.source, 'ai');
    assert.equal(result.description, 'CLI task tracker with local JSON storage and tag filtering.');
    assert.deepEqual(result.tags, ['Node.js', 'CLI']);
  });

  it('falls back after one retry when output repeatedly fails Zod validation', async () => {
    let calls = 0;
    const mockFetch = async () => {
      calls += 1;
      // Fails Zod: empty tags array and > 220 char description
      return makeGeminiResponse(
        JSON.stringify({
          description: 'D'.repeat(260),
          tags: []
        })
      );
    };

    const repo = {
      name: 'campus-bus-tracker',
      description: 'Live shuttle tracking web app for students.',
      language: 'TypeScript',
      topics: ['react', 'maps'],
      readmeExcerpt: 'Live shuttle tracking for campus.'
    };

    const result = await describeProject(repo, { apiKey: 'test-key', fetchFn: mockFetch });

    assert.equal(calls, 2);
    assert.equal(result.source, 'fallback');
    assert.equal(result.fallbackReason, 'invalid_ai_output');
    assert.equal(result.description, 'Live shuttle tracking web app for students.');
    assert.ok(result.tags.includes('TypeScript'));
    assert.ok(result.tags.includes('react'));
    assert.equal(projectDescriptionSchema.safeParse(result).success, true);
  });

  it('handles missing README by marking lowConfidence and producing valid output from metadata', async () => {
    let calls = 0;
    const mockFetch = async () => {
      calls += 1;
      return makeGeminiResponse(
        JSON.stringify({
          description: 'FastAPI microservice starter with Docker support and health checks.',
          tags: ['Python', 'FastAPI', 'Docker']
        })
      );
    };

    const result = await describeProject(
      {
        name: 'fastapi-docker-starter',
        description: '',
        language: 'Python',
        topics: ['fastapi', 'docker']
      },
      { apiKey: 'test-key', fetchFn: mockFetch }
    );

    assert.equal(calls, 1);
    assert.equal(result.source, 'ai');
    assert.equal(result.lowConfidence, true);
    assert.equal(projectDescriptionSchema.safeParse(result).success, true);
  });

  it('provides useful fallback text and tags when provider fails or API key is missing', async () => {
    const failingFetch = async () => ({
      ok: false,
      status: 503,
      async json() {
        return {};
      }
    });

    const repoNoDesc = {
      name: 'mongo-express-api',
      language: 'JavaScript',
      topics: ['express', 'mongodb']
    };

    const providerDown = await describeProject(repoNoDesc, {
      apiKey: 'test-key',
      fetchFn: failingFetch
    });
    assert.equal(providerDown.source, 'fallback');
    assert.equal(providerDown.fallbackReason, 'provider_error');
    assert.equal(providerDown.lowConfidence, true);
    assert.ok(providerDown.description.includes('mongo express api'));
    assert.ok(providerDown.tags.length >= 1 && providerDown.tags.length <= 5);
    assert.equal(projectDescriptionSchema.safeParse(providerDown).success, true);

    const missingKey = await describeProject(repoNoDesc, {
      apiKey: '',
      fetchFn: failingFetch
    });
    assert.equal(missingKey.source, 'fallback');
    assert.equal(missingKey.fallbackReason, 'missing_api_key');
    assert.ok(missingKey.tags.includes('JavaScript'));
    assert.equal(projectDescriptionSchema.safeParse(missingKey).success, true);
  });
});
