import { Router } from 'express';
import { z } from 'zod';
import Portfolio from '../models/Portfolio.js';
import { requireAuth, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { sendError } from '../utils/apiError.js';
import { getPortfolioAnalytics } from '../services/analytics.service.js';
import { syncMyPortfolio } from '../services/sync.service.js';

const router = Router();
router.use(requireAuth, requireRole('CREATOR'));

const SLUG_REGEX = /^[a-z0-9-]{3,30}$/;

const editableFieldSchema = z.union([
  z.string().max(1000),
  z.object({
    value: z.string().max(1000),
    isEdited: z.boolean().optional()
  })
]);

const projectInputSchema = z.object({
  _id: z.string().optional(),
  repoId: z.string().nullable().optional(),
  title: z.string().trim().min(1, 'Project title is required').max(120),
  description: editableFieldSchema.optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional(),
  liveUrl: z.string().trim().max(500).optional(),
  repoUrl: z.string().trim().max(500).optional(),
  image: z.string().trim().max(500).optional(),
  visible: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
  score: z.number().optional(),
  stars: z.number().int().min(0).optional(),
  language: z.string().trim().max(50).optional(),
  isMissing: z.boolean().optional()
});

const sectionInputSchema = z.object({
  type: z.enum(['EXPERIENCE', 'EDUCATION', 'ACHIEVEMENT', 'SKILLS', 'LINKS']),
  items: z.array(z.any()).max(50)
});

const updatePortfolioSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(SLUG_REGEX, 'Slug must be 3-30 lowercase letters, numbers, or hyphens').optional(),
  profile: z
    .object({
      name: z.string().trim().max(100).optional(),
      avatarUrl: z.string().trim().max(500).optional(),
      location: z.string().trim().max(120).optional(),
      blog: z.string().trim().max(500).optional(),
      githubUsername: z.string().trim().max(60).optional()
    })
    .optional(),
  headline: editableFieldSchema.optional(),
  bio: editableFieldSchema.optional(),
  projects: z.array(projectInputSchema).max(100).optional(),
  sections: z.array(sectionInputSchema).max(10).optional(),
  templateId: z.string().trim().min(1).max(40).optional(),
  theme: z
    .object({
      accent: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a hex color').optional(),
      mode: z.enum(['light', 'dark']).optional(),
      fontPair: z.string().trim().min(1).max(40).optional()
    })
    .optional()
});

const publishSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(SLUG_REGEX, 'Slug must be 3-30 lowercase letters, numbers, or hyphens').optional()
});

function toEditableField(input, existing = { value: '', isEdited: false }) {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    return {
      value: trimmed,
      isEdited: trimmed !== (existing?.value || '') ? true : Boolean(existing?.isEdited)
    };
  }
  return {
    value: String(input.value || '').trim(),
    isEdited: input.isEdited !== undefined ? Boolean(input.isEdited) : true
  };
}

/**
 * Generate 3 unique available slug suggestions when a slug collides.
 */
export async function suggestAvailableSlugs(baseSlug) {
  const cleanBase = baseSlug.replace(/[^a-z0-9-]/g, '-').slice(0, 22).replace(/^-+|-+$/g, '') || 'portfolio';
  const candidates = [
    `${cleanBase}-dev`,
    `${cleanBase}-io`,
    `${cleanBase}-1`,
    `${cleanBase}-2`,
    `${cleanBase}-${new Date().getUTCFullYear()}`
  ].filter((s) => SLUG_REGEX.test(s));

  const existing = await Portfolio.find({ slug: { $in: candidates } }).select('slug').lean();
  const takenSet = new Set(existing.map((doc) => doc.slug));
  return candidates.filter((c) => !takenSet.has(c)).slice(0, 3);
}

async function applyPortfolioPatch(portfolio, payload, res) {
  if (payload.slug && payload.slug !== portfolio.slug) {
    const collision = await Portfolio.findOne({
      slug: payload.slug,
      _id: { $ne: portfolio._id }
    }).lean();

    if (collision) {
      const suggestions = await suggestAvailableSlugs(payload.slug);
      return sendError(res, 409, 'SLUG_TAKEN', `Slug "${payload.slug}" is already taken`, { suggestions });
    }
    portfolio.slug = payload.slug;
  }

  if (payload.profile) {
    portfolio.profile = {
      ...(portfolio.profile?.toObject ? portfolio.profile.toObject() : portfolio.profile || {}),
      ...payload.profile
    };
  }

  if (payload.headline !== undefined) {
    portfolio.headline = toEditableField(payload.headline, portfolio.headline);
  }

  if (payload.bio !== undefined) {
    portfolio.bio = toEditableField(payload.bio, portfolio.bio);
  }

  if (payload.projects !== undefined) {
    const existingByKey = new Map();
    for (const p of portfolio.projects || []) {
      if (p._id) existingByKey.set(String(p._id), p);
      if (p.repoId) existingByKey.set(`repo:${p.repoId}`, p);
    }

    portfolio.projects = payload.projects.map((proj, index) => {
      const prev =
        (proj._id ? existingByKey.get(String(proj._id)) : null) ||
        (proj.repoId ? existingByKey.get(`repo:${proj.repoId}`) : null);

      return {
        ...(proj._id ? { _id: proj._id } : {}),
        repoId: proj.repoId ?? null,
        title: proj.title,
        description:
          proj.description !== undefined
            ? toEditableField(proj.description, prev?.description)
            : prev?.description || { value: '', isEdited: false },
        tags: proj.tags ?? prev?.tags ?? [],
        liveUrl: proj.liveUrl ?? prev?.liveUrl ?? '',
        repoUrl: proj.repoUrl ?? prev?.repoUrl ?? '',
        image: proj.image ?? prev?.image ?? '',
        visible: proj.visible !== undefined ? proj.visible : prev?.visible ?? true,
        order: proj.order !== undefined ? proj.order : index,
        score: proj.score ?? prev?.score ?? 0,
        stars: proj.stars ?? prev?.stars ?? 0,
        language: proj.language ?? prev?.language ?? '',
        isMissing: proj.isMissing ?? prev?.isMissing ?? false
      };
    });
  }

  if (payload.sections !== undefined) {
    portfolio.sections = payload.sections;
  }

  if (payload.templateId !== undefined) {
    portfolio.templateId = payload.templateId;
  }

  if (payload.theme) {
    portfolio.theme = {
      ...(portfolio.theme?.toObject ? portfolio.theme.toObject() : portfolio.theme || {}),
      ...payload.theme
    };
  }

  await portfolio.save();
  return res.json({ success: true, data: portfolio });
}

function deriveDefaultSlug(payload, userId) {
  const raw = payload.slug || payload.profile?.githubUsername || payload.profile?.name || `user-${String(userId).slice(-6)}`;
  const cleaned = String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return SLUG_REGEX.test(cleaned) ? cleaned : `user-${String(userId).slice(-8)}`.slice(0, 30);
}

router.post('/', validateBody(updatePortfolioSchema), async (req, res, next) => {
  try {
    const existing = await Portfolio.findOne({ ownerId: req.user.id }).lean();
    if (existing) {
      return sendError(res, 409, 'PORTFOLIO_EXISTS', 'A portfolio already exists for this account');
    }

    const slug = deriveDefaultSlug(req.body, req.user.id);
    const collision = await Portfolio.findOne({ slug }).lean();
    if (collision) {
      const suggestions = await suggestAvailableSlugs(slug);
      return sendError(res, 409, 'SLUG_TAKEN', `Slug "${slug}" is already taken`, { suggestions });
    }

    const portfolio = await Portfolio.create({
      ownerId: req.user.id,
      slug,
      status: 'DRAFT',
      profile: req.body.profile || {},
      headline: req.body.headline !== undefined ? toEditableField(req.body.headline) : { value: '', isEdited: false },
      bio: req.body.bio !== undefined ? toEditableField(req.body.bio) : { value: '', isEdited: false },
      projects: (req.body.projects || []).map((p, idx) => ({
        ...p,
        repoId: p.repoId ?? null,
        description: p.description !== undefined ? toEditableField(p.description) : { value: '', isEdited: false },
        order: p.order ?? idx
      })),
      sections: req.body.sections || [],
      templateId: req.body.templateId || 'minimal',
      theme: req.body.theme || { accent: '#4F46E5', mode: 'dark', fontPair: 'sans' }
    });

    return res.status(201).json({ success: true, data: portfolio });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.id }).populate('snapshotId').lean();
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    return res.json({ success: true, data: portfolio });
  } catch (err) {
    return next(err);
  }
});

router.patch('/me', validateBody(updatePortfolioSchema), async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.id });
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    return await applyPortfolioPatch(portfolio, req.body, res);
  } catch (err) {
    return next(err);
  }
});

router.post('/me/sync', async (req, res, next) => {
  try {
    const result = await syncMyPortfolio(req.user.id);
    return res.json({
      success: true,
      data: result.portfolio,
      meta: result.summary,
      message: 'Portfolio synced with GitHub'
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/me/publish', validateBody(publishSchema), async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.id });
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    if (portfolio.status === 'TAKEN_DOWN') {
      return sendError(res, 403, 'PORTFOLIO_TAKEN_DOWN', 'This portfolio was taken down by an administrator');
    }

    const targetSlug = req.body.slug || portfolio.slug;
    const collision = await Portfolio.findOne({
      slug: targetSlug,
      _id: { $ne: portfolio._id }
    }).lean();

    if (collision) {
      const suggestions = await suggestAvailableSlugs(targetSlug);
      return sendError(res, 409, 'SLUG_TAKEN', `Slug "${targetSlug}" is already taken`, { suggestions });
    }

    portfolio.slug = targetSlug;
    portfolio.status = 'PUBLISHED';
    await portfolio.save();

    return res.json({ success: true, data: portfolio, message: 'Portfolio published' });
  } catch (err) {
    return next(err);
  }
});

router.post('/me/unpublish', async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.id });
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    if (portfolio.status === 'TAKEN_DOWN') {
      return sendError(res, 403, 'PORTFOLIO_TAKEN_DOWN', 'This portfolio was taken down by an administrator');
    }

    portfolio.status = 'READY';
    await portfolio.save();
    return res.json({ success: true, data: portfolio, message: 'Portfolio unpublished' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me/analytics', async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.id }).lean();
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }

    const days = Math.min(180, Math.max(1, Number(req.query.days) || 30));
    const analytics = await getPortfolioAnalytics(portfolio, days);
    return res.json({ success: true, data: analytics });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', validateBody(updatePortfolioSchema), async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findById(req.params.id);
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }
    if (String(portfolio.ownerId) !== String(req.user.id)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to edit this portfolio');
    }
    return await applyPortfolioPatch(portfolio, req.body, res);
  } catch (err) {
    return next(err);
  }
});

router.delete('/me', async (req, res, next) => {
  try {
    const deleted = await Portfolio.findOneAndDelete({ ownerId: req.user.id }).lean();
    if (!deleted) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'No portfolio found for this account');
    }
    return res.json({ success: true, data: { id: String(deleted._id) }, message: 'Portfolio deleted' });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findById(req.params.id);
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }
    if (String(portfolio.ownerId) !== String(req.user.id)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to delete this portfolio');
    }
    await portfolio.deleteOne();
    return res.json({ success: true, data: { id: String(portfolio._id) }, message: 'Portfolio deleted' });
  } catch (err) {
    return next(err);
  }
});

export default router;
