import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import githubRoutes from './routes/github.routes.js';
import generationRoutes from './routes/generation.routes.js';
import previewRoutes from './routes/preview.routes.js';
import authRoutes from './routes/auth.routes.js';
import portfolioRoutes from './routes/portfolio.routes.js';
import publicRoutes, { templateRouter } from './routes/public.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { mongoSanitize } from './middlewares/sanitize.middleware.js';
import { sendError } from './utils/apiError.js';

const app = express();
app.set('trust proxy', 1);

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'https://b-tech-icp-ia-18.vercel.app'
];

function getAllowedOrigins() {
  const configured = String(process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (getAllowedOrigins().has(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(mongoSanitize);

app.use('/api/v1', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many auth requests, try again later' } }
});

app.get('/', (_req, res) =>
  res.json({
    success: true,
    data: { service: 'DevFolio AI API', status: 'ok', health: '/api/v1/health' },
    message: 'GitHub Portfolio Generator API is running'
  })
);
app.get('/api/v1/health', (_req, res) => res.json({ success: true, data: { status: 'ok' }, message: 'API is healthy' }));

app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1/github', githubRoutes);
app.use('/api/v1/generations', generationRoutes);
app.use('/api/v1/preview', previewRoutes);
app.use('/api/v1/portfolios', portfolioRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/v1/templates', templateRouter);
app.use('/api/v1/admin', adminRoutes);

app.use((_req, res) => {
  return sendError(res, 404, 'NOT_FOUND', 'Endpoint not found');
});

app.use((err, _req, res, _next) => {
  if (err?.name === 'CastError') {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid resource identifier');
  }
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({ path: e.path, message: e.message }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }
  if (err?.code === 11000) {
    return sendError(res, 409, 'CONFLICT', 'A record with that unique value already exists');
  }
  const status = err.status || 500;
  const code = err.code || (status === 400 ? 'VALIDATION_ERROR' : 'SERVER_ERROR');
  const message = status >= 500 ? 'Internal server error' : err.message || 'Request failed';
  if (status >= 500) console.error(err);
  return sendError(res, status, code, message, err.details);
});

export default app;
