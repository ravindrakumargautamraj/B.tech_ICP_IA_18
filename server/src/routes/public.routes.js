import { Router } from 'express';
import { z } from 'zod';
import Portfolio from '../models/Portfolio.js';
import Template from '../models/Template.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { sendError } from '../utils/apiError.js';
import { recordPortfolioEvent } from '../services/analytics.service.js';
import { generateResumePdf } from '../services/resume.service.js';

const router = Router();

const eventSchema = z.object({
  type: z.enum(['VIEW', 'RESUME_DOWNLOAD', 'PROJECT_CLICK']),
  projectId: z.string().trim().max(100).optional(),
  referrer: z.string().trim().max(300).optional()
});

router.get('/portfolios/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const portfolio = await Portfolio.findOne({ slug, status: 'PUBLISHED' })
      .populate('snapshotId', 'languages contributions fetchedAt')
      .lean();

    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }

    await recordPortfolioEvent({
      portfolioId: portfolio._id,
      type: 'VIEW',
      req
    });

    const visibleProjects = (portfolio.projects || [])
      .filter((p) => p.visible !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    return res.json({
      success: true,
      data: {
        id: String(portfolio._id),
        slug: portfolio.slug,
        status: portfolio.status,
        profile: portfolio.profile,
        headline: portfolio.headline,
        bio: portfolio.bio,
        languages: portfolio.languages || portfolio.snapshotId?.languages || {},
        contributions: portfolio.snapshotId?.contributions || null,
        projects: visibleProjects,
        sections: portfolio.sections || [],
        templateId: portfolio.templateId,
        theme: portfolio.theme,
        lastSyncedAt: portfolio.lastSyncedAt
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/portfolios/:slug/resume.pdf', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const portfolio = await Portfolio.findOne({ slug, status: 'PUBLISHED' })
      .populate('snapshotId')
      .lean();

    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }

    const pdfBuffer = await generateResumePdf(portfolio, {
      snapshot: portfolio.snapshotId || undefined
    });

    await recordPortfolioEvent({
      portfolioId: portfolio._id,
      type: 'RESUME_DOWNLOAD',
      req
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${portfolio.slug}-resume.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

router.post('/portfolios/:slug/events', validateBody(eventSchema), async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const portfolio = await Portfolio.findOne({ slug, status: 'PUBLISHED' }).select('_id').lean();

    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }

    const result = await recordPortfolioEvent({
      portfolioId: portfolio._id,
      type: req.body.type,
      projectId: req.body.projectId,
      referrer: req.body.referrer,
      req
    });

    return res.status(201).json({
      success: true,
      data: { deduplicated: result.deduplicated }
    });
  } catch (err) {
    return next(err);
  }
});

export const templateRouter = Router();
templateRouter.get('/', async (_req, res, next) => {
  try {
    const items = await Template.find({ isActive: true }).sort({ key: 1 }).lean();
    return res.json({ success: true, data: items });
  } catch (err) {
    return next(err);
  }
});

router.get('/sitemap', async (_req, res, next) => {
  try {
    const items = await Portfolio.find({ status: 'PUBLISHED' })
      .select('slug updatedAt')
      .sort({ updatedAt: -1 })
      .lean();
    return res.json({
      success: true,
      data: items.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt }))
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
