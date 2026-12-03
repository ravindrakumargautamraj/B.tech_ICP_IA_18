import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import githubRoutes from './routes/github.routes.js';
import authRoutes from './routes/auth.routes.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/v1', rateLimit({ windowMs: 60_000, limit: 120 }));
app.get('/api/v1/health', (_req, res) => res.json({ success: true, message: 'API is healthy' }));
app.use('/api/v1/github', githubRoutes);
app.use('/api/v1/auth', authRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ success: false, message: err.message || 'Internal server error' });
});
export default app;
