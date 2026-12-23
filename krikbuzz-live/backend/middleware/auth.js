const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');
const { verifyToken } = require('../services/authService');

const extractBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token || null;
};

/**
 * Requires a valid Bearer JWT and attaches req.user from the database.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw new ApiError(401, 'Authentication token is required', { code: 'UNAUTHORIZED' });
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Authentication token has expired', { code: 'TOKEN_EXPIRED' });
    }
    throw new ApiError(401, 'Invalid authentication token', { code: 'INVALID_TOKEN' });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new ApiError(401, 'User account no longer exists', { code: 'UNAUTHORIZED' });
  }

  req.user = user.toPublicJSON();
  next();
});

/**
 * Optional authentication for public endpoints that enrich output when signed in.
 */
const optionalAuth = async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);
    if (user) {
      req.user = user.toPublicJSON();
    }
  } catch (_err) {
    // Ignore invalid/expired token on optional-auth routes
  }
  return next();
};

/**
 * Server-side role-based access control middleware.
 */
const requireRole = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required', { code: 'UNAUTHORIZED' }));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(403, 'You do not have permission to perform this action', {
        code: 'FORBIDDEN',
      })
    );
  }
  return next();
};

const requireAdmin = requireRole('admin');

module.exports = {
  extractBearerToken,
  authenticate,
  optionalAuth,
  requireRole,
  requireAdmin,
};
