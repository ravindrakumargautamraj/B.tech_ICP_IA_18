import { Router } from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import Portfolio from '../models/Portfolio.js';
import Generation from '../models/Generation.js';
import Event from '../models/Event.js';
import ApiQuota from '../models/ApiQuota.js';
import Template from '../models/Template.js';
import { requireAuth, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { sendError } from '../utils/apiError.js';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

function parseListQuery(query, allowedSortFields = ['createdAt', 'startedAt', 'updatedAt']) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  const search = typeof query.search === 'string' ? query.search.trim() : '';

  const rawSort = typeof query.sort === 'string' ? query.sort.trim() : '-createdAt';
  const desc = rawSort.startsWith('-');
  const field = desc ? rawSort.slice(1) : rawSort;
  const sortField = allowedSortFields.includes(field) ? field : allowedSortFields[0];
  const sort = { [sortField]: desc ? -1 : 1 };

  return { page, limit, skip, search, sort };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const updateUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['ADMIN', 'CREATOR']).optional()
});

const takedownSchema = z.object({
  action: z.enum(['TAKE_DOWN', 'RESTORE']).default('TAKE_DOWN'),
  reason: z.string().trim().max(500).optional()
});

const templateCreateSchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  thumbnail: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional()
});

const templateUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  thumbnail: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional()
});

router.get('/stats', async (_req, res, next) => {
  try {
    const [totalUsers, totalGenerations, portfolioStatuses, eventTotals, latestQuota] = await Promise.all([
      User.countDocuments(),
      Generation.countDocuments(),
      Portfolio.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Event.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      ApiQuota.findOne().sort({ sampledAt: -1 }).lean()
    ]);

    const portfoliosByStatus = Object.fromEntries(portfolioStatuses.map((s) => [s._id, s.count]));
    const totalPortfolios = portfolioStatuses.reduce((acc, s) => acc + s.count, 0);
    const eventsMap = Object.fromEntries(eventTotals.map((e) => [e._id, e.count]));

    return res.json({
      success: true,
      data: {
        totalUsers,
        totalPortfolios,
        portfoliosByStatus,
        totalGenerations,
        totalViews: eventsMap.VIEW || 0,
        totalResumeDownloads: eventsMap.RESUME_DOWNLOAD || 0,
        latestQuota: latestQuota || null
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/quota', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const samples = await ApiQuota.find().sort({ sampledAt: -1 }).limit(limit).lean();
    const latestApp = samples.find((s) => s.tokenType === 'APP') || null;
    const latestUser = samples.find((s) => s.tokenType === 'USER') || null;

    return res.json({
      success: true,
      data: {
        latest: { APP: latestApp, USER: latestUser },
        series: [...samples].reverse()
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/generations', async (req, res, next) => {
  try {
    const { page, limit, skip, search, sort } = parseListQuery(req.query, ['startedAt', 'createdAt', 'status']);
    const filter = {};
    if (search) {
      filter.username = { $regex: escapeRegex(search), $options: 'i' };
    }

    const [items, total] = await Promise.all([
      Generation.find(filter)
        .populate('userId', 'name email githubUsername')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Generation.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: {
        items,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const { page, limit, skip, search, sort } = parseListQuery(req.query, ['createdAt', 'name', 'email']);
    const filter = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { githubUsername: rx }];
    }

    const [items, total] = await Promise.all([
      User.find(filter).select('-passwordHash -githubToken').sort(sort).skip(skip).limit(limit).lean(),
      User.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: {
        items,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id', validateBody(updateUserSchema), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user.id) && req.body.isActive === false) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Admins cannot deactivate their own account');
    }

    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    )
      .select('-passwordHash -githubToken')
      .lean();

    if (!updated) {
      return sendError(res, 404, 'USER_NOT_FOUND', 'User not found');
    }

    return res.json({ success: true, data: updated });
  } catch (err) {
    return next(err);
  }
});

router.get('/portfolios', async (req, res, next) => {
  try {
    const { page, limit, skip, search, sort } = parseListQuery(req.query, ['createdAt', 'updatedAt', 'slug']);
    const filter = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ slug: rx }, { 'profile.name': rx }, { 'profile.githubUsername': rx }];
    }
    if (req.query.status) {
      filter.status = String(req.query.status).toUpperCase();
    }

    const [items, total] = await Promise.all([
      Portfolio.find(filter)
        .populate('ownerId', 'name email githubUsername')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Portfolio.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: {
        items,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/portfolios/:id', validateBody(takedownSchema), async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findById(req.params.id);
    if (!portfolio) {
      return sendError(res, 404, 'PORTFOLIO_NOT_FOUND', 'Portfolio not found');
    }

    if (req.body.action === 'TAKE_DOWN') {
      if (!req.body.reason || req.body.reason.length < 3) {
        return sendError(res, 400, 'VALIDATION_ERROR', 'A takedown reason (min 3 characters) is required');
      }
      portfolio.status = 'TAKEN_DOWN';
      portfolio.takedownReason = req.body.reason;
      portfolio.takenDownAt = new Date();
    } else {
      portfolio.status = 'READY';
      portfolio.takedownReason = '';
      portfolio.takenDownAt = null;
    }

    await portfolio.save();
    return res.json({
      success: true,
      data: portfolio,
      message: req.body.action === 'TAKE_DOWN' ? 'Portfolio taken down' : 'Portfolio restored'
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/templates', async (_req, res, next) => {
  try {
    const items = await Template.find().sort({ key: 1 }).lean();
    return res.json({ success: true, data: items });
  } catch (err) {
    return next(err);
  }
});

router.post('/templates', validateBody(templateCreateSchema), async (req, res, next) => {
  try {
    const exists = await Template.findOne({ key: req.body.key }).lean();
    if (exists) {
      return sendError(res, 409, 'TEMPLATE_EXISTS', `Template "${req.body.key}" already exists`);
    }
    const created = await Template.create(req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return next(err);
  }
});

router.patch('/templates/:id', validateBody(templateUpdateSchema), async (req, res, next) => {
  try {
    const updated = await Template.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return sendError(res, 404, 'TEMPLATE_NOT_FOUND', 'Template not found');
    }
    return res.json({ success: true, data: updated });
  } catch (err) {
    return next(err);
  }
});

export default router;
