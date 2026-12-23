const asyncHandler = require('../utils/asyncHandler');
const { signupUser, loginUser, getCurrentUser } = require('../services/authService');

/**
 * POST /api/auth/signup
 * Body: { email, password, name }
 * Returns: { token, user: { _id, name, email, role } }
 */
const signup = asyncHandler(async (req, res) => {
  const result = await signupUser(req.body);
  res.status(201).json(result);
});

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Returns: { token, user: { _id, name, email, role } }
 */
const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.status(200).json(result);
});

/**
 * GET /api/auth/me
 * Protected endpoint returning the currently authenticated user.
 */
const me = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user._id);
  res.status(200).json({ user });
});

module.exports = {
  signup,
  login,
  me,
};
