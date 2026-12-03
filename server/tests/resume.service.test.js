import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildResumeHtml,
  generateResumePdf,
  normalizeResumeData
} from '../src/services/resume.service.js';

/**
 * Inspect raw PDF bytes for page count, clickable URI annotations,
 * and inflated text-stream contents (to verify selectable text & order).
 */
function inspectPdfBuffer(pdfBuffer) {
  const rawLatin1 = pdfBuffer.toString('latin1');

  // Count individual page objects (/Type /Page but not /Type /Pages)
  const pageObjects = rawLatin1.match(/\/Type\s*\/Page\b(?!s)/g) || [];

  // Extract URI link annotations
  const uris = [];
  const uriRegex = /\/URI\s*\(([^)]+)\)/g;
  let match;
  while ((match = uriRegex.exec(rawLatin1)) !== null) {
    uris.push(match[1]);
  }

  // Inflate FlateDecode streams to inspect selectable PDF text operators
  const streamChunks = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  while ((match = streamRegex.exec(rawLatin1)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    try {
      streamChunks.push(zlib.inflateSync(rawStream).toString('latin1'));
    } catch {
      streamChunks.push(rawStream.toString('latin1'));
    }
  }
  const decodedContent = streamChunks.join('\n');

  // Extract text from TJ arrays and Tj strings without splitting kerned words
  const extractedLines = [];
  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  while ((match = tjArrayRegex.exec(decodedContent)) !== null) {
    const lineParts = [];
    const tokenRegex = /<([0-9a-fA-F]+)>|\((?:\\.|[^\\()])*\)/g;
    let tok;
    while ((tok = tokenRegex.exec(match[1])) !== null) {
      if (tok[1]) {
        lineParts.push(Buffer.from(tok[1], 'hex').toString('latin1'));
      } else {
        lineParts.push(tok[0].slice(1, -1).replace(/\\([()\\])/g, '$1'));
      }
    }
    extractedLines.push(lineParts.join(''));
  }

  const extractedText = extractedLines.join('\n');

  return {
    pageCount: pageObjects.length,
    uris,
    extractedText
  };
}

describe('resume.service — ATS-friendly one-page PDF & HTML', () => {
  it('filters hidden projects, sorts by order, and strips HTML in normalized resume data and HTML output', () => {
    const portfolio = {
      name: '<b>Ananya</b> Sharma',
      headline: { value: 'Backend & Distributed Systems Engineer', isEdited: true },
      bio: { value: 'Builds resilient APIs and developer tools.', isEdited: true },
      email: 'ananya@example.com',
      location: 'Pune',
      githubUsername: 'ananya-dev',
      projects: [
        {
          title: 'Second Visible',
          description: { value: 'Ordered second.', isEdited: false },
          tags: ['Node.js'],
          repoUrl: 'https://github.com/ananya-dev/second',
          visible: true,
          order: 2
        },
        {
          title: 'Secret Hidden Repo',
          description: { value: 'Must not appear anywhere.', isEdited: true },
          tags: ['Rust'],
          liveUrl: 'https://secret.example.com',
          repoUrl: 'https://github.com/ananya-dev/secret',
          visible: false,
          order: 0
        },
        {
          title: 'First Visible',
          description: { value: 'Ordered first <script>alert(1)</script>.', isEdited: true },
          tags: ['TypeScript', 'Redis'],
          liveUrl: 'https://first.example.com',
          repoUrl: 'https://github.com/ananya-dev/first',
          visible: true,
          order: 1
        }
      ]
    };

    const normalized = normalizeResumeData(portfolio);
    assert.deepEqual(
      normalized.projects.map((p) => p.title),
      ['First Visible', 'Second Visible']
    );

    const html = buildResumeHtml(portfolio);
    assert.ok(html.includes('Ananya Sharma'));
    assert.ok(html.includes('First Visible'));
    assert.ok(html.includes('Second Visible'));
    assert.equal(html.includes('Secret Hidden Repo'), false);
    assert.equal(html.includes('Must not appear anywhere'), false);
    assert.equal(html.includes('<script>'), false);
    assert.ok(html.indexOf('First Visible') < html.indexOf('Second Visible'));
  });

  it('generates real single-page PDF bytes with selectable text, clickable links, and no hidden projects', async () => {
    const portfolio = {
      name: 'Kabir Mehta',
      headline: { value: 'Full-Stack Engineer', isEdited: true },
      bio: { value: 'Full-stack developer building TypeScript web apps and automated developer tools.', isEdited: true },
      email: 'kabir@example.com',
      location: 'Delhi',
      githubUsername: 'kabir-dev',
      website: 'https://kabir.dev',
      projects: [
        {
          title: 'Beta Project',
          description: { value: 'Analytics pipeline with FastAPI and Redis.', isEdited: false },
          tags: ['Python', 'FastAPI', 'Redis'],
          repoUrl: 'https://github.com/kabir-dev/beta',
          visible: true,
          order: 2
        },
        {
          title: 'Hidden Archive',
          description: { value: 'Private draft that should never render.', isEdited: false },
          tags: ['PHP'],
          liveUrl: 'https://hidden-should-not-exist.dev',
          repoUrl: 'https://github.com/kabir-dev/hidden',
          visible: false,
          order: 0
        },
        {
          title: 'Alpha Project',
          description: { value: 'Real-time portfolio builder with Next.js and MongoDB.', isEdited: true },
          tags: ['Next.js', 'MongoDB'],
          liveUrl: 'https://alpha-demo.dev',
          repoUrl: 'https://github.com/kabir-dev/alpha',
          visible: true,
          order: 1
        }
      ],
      sections: [
        {
          type: 'EXPERIENCE',
          items: [
            { title: 'Software Intern', company: 'Acme Labs', period: '2025', description: 'Built REST APIs.' }
          ]
        }
      ]
    };

    const pdfBuffer = await generateResumePdf(portfolio);
    assert.ok(Buffer.isBuffer(pdfBuffer));
    assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');

    const inspected = inspectPdfBuffer(pdfBuffer);
    assert.equal(inspected.pageCount, 1);

    // Selectable text includes profile & visible projects in order
    assert.ok(inspected.extractedText.includes('Kabir Mehta'));
    assert.ok(inspected.extractedText.includes('Alpha Project'));
    assert.ok(inspected.extractedText.includes('Beta Project'));
    assert.ok(inspected.extractedText.indexOf('Alpha Project') < inspected.extractedText.indexOf('Beta Project'));

    // Hidden project text & links are completely absent
    assert.equal(inspected.extractedText.includes('Hidden Archive'), false);
    assert.equal(inspected.extractedText.includes('Private draft'), false);
    assert.equal(inspected.uris.includes('https://hidden-should-not-exist.dev'), false);
    assert.equal(inspected.uris.includes('https://github.com/kabir-dev/hidden'), false);

    // Clickable links are present for contact + visible projects
    assert.ok(inspected.uris.includes('mailto:kabir@example.com'));
    assert.ok(inspected.uris.includes('https://alpha-demo.dev/'));
    assert.ok(inspected.uris.includes('https://github.com/kabir-dev/alpha'));
    assert.ok(inspected.uris.includes('https://github.com/kabir-dev/beta'));
  });

  it('stays strictly one page even with a very long portfolio sample', async () => {
    const longProjects = Array.from({ length: 14 }, (_, idx) => ({
      title: `Long Project ${idx + 1}`,
      description: {
        value: `Comprehensive full-stack platform number ${idx + 1} with real-time synchronization, caching, automated pipelines, and analytics dashboards. `.repeat(
          2
        ),
        isEdited: false
      },
      tags: ['TypeScript', 'React', 'Node.js', 'MongoDB', 'Docker'],
      liveUrl: `https://project-${idx + 1}.example.com`,
      repoUrl: `https://github.com/long-user/project-${idx + 1}`,
      visible: true,
      order: idx
    }));

    const longPortfolio = {
      name: 'Siddharth Rao',
      headline: { value: 'Senior Full-Stack & Cloud Systems Engineer', isEdited: false },
      bio: {
        value: 'Experienced developer crafting scalable backend APIs, developer tooling, and cloud-native web apps. '.repeat(
          6
        ),
        isEdited: false
      },
      email: 'siddharth@example.com',
      location: 'Hyderabad, India',
      githubUsername: 'sid-rao',
      website: 'https://sidrao.dev',
      projects: longProjects,
      sections: [
        {
          type: 'EXPERIENCE',
          items: [
            { title: 'Backend Engineer', company: 'CloudScale', period: '2024-2026', description: 'Built microservices.' },
            { title: 'SDE Intern', company: 'DevTools Inc', period: '2023', description: 'Improved CI pipelines.' }
          ]
        },
        {
          type: 'EDUCATION',
          items: [
            { title: 'B.Tech in Computer Science', school: 'IIIT', period: '2022-2026', detail: 'CGPA 9.1' }
          ]
        }
      ]
    };

    const pdfBuffer = await generateResumePdf(longPortfolio);
    assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');

    const inspected = inspectPdfBuffer(pdfBuffer);
    assert.equal(inspected.pageCount, 1);
    assert.ok(inspected.extractedText.includes('Siddharth Rao'));
    assert.ok(inspected.extractedText.includes('Long Project 1'));
  });
});
