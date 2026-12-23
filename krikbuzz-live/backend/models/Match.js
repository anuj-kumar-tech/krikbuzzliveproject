const mongoose = require('mongoose');

const batsmanStateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    runs: { type: Number, default: 0, min: 0 },
    balls: { type: Number, default: 0, min: 0 },
    fours: { type: Number, default: 0, min: 0 },
    sixes: { type: Number, default: 0, min: 0 },
    isOut: { type: Boolean, default: false },
    dismissal: { type: String, default: null },
  },
  { _id: false }
);

const bowlerStateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    legalBalls: { type: Number, default: 0, min: 0 },
    runsConceded: { type: Number, default: 0, min: 0 },
    wickets: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    format: {
      type: String,
      default: 'T20',
    },
    maxOvers: {
      type: Number,
      default: 20,
      min: 1,
    },
    venue: {
      type: String,
      default: 'Krikbuzz Arena, Mumbai',
    },
    teams: {
      batting: { type: String, required: true },
      bowling: { type: String, required: true },
      teamA: { type: String, required: true },
      teamB: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'innings_break', 'completed'],
      default: 'live',
    },
    innings: {
      type: Number,
      default: 1,
      min: 1,
      max: 2,
    },
    score: {
      type: Number,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    extras: {
      total: { type: Number, default: 0, min: 0 },
      wides: { type: Number, default: 0, min: 0 },
      noBalls: { type: Number, default: 0, min: 0 },
      byes: { type: Number, default: 0, min: 0 },
      legByes: { type: Number, default: 0, min: 0 },
    },
    target: {
      type: Number,
      default: null,
    },
    firstInningsSummary: {
      team: { type: String, default: null },
      score: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      legalBalls: { type: Number, default: 0 },
    },
    currentStriker: {
      type: String,
      required: true,
    },
    currentNonStriker: {
      type: String,
      required: true,
    },
    currentBowler: {
      type: String,
      required: true,
    },
    battingOrderIndex: {
      type: Number,
      default: 2,
    },
    bowlerIndex: {
      type: Number,
      default: 0,
    },
    battingLineupA: {
      type: [String],
      default: [],
    },
    battingLineupB: {
      type: [String],
      default: [],
    },
    bowlingLineupA: {
      type: [String],
      default: [],
    },
    bowlingLineupB: {
      type: [String],
      default: [],
    },
    batsmenStats: {
      type: [batsmanStateSchema],
      default: [],
    },
    bowlersStats: {
      type: [bowlerStateSchema],
      default: [],
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    resultText: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    versionKey: false,
  }
);

matchSchema.index({ status: 1, updatedAt: -1 });

const Match = mongoose.model('Match', matchSchema);

module.exports = Match;
