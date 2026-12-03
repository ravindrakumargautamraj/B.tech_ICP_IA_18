import Event from '../models/Event.js';
import { buildVisitorHash } from '../utils/visitorHash.js';

/**
 * Record a portfolio analytics event (`VIEW`, `RESUME_DOWNLOAD`, `PROJECT_CLICK`).
 * `VIEW` events are deduplicated once per visitorHash per day.
 */
export async function recordPortfolioEvent({ portfolioId, type, projectId, referrer, req }) {
  const visitorHash = buildVisitorHash(req);
  const cleanReferrer = typeof referrer === 'string' && referrer.trim()
    ? referrer.trim().slice(0, 300)
    : String(req.headers?.referer || req.headers?.referrer || '').slice(0, 300) || 'direct';

  if (type === 'VIEW') {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const existingView = await Event.findOne({
      portfolioId,
      type: 'VIEW',
      visitorHash,
      at: { $gte: startOfDay }
    }).lean();
    if (existingView) {
      return { deduplicated: true, event: existingView };
    }
  }

  const event = await Event.create({
    portfolioId,
    type,
    projectId: projectId ? String(projectId) : undefined,
    referrer: cleanReferrer,
    visitorHash,
    at: new Date()
  });

  return { deduplicated: false, event };
}

/**
 * Aggregate time-series views, resume downloads, top clicked projects, and referrers
 * for a creator's portfolio.
 */
export async function getPortfolioAnalytics(portfolio, days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const portfolioId = portfolio._id;

  const [viewsByDay, totalsByType, projectClicks, referrers] = await Promise.all([
    Event.aggregate([
      { $match: { portfolioId, type: 'VIEW', at: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$at' } },
          views: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: '$_id', views: 1 } }
    ]),
    Event.aggregate([
      { $match: { portfolioId, at: { $gte: since } } },
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]),
    Event.aggregate([
      { $match: { portfolioId, type: 'PROJECT_CLICK', projectId: { $nin: [null, ''] }, at: { $gte: since } } },
      { $group: { _id: '$projectId', clicks: { $sum: 1 } } },
      { $sort: { clicks: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, projectId: '$_id', clicks: 1 } }
    ]),
    Event.aggregate([
      { $match: { portfolioId, type: 'VIEW', at: { $gte: since } } },
      { $group: { _id: { $ifNull: ['$referrer', 'direct'] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, referrer: '$_id', count: 1 } }
    ])
  ]);

  const countsMap = new Map(totalsByType.map((entry) => [entry._id, entry.count]));
  const projectsById = new Map(
    (portfolio.projects || []).flatMap((p) => {
      const entries = [];
      if (p._id) entries.push([String(p._id), p.title]);
      if (p.repoId) entries.push([String(p.repoId), p.title]);
      return entries;
    })
  );

  return {
    totalViews: countsMap.get('VIEW') || 0,
    totalDownloads: countsMap.get('RESUME_DOWNLOAD') || 0,
    totalProjectClicks: countsMap.get('PROJECT_CLICK') || 0,
    viewsByDay,
    topProjects: projectClicks.map((item) => ({
      projectId: item.projectId,
      title: projectsById.get(item.projectId) || item.projectId,
      clicks: item.clicks
    })),
    topReferrers: referrers
  };
}
