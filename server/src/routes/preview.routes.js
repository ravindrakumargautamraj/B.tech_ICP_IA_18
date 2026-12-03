import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validateBody } from '../middlewares/validate.middleware.js';
import { generatePreviewPortfolio } from '../services/generation.service.js';

const router = Router();

const previewSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'GitHub username is required')
    .max(39, 'GitHub username must be at most 39 characters')
    .regex(/^[a-zA-Z0-9-]+$/, 'Invalid GitHub username format')
});

// PS01 Permission Matrix: Visitor preview is limited to 3 requests/hour per IP
export const previewIpLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'PREVIEW_RATE_LIMITED',
      message: 'Visitor preview limit reached (3/hour). Sign up for free to generate and edit anytime.'
    }
  }
});

router.post('/', previewIpLimiter, validateBody(previewSchema), async (req, res, next) => {
  try {
    const preview = await generatePreviewPortfolio(req.body.username);
    return res.json({
      success: true,
      data: preview
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
