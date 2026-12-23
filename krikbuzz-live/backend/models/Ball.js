const mongoose = require('mongoose');

const EXTRAS_TYPES = ['none', 'wide', 'no_ball', 'bye', 'leg_bye'];
const WICKET_TYPES = ['none', 'bowled', 'caught', 'lbw', 'run_out', 'stumped'];

const ballSchema = new mongoose.Schema(
  {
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
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    over: {
      type: Number,
      required: true,
      min: 0,
    },
    ball: {
      type: Number,
      required: true,
      min: 1,
    },
    runs: {
      type: Number,
      required: true,
      min: 0,
    },
    batsmanRuns: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    extras: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    extrasType: {
      type: String,
      enum: EXTRAS_TYPES,
      default: 'none',
    },
    isLegal: {
      type: Boolean,
      required: true,
      default: true,
    },
    isWicket: {
      type: Boolean,
      required: true,
      default: false,
    },
    wicketType: {
      type: String,
      enum: WICKET_TYPES,
      default: 'none',
    },
    batsman: {
      type: String,
      required: true,
    },
    nonStriker: {
      type: String,
      required: true,
    },
    bowler: {
      type: String,
      required: true,
    },
    commentary: {
      type: String,
      default: '',
    },
    aiCommentary: {
      type: String,
      default: '',
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

// Unique monotonically increasing sequence number per match prevents duplicates at DB level.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1, seq: 1 });
ballSchema.index({ matchId: 1, timestamp: -1 });

ballSchema.methods.toEventJSON = function toEventJSON() {
  return {
    type: 'ball',
    seq: this.seq,
    matchId: this.matchId,
    runs: this.runs,
    batsmanRuns: this.batsmanRuns,
    extras: this.extras,
    extrasType: this.extrasType,
    innings: this.innings,
    over: this.over,
    ball: this.ball,
    isLegal: this.isLegal,
    isWicket: this.isWicket,
    wicketType: this.wicketType,
    batsman: this.batsman,
    nonStriker: this.nonStriker,
    bowler: this.bowler,
    commentary: this.aiCommentary || this.commentary || '',
    aiCommentary: this.aiCommentary || '',
    timestamp: this.timestamp instanceof Date ? this.timestamp.toISOString() : this.timestamp,
  };
};

const Ball = mongoose.model('Ball', ballSchema);

module.exports = Ball;
module.exports.EXTRAS_TYPES = EXTRAS_TYPES;
module.exports.WICKET_TYPES = WICKET_TYPES;
