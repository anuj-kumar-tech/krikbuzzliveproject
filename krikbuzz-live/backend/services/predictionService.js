const mongoose = require('mongoose');
const Prediction = require('../models/Prediction');
const { PREDICTION_BUCKETS } = require('../models/Prediction');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const ApiError = require('../utils/ApiError');
const { getOverBucket } = require('./scoringEngine');

const BUCKET_INDEX = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

let onLeaderboardUpdated = null;
const setLeaderboardUpdateHandler = (handler) => {
  onLeaderboardUpdated = handler;
};

/**
 * Scoring rules:
 * - Correct bucket: 10 points
 * - Adjacent bucket: 3 points
 * - Incorrect bucket: 0 points
 */
const calculatePredictionPoints = (predictedBucket, actualBucket) => {
  if (!(predictedBucket in BUCKET_INDEX) || !(actualBucket in BUCKET_INDEX)) {
    return 0;
  }
  const diff = Math.abs(BUCKET_INDEX[predictedBucket] - BUCKET_INDEX[actualBucket]);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
};

/**
 * Submits a prediction for a future (unstarted) over.
 * Enforces:
 * 1. Valid bucket
 * 2. Match exists & not completed
 * 3. Target over has NOT started yet (locks as soon as 1st ball — legal or extra — of that over is recorded)
 * 4. One prediction per (userId, matchId, innings, over) via unique DB index
 */
const submitPrediction = async ({ userId, matchId, innings, over, bucket }) => {
  const normalizedMatchId = String(matchId).toLowerCase();

  if (!PREDICTION_BUCKETS.includes(bucket)) {
    throw new ApiError(400, `Invalid bucket. Must be one of: ${PREDICTION_BUCKETS.join(', ')}`, {
      code: 'INVALID_BUCKET',
    });
  }

  const match = await Match.findOne({ matchId: normalizedMatchId }).lean();
  if (!match) {
    throw new ApiError(404, `Match not found: ${matchId}`, { code: 'MATCH_NOT_FOUND' });
  }

  if (match.status === 'completed') {
    throw new ApiError(400, 'Cannot submit predictions for a completed match', {
      code: 'MATCH_COMPLETED',
    });
  }

  if (innings < match.innings) {
    throw new ApiError(409, 'This innings has already been completed', {
      code: 'OVER_LOCKED',
    });
  }

  if (over >= match.maxOvers) {
    throw new ApiError(400, `Over must be less than ${match.maxOvers}`, {
      code: 'INVALID_OVER',
    });
  }

  // Check if any delivery (legal or extra) has already started in this (matchId, innings, over)
  const existingDelivery = await Ball.exists({
    matchId: normalizedMatchId,
    innings,
    over,
  });

  if (existingDelivery) {
    throw new ApiError(409, `Predictions are locked for innings ${innings}, over ${over + 1} because it has already started`, {
      code: 'OVER_LOCKED',
    });
  }

  // Also lock any earlier over in the current innings if legalBalls passed it
  if (innings === match.innings && over < Math.floor(match.legalBalls / 6)) {
    throw new ApiError(409, `Predictions are locked for completed over ${over + 1}`, {
      code: 'OVER_LOCKED',
    });
  }

  try {
    const prediction = await Prediction.create({
      userId,
      matchId: normalizedMatchId,
      innings,
      over,
      bucket,
      status: 'pending',
      points: 0,
    });

    return {
      _id: prediction._id.toString(),
      userId: prediction.userId.toString(),
      matchId: prediction.matchId,
      innings: prediction.innings,
      over: prediction.over,
      bucket: prediction.bucket,
      status: prediction.status,
      points: prediction.points,
      createdAt: prediction.createdAt,
    };
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(409, 'You have already submitted a prediction for this over', {
        code: 'DUPLICATE_PREDICTION',
      });
    }
    throw err;
  }
};

/**
 * Automatically scores all pending predictions for a completed over.
 */
const scoreCompletedOver = async ({ matchId, innings, over }) => {
  const normalizedMatchId = String(matchId).toLowerCase();
  const pendingPredictions = await Prediction.find({
    matchId: normalizedMatchId,
    innings,
    over,
    status: 'pending',
  });

  if (pendingPredictions.length === 0) {
    return { scoredCount: 0, actualRuns: 0, actualBucket: null };
  }

  const overBalls = await Ball.find({
    matchId: normalizedMatchId,
    innings,
    over,
  }).lean();

  const actualRuns = overBalls.reduce((sum, b) => sum + (b.runs || 0), 0);
  const actualBucket = getOverBucket(actualRuns);
  const now = new Date();

  const bulkOps = pendingPredictions.map((pred) => ({
    updateOne: {
      filter: { _id: pred._id, status: 'pending' },
      update: {
        $set: {
          status: 'scored',
          actualRuns,
          actualBucket,
          points: calculatePredictionPoints(pred.bucket, actualBucket),
          scoredAt: now,
        },
      },
    },
  }));

  await Prediction.bulkWrite(bulkOps);

  const leaderboard = await getLeaderboard(normalizedMatchId);
  if (onLeaderboardUpdated) {
    onLeaderboardUpdated({ matchId: normalizedMatchId, leaderboard });
  }

  return {
    scoredCount: pendingPredictions.length,
    actualRuns,
    actualBucket,
  };
};

const getLeaderboard = async (matchId, limit = 50) => {
  const normalizedMatchId = String(matchId).toLowerCase();
  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);

  const rows = await Prediction.aggregate([
    { $match: { matchId: normalizedMatchId } },
    {
      $group: {
        _id: '$userId',
        totalPoints: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        scoredPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
        },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        adjacentPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: false } },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: '$user.name',
        totalPoints: 1,
        totalPredictions: 1,
        scoredPredictions: 1,
        correctPredictions: 1,
        adjacentPredictions: 1,
      },
    },
    {
      $sort: {
        totalPoints: -1,
        correctPredictions: -1,
        scoredPredictions: 1,
        name: 1,
      },
    },
    { $limit: safeLimit },
  ]);

  return rows.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
};

const getUserPredictions = async (userId, matchId) => {
  const normalizedMatchId = String(matchId).toLowerCase();
  const userObjId = typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId;

  const docs = await Prediction.find({
    userId: userObjId,
    matchId: normalizedMatchId,
  })
    .sort({ innings: -1, over: -1 })
    .lean();

  return docs.map((p) => ({
    _id: p._id.toString(),
    userId: p.userId.toString(),
    matchId: p.matchId,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    status: p.status,
    actualRuns: p.actualRuns,
    actualBucket: p.actualBucket,
    points: p.points,
    createdAt: p.createdAt,
    scoredAt: p.scoredAt,
  }));
};

module.exports = {
  PREDICTION_BUCKETS,
  calculatePredictionPoints,
  submitPrediction,
  scoreCompletedOver,
  getLeaderboard,
  getUserPredictions,
  setLeaderboardUpdateHandler,
};
