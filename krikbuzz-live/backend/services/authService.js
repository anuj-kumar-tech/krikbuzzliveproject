const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

const getJwtSecret = () => {
  if (!env.jwt.secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  return env.jwt.secret;
};

const signToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: env.jwt.expiresIn }
  );
};

const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

const buildAuthResponse = (user) => ({
  token: signToken(user),
  user: user.toPublicJSON(),
});

const signupUser = async ({ name, email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists', {
      code: 'EMAIL_EXISTS',
    });
  }

  const passwordHash = await User.hashPassword(password);

  // Public registration ALWAYS assigns the "fan" role.
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'fan',
  });

  return buildAuthResponse(user);
};

const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password', {
      code: 'INVALID_CREDENTIALS',
    });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password', {
      code: 'INVALID_CREDENTIALS',
    });
  }

  return buildAuthResponse(user);
};

const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(401, 'User account no longer exists', {
      code: 'UNAUTHORIZED',
    });
  }
  return user.toPublicJSON();
};

module.exports = {
  signToken,
  verifyToken,
  signupUser,
  loginUser,
  getCurrentUser,
};
