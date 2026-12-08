const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('./errorHandler');

const JWT_SECRET = process.env.JWT_SECRET || 'pantera_dev_jwt_secret_change_in_production_2026';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (_err) {
    throw new AppError('Invalid or expired session token. Please sign in again.', 401, 'INVALID_TOKEN');
  }

  const [rows] = await pool.execute(
    'SELECT id, full_name, email, role, status, created_at FROM users WHERE id = ? LIMIT 1',
    [decoded.sub]
  );

  const user = rows[0];
  if (!user) {
    throw new AppError('Account no longer exists.', 401, 'UNAUTHORIZED');
  }

  if (user.status !== 'active') {
    throw new AppError(
      'Your account is currently frozen. Please contact platform support.',
      403,
      'ACCOUNT_FROZEN'
    );
  }

  req.user = {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.created_at,
  };
  next();
});

function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError('Administrator privileges required.', 403, 'FORBIDDEN'));
  }
  return next();
}

module.exports = {
  signToken,
  authenticate,
  requireAdmin,
};
