import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../models/User.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { sendError } from '../utils/apiError.js';
import { encryptToken } from '../utils/crypto.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  githubUsername: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9-]{1,39}$/, 'Invalid GitHub username')
    .optional()
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required')
});

function parseCookies(cookieHeader = '') {
  const cookies = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

function signAccessToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing');
  }
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function formatUserResponse(user) {
  return {
    id: String(user._id || user.id),
    name: user.name,
    email: user.email,
    githubUsername: user.githubUsername || null,
    role: user.role,
    isActive: user.isActive !== false
  };
}

router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password, githubUsername } = req.body;
    const exists = await User.findOne({ email });
    if (exists) {
      return sendError(res, 409, 'EMAIL_EXISTS', 'Email already registered');
    }

    const normalizedGh = githubUsername ? githubUsername.toLowerCase() : undefined;
    if (normalizedGh) {
      const ghExists = await User.findOne({ githubUsername: normalizedGh });
      if (ghExists) {
        return sendError(res, 409, 'GITHUB_USERNAME_EXISTS', 'GitHub username is already linked to an account');
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      githubUsername: normalizedGh,
      role: 'CREATOR'
    });

    const token = signAccessToken(user);
    return res.status(201).json({
      success: true,
      data: { token, user: formatUserResponse(user) }
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');

    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.isActive === false) {
      return sendError(res, 403, 'ACCOUNT_DISABLED', 'Your account has been deactivated');
    }

    const token = signAccessToken(user);
    return res.json({
      success: true,
      data: { token, user: formatUserResponse(user) }
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ') && process.env.JWT_SECRET) {
      const token = header.slice('Bearer '.length).trim();
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        if (payload?.sub) {
          await User.findByIdAndUpdate(payload.sub, { $inc: { tokenVersion: 1 } });
        }
      } catch {
        // Ignore expired/invalid tokens on logout; still clear cookies.
      }
    }
    res.clearCookie('gh_oauth_state', { path: '/api/v1/auth' });
    return res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
});

function isValidTokenEncKey(rawKey = process.env.TOKEN_ENC_KEY) {
  return Boolean(rawKey && /^[0-9a-fA-F]{64}$/.test(rawKey.trim()));
}

function getGithubOAuthConfig() {
  const clientId = process.env.GITHUB_CLIENT_ID ? process.env.GITHUB_CLIENT_ID.trim() : '';
  const clientSecret = process.env.GITHUB_CLIENT_SECRET ? process.env.GITHUB_CLIENT_SECRET.trim() : '';
  const hasEncKey = isValidTokenEncKey();
  return {
    configured: Boolean(clientId && clientSecret && hasEncKey),
    clientId,
    clientSecret,
    hasEncKey
  };
}

function getClientUrl() {
  const first = String(process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .find(Boolean);
  return first || 'http://localhost:5173';
}

function wantsHtmlRedirect(req) {
  return (
    req.query?.format !== 'json' &&
    String(req.headers?.accept || '')
      .toLowerCase()
      .includes('text/html')
  );
}

function sendOAuthError(req, res, status, code, message) {
  if (wantsHtmlRedirect(req)) {
    const params = new URLSearchParams({
      oauth_error: code,
      oauth_message: message
    });
    return res.redirect(`${getClientUrl()}/login?${params.toString()}`);
  }
  return sendError(res, status, code, message);
}

function getGithubCallbackUrl(req) {
  if (process.env.GITHUB_CALLBACK_URL) {
    return process.env.GITHUB_CALLBACK_URL.trim();
  }
  return `${req.protocol}://${req.get('host')}/api/v1/auth/github/callback`;
}

router.get('/github/status', (_req, res) => {
  const { configured } = getGithubOAuthConfig();
  return res.json({
    success: true,
    data: {
      provider: 'github',
      enabled: configured
    }
  });
});

router.get('/github', (req, res) => {
  const { clientId, clientSecret, hasEncKey } = getGithubOAuthConfig();
  if (!clientId || !clientSecret) {
    return sendOAuthError(req, res, 501, 'OAUTH_NOT_CONFIGURED', 'GitHub OAuth is not configured on the server');
  }
  if (!hasEncKey) {
    return sendOAuthError(req, res, 500, 'SERVER_CONFIG_ERROR', 'TOKEN_ENC_KEY must be configured for GitHub OAuth');
  }

  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('gh_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/auth',
    maxAge: 10 * 60 * 1000
  });

  const callbackUrl = getGithubCallbackUrl(req);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    scope: 'read:user user:email',
    state
  });

  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

router.get('/github/callback', async (req, res, next) => {
  try {
    const { code, state, error: oauthError, error_description: oauthErrorDescription } = req.query;
    const cookies = parseCookies(req.headers.cookie);
    res.clearCookie('gh_oauth_state', { path: '/api/v1/auth' });

    if (oauthError) {
      return sendOAuthError(
        req,
        res,
        400,
        'OAUTH_ACCESS_DENIED',
        String(oauthErrorDescription || 'GitHub sign-in was cancelled or denied')
      );
    }

    if (!code || !state || !cookies.gh_oauth_state || cookies.gh_oauth_state !== String(state)) {
      return sendOAuthError(req, res, 400, 'INVALID_OAUTH_STATE', 'Invalid or expired GitHub OAuth state');
    }

    const { clientId, clientSecret, hasEncKey } = getGithubOAuthConfig();
    if (!clientId || !clientSecret) {
      return sendOAuthError(req, res, 501, 'OAUTH_NOT_CONFIGURED', 'GitHub OAuth credentials are missing');
    }
    if (!hasEncKey) {
      return sendOAuthError(req, res, 500, 'SERVER_CONFIG_ERROR', 'TOKEN_ENC_KEY must be configured for GitHub OAuth');
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: String(code),
        redirect_uri: getGithubCallbackUrl(req)
      })
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      return sendOAuthError(req, res, 401, 'OAUTH_FAILED', tokenJson.error_description || 'GitHub OAuth token exchange failed');
    }

    const accessToken = tokenJson.access_token;
    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'gh-portfolio-generator'
    };

    const profileRes = await fetch('https://api.github.com/user', { headers: ghHeaders });
    if (!profileRes.ok) {
      return sendOAuthError(req, res, 502, 'GITHUB_API_ERROR', 'Failed to fetch GitHub user profile');
    }
    const ghUser = await profileRes.json();

    let email = ghUser.email ? String(ghUser.email).toLowerCase() : '';
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', { headers: ghHeaders });
      if (emailsRes.ok) {
        const emails = await emailsRes.json();
        const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
        if (primary?.email) email = String(primary.email).toLowerCase();
      }
    }
    if (!email) {
      email = `${String(ghUser.login).toLowerCase()}@users.noreply.github.com`;
    }

    const encryptedGhToken = encryptToken(accessToken);
    const githubId = String(ghUser.id);
    const githubUsername = String(ghUser.login).toLowerCase();

    let user = await User.findOne({ $or: [{ githubId }, { email }] });
    if (!user) {
      user = await User.create({
        name: ghUser.name || ghUser.login,
        email,
        githubId,
        githubUsername,
        githubToken: encryptedGhToken,
        role: 'CREATOR'
      });
    } else {
      if (user.isActive === false) {
        return sendOAuthError(req, res, 403, 'ACCOUNT_DISABLED', 'Your account has been deactivated');
      }
      user.githubId = githubId;
      user.githubUsername = githubUsername;
      if (encryptedGhToken) user.githubToken = encryptedGhToken;
      await user.save();
    }

    const token = signAccessToken(user);
    if (req.query.format === 'json') {
      return res.json({ success: true, data: { token, user: formatUserResponse(user) } });
    }

    return res.redirect(`${getClientUrl()}/auth/callback#token=${encodeURIComponent(token)}`);
  } catch (err) {
    if (wantsHtmlRedirect(req)) {
      console.error(err);
      return sendOAuthError(req, res, 500, 'OAUTH_FAILED', 'GitHub sign-in failed on the server');
    }
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash -githubToken').lean();
    if (!user || user.isActive === false) {
      return sendError(res, 401, 'UNAUTHENTICATED', 'User account not found or inactive');
    }

    return res.json({
      success: true,
      data: formatUserResponse(user)
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
