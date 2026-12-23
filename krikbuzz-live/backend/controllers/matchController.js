const asyncHandler = require('../utils/asyncHandler');
const {
  listMatches,
  getMatchSnapshot,
  getBallsSince,
  getRecentBalls,
  recordDelivery,
} = require('../services/matchService');
const { getMatchStatistics } = require('../services/matchStatsService');
const {
  submitPrediction,
  getLeaderboard,
  getUserPredictions,
} = require('../services/predictionService');
const { postChatMessage, getChatHistory } = require('../services/chatService');
const { askMatchAssistant } = require('../services/askService');
const { simulator } = require('../simulator/ballSimulator');
const { getSocketStats } = require('../sockets/socketServer');

/**
 * GET /api/matches
 */
const getMatches = asyncHandler(async (_req, res) => {
  const matches = await listMatches();
  res.status(200).json({ matches });
});

/**
 * GET /api/matches/:id
 */
const getMatchById = asyncHandler(async (req, res) => {
  const match = await getMatchSnapshot(req.params.id);
  res.status(200).json({ match });
});

/**
 * GET /api/matches/:id/balls?since=<seq>
 * Exact contract: { "balls": [] } (ascending seq > since)
 */
const getMatchBalls = asyncHandler(async (req, res) => {
  const { since, limit } = req.query;
  const balls =
    since !== undefined
      ? await getBallsSince(req.params.id, since, limit)
      : await getRecentBalls(req.params.id, limit || 50);
  res.status(200).json({ balls });
});

/**
 * GET /api/matches/:id/stats
 */
const getMatchStats = asyncHandler(async (req, res) => {
  const stats = await getMatchStatistics(req.params.id);
  res.status(200).json({
    stats,
    simulator: simulator.getStatus(),
    sockets: getSocketStats(),
  });
});

/**
 * POST /api/matches/:id/simulate (Admin only)
 */
const simulateBall = asyncHandler(async (req, res) => {
  const deliveryOverride = req.body && Object.keys(req.body).length > 0 ? req.body : null;
  const result = await recordDelivery(req.params.id, deliveryOverride, { autoResetDemo: true });
  res.status(201).json(result);
});

/**
 * POST /api/matches/:id/predictions
 * Body: { innings, over, bucket }
 */
const createPrediction = asyncHandler(async (req, res) => {
  const prediction = await submitPrediction({
    userId: req.user._id,
    matchId: req.params.id,
    innings: req.body.innings,
    over: req.body.over,
    bucket: req.body.bucket,
  });
  res.status(201).json({ prediction });
});

/**
 * GET /api/matches/:id/predictions/me
 */
const getMyPredictions = asyncHandler(async (req, res) => {
  const predictions = await getUserPredictions(req.user._id, req.params.id);
  res.status(200).json({ predictions });
});

/**
 * GET /api/matches/:id/leaderboard
 */
const getMatchLeaderboard = asyncHandler(async (req, res) => {
  const leaderboard = await getLeaderboard(req.params.id, req.query.limit);
  res.status(200).json({ leaderboard });
});

/**
 * GET /api/matches/:id/chat
 */
const getMatchChat = asyncHandler(async (req, res) => {
  const history = await getChatHistory(req.params.id, {
    limit: req.query.limit,
    before: req.query.before,
  });
  res.status(200).json(history);
});

/**
 * POST /api/matches/:id/chat
 * Body: { text }
 */
const createChatMessage = asyncHandler(async (req, res) => {
  const message = await postChatMessage({
    matchId: req.params.id,
    user: req.user,
    text: req.body.text,
  });
  res.status(201).json({ message });
});

/**
 * POST /api/matches/:id/ask
 * Body: { question }
 * Exact contract: { "answer": "..." }
 */
const askMatch = asyncHandler(async (req, res) => {
  const result = await askMatchAssistant(req.params.id, req.body.question);
  res.status(200).json({ answer: result.answer, source: result.source });
});

module.exports = {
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
};
