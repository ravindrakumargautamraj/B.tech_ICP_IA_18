import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';

/**
 * Verify `Authorization: Bearer <token>` and attach `req.user = { id, sub, role }`.
 * When MongoDB is connected, also verifies `isActive`, `tokenVersion` (logout revocation),
 * and refreshes `role` from the database.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication token is required'
      }
    });
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication token is required'
      }
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_CONFIG_ERROR',
        message: 'JWT configuration is missing'
      }
    });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Invalid or expired authentication token'
      }
    });
  }

  const shouldCheckDb =
    mongoose.connection.readyState === 1 || req._forceDbAuthCheck === true;

  if (!shouldCheckDb) {
    req.user = {
      id: payload.sub,
      sub: payload.sub,
      role: payload.role,
      tokenVersion: payload.tokenVersion ?? 0
    };
    return next();
  }

  return Promise.resolve(User.findById(payload.sub))
    .then((queryOrDoc) => (queryOrDoc && typeof queryOrDoc.select === 'function' ? queryOrDoc.select('role isActive tokenVersion').lean() : queryOrDoc))
    .then((user) => {
      if (!user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHENTICATED',
            message: 'User account not found'
          }
        });
      }

      if (user.isActive === false) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'ACCOUNT_DISABLED',
            message: 'Your account has been deactivated'
          }
        });
      }

      const tokenVer = payload.tokenVersion ?? 0;
      const userVer = user.tokenVersion ?? 0;
      if (tokenVer !== userVer) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'TOKEN_REVOKED',
            message: 'Session has been logged out'
          }
        });
      }

      req.user = {
        id: String(user._id || payload.sub),
        sub: String(user._id || payload.sub),
        role: user.role,
        tokenVersion: userVer
      };
      return next();
    })
    .catch((err) => next(err));
}

/**
 * Enforce that the authenticated user has one of the allowed roles.
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication is required'
        }
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action'
        }
      });
    }

    return next();
  };
}
