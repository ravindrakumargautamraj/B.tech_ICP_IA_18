import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDescribeProjectPrompt,
  cleanReadmeExcerpt,
  describeProject
} from '../src/services/ai.service.js';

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
      return {
        ok: true,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        description: 'Real-time collaborative whiteboard with room sync and export.',
                        tags: ['React', 'Node.js', 'WebSockets']
                      })
                    }
                  ]
                }
              }
            ]
          };
        }
      };
    };

    const backendRepo = {
      name: 'sketch-sync',
      description: 'Whiteboard app',
      language: 'TypeScript',
      topics: ['canvas', 'websockets'],
      homepage: 'https://sketch-sync.dev',
      readmeExcerpt: '<h2>SketchSync</h2>\n[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)\nCollaborative drawing board built with WebSockets.'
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
  });

  it('limits explicit README argument to 6,000 characters in prompt', () => {
    const longReadme = 'Feature overview line. '.repeat(500); // > 11,000 chars
    const { cleanedReadme, prompt } = buildDescribeProjectPrompt(
      { name: 'big-repo', language: 'Python', topics: ['fastapi'] },
      longReadme
    );

    assert.equal(cleanedReadme.length, 6000);
    assert.ok(prompt.includes('big-repo'));
    assert.ok(prompt.includes('fastapi'));
  });
});
