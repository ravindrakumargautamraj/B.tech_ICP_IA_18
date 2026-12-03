import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
const router = Router();

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 8)
      return res.status(400).json({ success: false, message: 'Name, valid email and password (8+ chars) are required' });
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ success: false, message: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email: email.toLowerCase(), passwordHash, role: 'CREATOR' });
    res.status(201).json({ success: true, data: { id: user.id, name: user.name, email: user.email } });
  } catch (err) { next(err); }
});

router.post('/login', async (req, res, next) => {
  try {
    const user = await User.findOne({ email: String(req.body.email || '').toLowerCase() }).select('+passwordHash');
    if (!user || !await bcrypt.compare(req.body.password || '', user.passwordHash))
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
    res.json({ success: true, data: { token, user: { id: user.id, name: user.name, role: user.role } } });
  } catch (err) { next(err); }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash').lean();
    if (!user || user.isActive === false) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'User account not found or inactive' }
      });
    }
    res.json({
      success: true,
      data: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        githubUsername: user.githubUsername || null,
        role: user.role,
        isActive: user.isActive
      }
    });
  } catch (err) { next(err); }
});
export default router;
