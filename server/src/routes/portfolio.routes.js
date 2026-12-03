import { Router } from 'express';
import Portfolio from '../models/Portfolio.js';
import { requireAuth } from '../middleware/requireAuth.js';
const router = Router();
router.use(requireAuth);

router.get('/me', async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ ownerId: req.user.sub });
    res.json({ success: true, data: portfolio });
  } catch (err) { next(err); }
});

router.patch('/me', async (req, res, next) => {
  try {
    const allowed = ['headline', 'bio', 'projects', 'templateId', 'theme'];
    const updates = {};
    for (const key of allowed) if (key in req.body) updates[key] = req.body[key];
    const portfolio = await Portfolio.findOneAndUpdate(
      { ownerId: req.user.sub }, { $set: updates }, { new: true, runValidators: true, upsert: true }
    );
    res.json({ success: true, data: portfolio });
  } catch (err) { next(err); }
});
export default router;
