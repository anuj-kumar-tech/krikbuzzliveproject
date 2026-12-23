const mongoose = require('mongoose');

const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

const predictionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    matchId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2,
    },
    over: {
      type: Number,
      required: true,
      min: 0,
    },
    bucket: {
      type: String,
      required: true,
      enum: {
        values: PREDICTION_BUCKETS,
        message: 'Bucket must be one of: 0-5, 6-10, 11+',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
    actualRuns: {
      type: Number,
      default: null,
    },
    actualBucket: {
      type: String,
      enum: [...PREDICTION_BUCKETS, null],
      default: null,
    },
    points: {
      type: Number,
      default: 0,
      min: 0,
    },
    scoredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    versionKey: false,
  }
);

// DB-level uniqueness prevents duplicate predictions even under concurrent requests.
predictionSchema.index({ userId: 1, matchId: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, innings: 1, over: 1, status: 1 });
predictionSchema.index({ matchId: 1, status: 1, points: -1 });

const Prediction = mongoose.model('Prediction', predictionSchema);

module.exports = Prediction;
module.exports.PREDICTION_BUCKETS = PREDICTION_BUCKETS;
