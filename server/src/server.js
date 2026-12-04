import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';
import Template from './models/Template.js';

const DEFAULT_TEMPLATES = [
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

async function ensureDefaultTemplates() {
  const count = await Template.countDocuments();
  if (count === 0) {
    await Template.insertMany(DEFAULT_TEMPLATES);
  }
}

const PORT = process.env.PORT || 5000;
connectDB()
  .then(async () => {
    await ensureDefaultTemplates();
    app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
