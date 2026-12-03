import { Router } from 'express';
import { fetchGithubSnapshotData } from '../services/github.service.js';

const router = Router();

router.get('/preview/:username', async (req, res, next) => {
  try {
    const result = await fetchGithubSnapshotData(req.params.username);
    const snapshot = result.snapshot;
    return res.json({
      success: true,
      data: snapshot.profile,
      repositories: Array.isArray(snapshot.repos) ? snapshot.repos.length : 0,
      languages: snapshot.languages || {},
      cache: result.cacheHit ? 'HIT' : 'MISS',
      staleFallback: result.staleFallback,
      githubCalls: result.githubCalls,
      cacheHits: result.cacheHits
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
