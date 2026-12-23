const express = require('express');
const {
  getMatches,
  getMatchById,
  getMatchBalls,
  getMatchStats,
  simulateBall,
  createPrediction,
  getMyPredictions,
  getMatchLeaderboard,
  getMatchChat,
  createChatMessage,
  askMatch,
} = require('../controllers/matchController');
const { authenticate, requireAdmin } = require('../middleware/auth');
const {
  predictionSchema,
  chatSchema,
  askSchema,
  simulateSchema,
  validateBody,
} = require('../utils/validators');

const router = express.Router();

// Public match discovery & ball replay endpoints
router.get('/', getMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/stats', getMatchStats);
router.get('/:id/leaderboard', getMatchLeaderboard);
router.get('/:id/chat', getMatchChat);

// Authenticated fan features
router.get('/:id/predictions/me', authenticate, getMyPredictions);
router.post('/:id/predictions', authenticate, validateBody(predictionSchema), createPrediction);
router.post('/:id/chat', authenticate, validateBody(chatSchema), createChatMessage);
router.post('/:id/ask', authenticate, validateBody(askSchema), askMatch);

// Admin-only simulator control
router.post('/:id/simulate', authenticate, requireAdmin, validateBody(simulateSchema), simulateBall);

module.exports = router;
