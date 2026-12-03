import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import User from '../src/models/User.js';
import Snapshot from '../src/models/Snapshot.js';
import Portfolio from '../src/models/Portfolio.js';
import Template from '../src/models/Template.js';
import Generation from '../src/models/Generation.js';
import Event from '../src/models/Event.js';
import ApiQuota from '../src/models/ApiQuota.js';

dotenv.config();

async function seed() {
  const isProd = process.env.NODE_ENV === 'production';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'Admin@123');
  const creatorPassword = process.env.SEED_CREATOR_PASSWORD || (isProd ? '' : 'Creator@123');
  if (!adminPassword || !creatorPassword) {
    throw new Error('SEED_ADMIN_PASSWORD and SEED_CREATOR_PASSWORD must be set in production');
  }

  await connectDB();

  const templatesData = [
    {
      key: 'minimal',
      name: 'Minimal Editorial',
      description: 'Clean white canvas with serif headings and distraction-free project showcase.',
      thumbnail: '/templates/minimal.png',
      isActive: true
    },
    {
      key: 'bento',
      name: 'Bento Grid',
      description: 'Modern grid cards with subtle gradients and visual project highlights.',
      thumbnail: '/templates/bento.png',
      isActive: true
    },
    {
      key: 'terminal',
      name: 'Developer Terminal',
      description: 'Monospace dark shell aesthetic with typed hero and command-line cards.',
      thumbnail: '/templates/terminal.png',
      isActive: true
    }
  ];

  for (const tpl of templatesData) {
    await Template.findOneAndUpdate({ key: tpl.key }, { $set: tpl }, { upsert: true, new: true });
  }

  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
  await User.findOneAndUpdate(
    { email: 'admin@demo.com' },
    {
      $set: {
        name: 'Platform Admin',
        email: 'admin@demo.com',
        passwordHash: adminPasswordHash,
        role: 'ADMIN',
        isActive: true
      }
    },
    { upsert: true, new: true }
  );

  const creatorPasswordHash = await bcrypt.hash(creatorPassword, 10);
  const demoCreators = [
    {
      name: 'Aman Verma',
      email: 'aman@demo.com',
      githubUsername: 'aman-codes',
      templateId: 'minimal',
      accent: '#4F46E5',
      mode: 'light',
      headline: 'Full-Stack MERN & Cloud Engineer',
      bio: 'Builds scalable web applications and developer tools using TypeScript, React, Node.js, and MongoDB.',
      location: 'Bengaluru, India',
      languages: { TypeScript: 320400, JavaScript: 145000, Python: 62000 },
      projects: [
        {
          repoId: '101',
          title: 'chat-app',
          description: { value: 'Real-time WebSocket team chat with room persistence, typing indicators, and JWT auth.', isEdited: false },
          tags: ['Node.js', 'Socket.io', 'React'],
          liveUrl: 'https://chat-demo.example.com',
          repoUrl: 'https://github.com/aman-codes/chat-app',
          visible: true,
          order: 0,
          score: 86,
          stars: 40,
          language: 'TypeScript'
        },
        {
          repoId: '102',
          title: 'dsa-notes',
          description: { value: 'Structured interview prep repository covering graphs, DP, and system design patterns.', isEdited: true },
          tags: ['Algorithms', 'TypeScript', 'Docs'],
          liveUrl: '',
          repoUrl: 'https://github.com/aman-codes/dsa-notes',
          visible: true,
          order: 1,
          score: 47,
          stars: 15,
          language: 'TypeScript'
        }
      ]
    },
    {
      name: 'Priya Sharma',
      email: 'priya@demo.com',
      githubUsername: 'priya-builds',
      templateId: 'bento',
      accent: '#10B981',
      mode: 'dark',
      headline: 'AI & Backend Systems Developer',
      bio: 'Designs LLM-backed APIs, vector search pipelines, and high-throughput Python and Node services.',
      location: 'Pune, India',
      languages: { Python: 410000, TypeScript: 195000, Go: 84000 },
      projects: [
        {
          repoId: '201',
          title: 'doc-rag-engine',
          description: { value: 'Hybrid semantic search and citation engine over technical PDFs using embeddings and FastAPI.', isEdited: false },
          tags: ['Python', 'FastAPI', 'Embeddings'],
          liveUrl: 'https://rag-demo.example.com',
          repoUrl: 'https://github.com/priya-builds/doc-rag-engine',
          visible: true,
          order: 0,
          score: 91,
          stars: 64,
          language: 'Python'
        },
        {
          repoId: '202',
          title: 'rate-guard',
          description: { value: 'Sliding-window Redis rate-limiting middleware for Express and Fastify microservices.', isEdited: false },
          tags: ['Redis', 'Node.js', 'TypeScript'],
          liveUrl: '',
          repoUrl: 'https://github.com/priya-builds/rate-guard',
          visible: true,
          order: 1,
          score: 74,
          stars: 29,
          language: 'TypeScript'
        }
      ]
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan@demo.com',
      githubUsername: 'rohan-cli',
      templateId: 'terminal',
      accent: '#A3E635',
      mode: 'dark',
      headline: 'Systems & DevOps Tooling Engineer',
      bio: 'Creates fast CLI utilities, container automation workflows, and observability dashboards.',
      location: 'Hyderabad, India',
      languages: { Go: 380000, Rust: 150000, Shell: 45000 },
      projects: [
        {
          repoId: '301',
          title: 'kube-pulse',
          description: { value: 'Lightweight terminal monitor for Kubernetes pod health, restarts, and resource spikes.', isEdited: false },
          tags: ['Go', 'Kubernetes', 'CLI'],
          liveUrl: 'https://kubepulse.example.com',
          repoUrl: 'https://github.com/rohan-cli/kube-pulse',
          visible: true,
          order: 0,
          score: 88,
          stars: 52,
          language: 'Go'
        },
        {
          repoId: '302',
          title: 'env-diff',
          description: { value: 'Zero-dependency CLI that validates .env files against .env.example schemas in CI.', isEdited: false },
          tags: ['Rust', 'CLI', 'CI/CD'],
          liveUrl: '',
          repoUrl: 'https://github.com/rohan-cli/env-diff',
          visible: true,
          order: 1,
          score: 72,
          stars: 24,
          language: 'Rust'
        }
      ]
    }
  ];

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 3600_000);

  for (const demo of demoCreators) {
    const user = await User.findOneAndUpdate(
      { email: demo.email },
      {
        $set: {
          name: demo.name,
          email: demo.email,
          passwordHash: creatorPasswordHash,
          githubUsername: demo.githubUsername,
          role: 'CREATOR',
          isActive: true
        }
      },
      { upsert: true, new: true }
    );

    const snapshot = await Snapshot.findOneAndUpdate(
      { githubUsername: demo.githubUsername },
      {
        $set: {
          githubUsername: demo.githubUsername,
          profile: {
            name: demo.name,
            login: demo.githubUsername,
            bio: demo.bio,
            avatarUrl: `https://avatars.githubusercontent.com/${demo.githubUsername}`,
            location: demo.location,
            publicRepos: demo.projects.length
          },
          repos: demo.projects.map((p) => ({
            id: p.repoId,
            name: p.title,
            description: p.description.value,
            homepage: p.liveUrl,
            stars: p.stars,
            language: p.language,
            topics: p.tags,
            isFork: false,
            archived: false,
            pushedAt: now
          })),
          languages: demo.languages,
          fetchedAt: now,
          expiresAt
        }
      },
      { upsert: true, new: true }
    );

    const portfolio = await Portfolio.findOneAndUpdate(
      { ownerId: user._id },
      {
        $set: {
          ownerId: user._id,
          slug: demo.githubUsername,
          status: 'PUBLISHED',
          profile: {
            name: demo.name,
            avatarUrl: `https://avatars.githubusercontent.com/${demo.githubUsername}`,
            location: demo.location,
            blog: '',
            githubUsername: demo.githubUsername
          },
          headline: { value: demo.headline, isEdited: false },
          bio: { value: demo.bio, isEdited: false },
          languages: demo.languages,
          projects: demo.projects,
          sections: [
            { type: 'SKILLS', items: Object.keys(demo.languages) },
            {
              type: 'EXPERIENCE',
              items: [{ title: 'Software Engineer Intern', company: 'TechLabs', period: '2025', description: 'Built full-stack APIs and React UIs.' }]
            }
          ],
          templateId: demo.templateId,
          theme: { accent: demo.accent, mode: demo.mode, fontPair: 'sans' },
          snapshotId: snapshot._id,
          lastSyncedAt: now
        }
      },
      { upsert: true, new: true }
    );

    const existingGen = await Generation.findOne({ userId: user._id, username: demo.githubUsername });
    if (!existingGen) {
      await Generation.create({
        userId: user._id,
        username: demo.githubUsername,
        status: 'COMPLETED',
        steps: [
          { step: 'FETCH_PROFILE', status: 'done', ms: 380 },
          { step: 'FETCH_REPOS', status: 'done', ms: 620 },
          { step: 'AI_DESCRIBE', status: 'done', ms: 1450 }
        ],
        githubCalls: 9,
        cacheHits: 0,
        aiTokens: 840,
        portfolioId: portfolio._id,
        startedAt: new Date(now.getTime() - 3600_000),
        finishedAt: new Date(now.getTime() - 3597_000)
      });
    }

    const existingEvents = await Event.countDocuments({ portfolioId: portfolio._id });
    if (existingEvents === 0) {
      await Event.insertMany([
        { portfolioId: portfolio._id, type: 'VIEW', referrer: 'github.com', visitorHash: `seed-${demo.githubUsername}-1`, at: new Date(now.getTime() - 2 * 86400_000) },
        { portfolioId: portfolio._id, type: 'VIEW', referrer: 'linkedin.com', visitorHash: `seed-${demo.githubUsername}-2`, at: new Date(now.getTime() - 86400_000) },
        { portfolioId: portfolio._id, type: 'VIEW', referrer: 'direct', visitorHash: `seed-${demo.githubUsername}-3`, at: now },
        { portfolioId: portfolio._id, type: 'RESUME_DOWNLOAD', referrer: 'direct', visitorHash: `seed-${demo.githubUsername}-2`, at: now },
        { portfolioId: portfolio._id, type: 'PROJECT_CLICK', projectId: demo.projects[0].repoId, referrer: 'direct', visitorHash: `seed-${demo.githubUsername}-1`, at: now }
      ]);
    }
  }

  const quotaCount = await ApiQuota.countDocuments();
  if (quotaCount === 0) {
    await ApiQuota.insertMany([
      { tokenType: 'APP', remaining: 5000, resetAt: new Date(now.getTime() + 3600_000), sampledAt: new Date(now.getTime() - 1800_000) },
      { tokenType: 'APP', remaining: 4991, resetAt: new Date(now.getTime() + 3600_000), sampledAt: now }
    ]);
  }

  console.log('Seed completed: 1 admin, 3 creators/portfolios, 3 templates, sample analytics & quota.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
