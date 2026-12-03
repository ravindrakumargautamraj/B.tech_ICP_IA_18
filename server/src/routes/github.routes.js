import { Router } from 'express';
import { fetchGithubProfile, fetchGithubRepos } from '../services/github.service.js';
import Snapshot from '../models/Snapshot.js';
const router = Router();

router.get('/preview/:username', async (req, res, next) => {
  try {
    const username = req.params.username.toLowerCase();
    const cached = await Snapshot.findOne({ githubUsername: username, expiresAt: { $gt: new Date() } });
    if (cached) return res.json({ success: true, data: cached.profile, cache: 'HIT' });

    const profile = await fetchGithubProfile(username);
    const repos = await fetchGithubRepos(username);
    const ttlHours = Number(process.env.SNAPSHOT_TTL_HOURS || 24);
    await Snapshot.findOneAndUpdate(
      { githubUsername: username },
      { githubUsername: username, profile, repos, fetchedAt: new Date(), expiresAt: new Date(Date.now() + ttlHours * 3600_000) },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: profile, repositories: repos.length, cache: 'MISS' });
  } catch (err) {
    if (err.status === 404) return res.status(404).json({ success: false, message: 'GitHub user not found' });
    next(err);
  }
});
export default router;
