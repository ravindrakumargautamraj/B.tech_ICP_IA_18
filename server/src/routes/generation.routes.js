import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import Generation from '../models/Generation.js';
import { requireAuth, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { sendError } from '../utils/apiError.js';
import { initSse, sendSseEvent } from '../utils/sse.js';
import { getJobBus, startGenerationJob } from '../services/generation.service.js';

const router = Router();

const startGenerationSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'GitHub username is required')
    .max(39, 'GitHub username must be at most 39 characters')
    .regex(/^[a-zA-Z0-9-]+$/, 'Invalid GitHub username format')
});

const generationLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 20,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many generation requests, please try again later' }
  }
});

router.post(
  '/',
  requireAuth,
  requireRole('CREATOR'),
  generationLimiter,
  validateBody(startGenerationSchema),
  async (req, res, next) => {
    try {
      const result = await startGenerationJob({
        userId: req.user.id,
        username: req.body.username
      });
      return res.status(202).json({
        success: true,
        data: result,
        message: 'Portfolio generation started'
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/:jobId/stream', requireAuth, async (req, res, next) => {
  try {
    const generation = await Generation.findById(req.params.jobId).lean();
    if (!generation) {
      return sendError(res, 404, 'GENERATION_NOT_FOUND', 'Generation job not found');
    }
    if (req.user.role !== 'ADMIN' && String(generation.userId) !== String(req.user.id)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to view this generation stream');
    }

    initSse(res);

    const bus = getJobBus(req.params.jobId);
    if (bus) {
      for (const entry of bus.events) {
        sendSseEvent(res, entry.event, entry.data);
      }
      if (bus.done) {
        return res.end();
      }

      const onEvent = (entry) => {
        sendSseEvent(res, entry.event, entry.data);
        if (entry.event === 'complete' || entry.event === 'error') {
          cleanup();
          res.end();
        }
      };

      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(': ping\n\n');
      }, 15_000);

      const cleanup = () => {
        clearInterval(heartbeat);
        bus.emitter.off('sse', onEvent);
      };

      bus.emitter.on('sse', onEvent);
      req.on('close', cleanup);
      return undefined;
    }

    // Fallback when reconnecting after job finished (or bus already expired)
    for (const step of generation.steps || []) {
      sendSseEvent(res, 'step', step);
    }
    if (generation.status === 'COMPLETED') {
      sendSseEvent(res, 'complete', {
        portfolioId: generation.portfolioId ? String(generation.portfolioId) : null,
        githubCalls: generation.githubCalls || 0,
        cacheHits: generation.cacheHits || 0
      });
    } else if (generation.status === 'FAILED') {
      sendSseEvent(res, 'error', {
        code: 'GENERATION_FAILED',
        message: generation.error || 'Generation failed'
      });
    }
    return res.end();
  } catch (err) {
    return next(err);
  }
});

export default router;
