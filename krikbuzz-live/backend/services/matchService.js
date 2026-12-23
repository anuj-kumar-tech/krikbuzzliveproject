const Match = require('../models/Match');
const Ball = require('../models/Ball');
const ApiError = require('../utils/ApiError');
const {
  normalizeDelivery,
  buildFallbackCommentary,
  buildScoreboardSnapshot,
  formatOvers,
  calculateRunRate,
} = require('./scoringEngine');

const TEAM_A_BATSMEN = [
  'R. Sharma',
  'S. Gill',
  'V. Kohli',
  'S. Yadav',
  'H. Pandya',
  'R. Jadeja',
  'R. Pant',
  'A. Patel',
  'K. Yadav',
  'J. Bumrah',
  'M. Siraj',
];

const TEAM_B_BATSMEN = [
  'D. Warner',
  'M. Marsh',
  'T. Head',
  'G. Maxwell',
  'S. Smith',
  'M. Stoinis',
  'J. Inglis',
  'P. Cummins',
  'M. Starc',
  'A. Zampa',
  'J. Hazlewood',
];

const TEAM_A_BOWLERS = ['J. Bumrah', 'M. Siraj', 'H. Pandya', 'R. Jadeja', 'K. Yadav'];
const TEAM_B_BOWLERS = ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'];

// Per-match async mutex guarantees simulator & manual admin triggers never race on seq.
const matchLocks = new Map();

const withMatchLock = (matchId, fn) => {
  const key = String(matchId).toLowerCase();
  const prev = matchLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  matchLocks.set(key, prev.then(() => next));

  return prev.then(fn).finally(() => {
    release();
    if (matchLocks.get(key) === next) {
      matchLocks.delete(key);
    }
  });
};

// Event hooks registered by sockets, predictions, and AI commentary services.
const deliveryHooks = {
  onBallRecorded: null,
  onOverCompleted: null,
  onCommentaryQueued: null,
};

const registerDeliveryHooks = (hooks = {}) => {
  Object.assign(deliveryHooks, hooks);
};

const buildDemoMatchPayload = (matchId = 'demo') => {
  const teamA = 'India XI';
  const teamB = 'Australia XI';
  const striker = TEAM_A_BATSMEN[0];
  const nonStriker = TEAM_A_BATSMEN[1];
  const bowler = TEAM_B_BOWLERS[0];

  return {
    matchId: String(matchId).toLowerCase(),
    title: 'India XI vs Australia XI — Live T20',
    format: 'T20',
    maxOvers: 20,
    venue: 'Wankhede Stadium, Mumbai',
    teams: {
      batting: teamA,
      bowling: teamB,
      teamA,
      teamB,
    },
    status: 'live',
    innings: 1,
    score: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    target: null,
    firstInningsSummary: { team: null, score: 0, wickets: 0, legalBalls: 0 },
    currentStriker: striker,
    currentNonStriker: nonStriker,
    currentBowler: bowler,
    battingOrderIndex: 2,
    bowlerIndex: 0,
    battingLineupA: TEAM_A_BATSMEN,
    battingLineupB: TEAM_B_BATSMEN,
    bowlingLineupA: TEAM_A_BOWLERS,
    bowlingLineupB: TEAM_B_BOWLERS,
    batsmenStats: [
      { name: striker, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: null },
      { name: nonStriker, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: null },
    ],
    bowlersStats: [{ name: bowler, legalBalls: 0, runsConceded: 0, wickets: 0 }],
    lastSeq: 0,
    resultText: null,
  };
};

const ensureDemoMatch = async (matchId = 'demo') => {
  const normalizedId = String(matchId).toLowerCase();
  let match = await Match.findOne({ matchId: normalizedId });
  if (!match) {
    try {
      match = await Match.create(buildDemoMatchPayload(normalizedId));
    } catch (err) {
      if (err.code === 11000) {
        match = await Match.findOne({ matchId: normalizedId });
      } else {
        throw err;
      }
    }
  }
  return match;
};

const upsertBatsmanStat = (match, name) => {
  let stat = match.batsmenStats.find((b) => b.name === name);
  if (!stat) {
    match.batsmenStats.push({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissal: null,
    });
    stat = match.batsmenStats[match.batsmenStats.length - 1];
  }
  return stat;
};

const upsertBowlerStat = (match, name) => {
  let stat = match.bowlersStats.find((b) => b.name === name);
  if (!stat) {
    match.bowlersStats.push({ name, legalBalls: 0, runsConceded: 0, wickets: 0 });
    stat = match.bowlersStats[match.bowlersStats.length - 1];
  }
  return stat;
};

const generateRealisticDelivery = () => {
  const r = Math.random();
  if (r < 0.28) return { batsmanRuns: 0, extrasType: 'none', isWicket: false };
  if (r < 0.56) return { batsmanRuns: 1, extrasType: 'none', isWicket: false };
  if (r < 0.67) return { batsmanRuns: 2, extrasType: 'none', isWicket: false };
  if (r < 0.70) return { batsmanRuns: 3, extrasType: 'none', isWicket: false };
  if (r < 0.82) return { batsmanRuns: 4, extrasType: 'none', isWicket: false };
  if (r < 0.89) return { batsmanRuns: 6, extrasType: 'none', isWicket: false };
  if (r < 0.925) return { batsmanRuns: 0, extrasType: 'wide', extras: 1, isWicket: false };
  if (r < 0.94) {
    const nbRuns = Math.random() < 0.5 ? 0 : Math.random() < 0.7 ? 1 : 4;
    return { batsmanRuns: nbRuns, extrasType: 'no_ball', extras: 1, isWicket: false };
  }
  if (r < 0.955) {
    const byeRuns = Math.random() < 0.75 ? 1 : 2;
    return { batsmanRuns: 0, extrasType: Math.random() < 0.5 ? 'bye' : 'leg_bye', extras: byeRuns, isWicket: false };
  }
  const wicketTypes = ['bowled', 'caught', 'lbw', 'caught', 'run_out', 'stumped'];
  const wicketType = wicketTypes[Math.floor(Math.random() * wicketTypes.length)];
  return { batsmanRuns: 0, extrasType: 'none', isWicket: true, wicketType };
};

const transitionToSecondInnings = (match) => {
  match.firstInningsSummary = {
    team: match.teams.batting,
    score: match.score,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
  };
  match.target = match.score + 1;
  match.innings = 2;
  match.score = 0;
  match.wickets = 0;
  match.legalBalls = 0;
  match.extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const newBatting = match.teams.teamB;
  const newBowling = match.teams.teamA;
  match.teams.batting = newBatting;
  match.teams.bowling = newBowling;

  const lineup = match.battingLineupB.length ? match.battingLineupB : TEAM_B_BATSMEN;
  const bowlers = match.bowlingLineupA.length ? match.bowlingLineupA : TEAM_A_BOWLERS;

  match.currentStriker = lineup[0];
  match.currentNonStriker = lineup[1];
  match.currentBowler = bowlers[0];
  match.battingOrderIndex = 2;
  match.bowlerIndex = 0;
  match.batsmenStats = [
    { name: lineup[0], runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: null },
    { name: lineup[1], runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: null },
  ];
  match.bowlersStats = [{ name: bowlers[0], legalBalls: 0, runsConceded: 0, wickets: 0 }];
  match.status = 'live';
};

const resetDemoMatchForContinuousPlay = (match) => {
  const fresh = buildDemoMatchPayload(match.matchId);
  const preservedLastSeq = match.lastSeq;
  Object.assign(match, fresh, { lastSeq: preservedLastSeq });
};

/**
 * Records a single delivery atomically for a match.
 * Guarantees monotonic unique seq, accurate cricket scoring, and non-blocking post-hooks.
 */
const recordDelivery = async (matchId = 'demo', deliveryInput = null, { autoResetDemo = true } = {}) => {
  const normalizedId = String(matchId).toLowerCase();

  return withMatchLock(normalizedId, async () => {
    const match = await ensureDemoMatch(normalizedId);

    // For continuous demo play, if match completed, start a fresh game seamlessly while keeping seq increasing!
    if (match.status === 'completed') {
      if (autoResetDemo) {
        resetDemoMatchForContinuousPlay(match);
      } else {
        throw new ApiError(400, 'Match is already completed', { code: 'MATCH_COMPLETED' });
      }
    }

    const rawDelivery = deliveryInput || generateRealisticDelivery();
    const delivery = normalizeDelivery(rawDelivery);

    // Determine over and ball label before incrementing legalBalls.
    const innings = match.innings;
    const currentOver = Math.floor(match.legalBalls / 6);
    const legalBallsInOver = match.legalBalls % 6;
    const ballNumberInOver = delivery.isLegal ? legalBallsInOver + 1 : legalBallsInOver + 1;

    const striker = match.currentStriker;
    const nonStriker = match.currentNonStriker;
    const bowler = match.currentBowler;

    // Assign strictly monotonic sequence number
    const nextSeq = match.lastSeq + 1;

    const ballDoc = {
      matchId: normalizedId,
      innings,
      seq: nextSeq,
      over: currentOver,
      ball: ballNumberInOver,
      runs: delivery.runs,
      batsmanRuns: delivery.batsmanRuns,
      extras: delivery.extras,
      extrasType: delivery.extrasType,
      isLegal: delivery.isLegal,
      isWicket: delivery.isWicket,
      wicketType: delivery.wicketType,
      batsman: striker,
      nonStriker,
      bowler,
      timestamp: new Date(),
    };

    const fallbackCommentary = buildFallbackCommentary(ballDoc);
    ballDoc.commentary = fallbackCommentary;
    ballDoc.aiCommentary = '';

    // Persist ball first (unique index { matchId, seq } protects against duplicates even across processes)
    const savedBall = await Ball.create(ballDoc);

    // Update match totals using single source of truth
    match.lastSeq = nextSeq;
    match.score += delivery.runs;

    if (delivery.extras > 0) {
      match.extras.total += delivery.extras;
      if (delivery.extrasType === 'wide') match.extras.wides += delivery.extras;
      if (delivery.extrasType === 'no_ball') match.extras.noBalls += delivery.extras;
      if (delivery.extrasType === 'bye') match.extras.byes += delivery.extras;
      if (delivery.extrasType === 'leg_bye') match.extras.legByes += delivery.extras;
    }

    if (delivery.isLegal) {
      match.legalBalls += 1;
    }

    const strikerStat = upsertBatsmanStat(match, striker);
    if (delivery.extrasType !== 'wide') {
      strikerStat.balls += 1;
    }
    strikerStat.runs += delivery.batsmanRuns;
    if (delivery.batsmanRuns === 4) strikerStat.fours += 1;
    if (delivery.batsmanRuns === 6) strikerStat.sixes += 1;

    const bowlerStat = upsertBowlerStat(match, bowler);
    if (delivery.isLegal) {
      bowlerStat.legalBalls += 1;
    }
    // Byes and leg-byes are NOT charged to the bowler
    if (delivery.extrasType !== 'bye' && delivery.extrasType !== 'leg_bye') {
      bowlerStat.runsConceded += delivery.runs;
    }

    let overCompleted = false;
    const completedOverNumber = currentOver;
    const completedInningsNumber = innings;

    if (delivery.isWicket) {
      match.wickets += 1;
      strikerStat.isOut = true;
      strikerStat.dismissal = delivery.wicketType;
      // Run-outs are not credited to the bowler
      if (delivery.wicketType !== 'run_out') {
        bowlerStat.wickets += 1;
      }

      if (match.wickets < 10) {
        const battingLineup =
          match.innings === 1
            ? match.battingLineupA.length
              ? match.battingLineupA
              : TEAM_A_BATSMEN
            : match.battingLineupB.length
              ? match.battingLineupB
              : TEAM_B_BATSMEN;
        const nextBat = battingLineup[match.battingOrderIndex] || `Batter ${match.battingOrderIndex + 1}`;
        match.battingOrderIndex += 1;
        match.currentStriker = nextBat;
        upsertBatsmanStat(match, nextBat);
      }
    } else {
      // Strike rotation on odd runs off bat or byes/leg-byes
      const runsForRotation =
        delivery.extrasType === 'wide' || delivery.extrasType === 'no_ball'
          ? delivery.batsmanRuns
          : delivery.runs;
      if (runsForRotation % 2 === 1) {
        match.currentStriker = nonStriker;
        match.currentNonStriker = striker;
      }
    }

    // End of over check (6 legal balls completed)
    if (delivery.isLegal && match.legalBalls > 0 && match.legalBalls % 6 === 0) {
      overCompleted = true;
      // Swap strike at end of over
      const temp = match.currentStriker;
      match.currentStriker = match.currentNonStriker;
      match.currentNonStriker = temp;

      const bowlingLineup =
        match.innings === 1
          ? match.bowlingLineupB.length
            ? match.bowlingLineupB
            : TEAM_B_BOWLERS
          : match.bowlingLineupA.length
            ? match.bowlingLineupA
            : TEAM_A_BOWLERS;
      match.bowlerIndex = (match.bowlerIndex + 1) % bowlingLineup.length;
      match.currentBowler = bowlingLineup[match.bowlerIndex];
      upsertBowlerStat(match, match.currentBowler);
    }

    const inningsFinished = match.wickets >= 10 || match.legalBalls >= match.maxOvers * 6;
    const targetChased = match.innings === 2 && match.target !== null && match.score >= match.target;

    if (targetChased) {
      match.status = 'completed';
      match.resultText = `${match.teams.batting} won by ${10 - match.wickets} wicket${10 - match.wickets === 1 ? '' : 's'}`;
    } else if (inningsFinished && match.innings === 1) {
      transitionToSecondInnings(match);
    } else if (inningsFinished && match.innings === 2) {
      match.status = 'completed';
      if (match.score === match.target - 1) {
        match.resultText = 'Match tied!';
      } else {
        const margin = match.target - 1 - match.score;
        match.resultText = `${match.teams.bowling} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    }

    await match.save();

    const recentBalls = await Ball.find({ matchId: normalizedId })
      .sort({ seq: -1 })
      .limit(12)
      .lean();
    recentBalls.reverse();

    const scoreboard = buildScoreboardSnapshot(match, recentBalls);
    const ballEvent = savedBall.toEventJSON();

    // 1. Score completed over predictions (fast DB update)
    if (overCompleted && deliveryHooks.onOverCompleted) {
      try {
        await deliveryHooks.onOverCompleted({
          matchId: normalizedId,
          innings: completedInningsNumber,
          over: completedOverNumber,
        });
      } catch (err) {
        console.error('[PREDICTIONS] Error scoring completed over:', err.message);
      }
    }

    // 2. Broadcast ball immediately over WebSocket (NEVER blocked by AI commentary!)
    if (deliveryHooks.onBallRecorded) {
      deliveryHooks.onBallRecorded({
        matchId: normalizedId,
        ballEvent,
        scoreboard,
      });
    }

    // 3. Trigger AI commentary asynchronously (fire-and-forget)
    if (deliveryHooks.onCommentaryQueued) {
      setImmediate(() => {
        deliveryHooks.onCommentaryQueued(savedBall.toObject()).catch((err) => {
          console.error('[AI-COMMENTARY] Background task error:', err.message);
        });
      });
    }

    return { ball: ballEvent, scoreboard, overCompleted };
  });
};

const listMatches = async () => {
  await ensureDemoMatch('demo');
  const matches = await Match.find().sort({ updatedAt: -1 }).lean();

  const summaries = await Promise.all(
    matches.map(async (match) => {
      const recentBalls = await Ball.find({ matchId: match.matchId })
        .sort({ seq: -1 })
        .limit(12)
        .lean();
      recentBalls.reverse();
      return buildScoreboardSnapshot(match, recentBalls);
    })
  );

  return summaries;
};

const getMatchSnapshot = async (matchId) => {
  const normalizedId = String(matchId).toLowerCase();
  const match = await Match.findOne({ matchId: normalizedId }).lean();
  if (!match) {
    throw new ApiError(404, `Match not found: ${matchId}`, { code: 'MATCH_NOT_FOUND' });
  }
  const recentBalls = await Ball.find({ matchId: normalizedId })
    .sort({ seq: -1 })
    .limit(12)
    .lean();
  recentBalls.reverse();
  return buildScoreboardSnapshot(match, recentBalls);
};

const getBallsSince = async (matchId, sinceSeq = 0, limit = 500) => {
  const normalizedId = String(matchId).toLowerCase();
  const parsedSince = Number.isFinite(Number(sinceSeq)) ? Math.max(0, Math.floor(Number(sinceSeq))) : 0;
  const parsedLimit = Math.min(Math.max(1, Number(limit) || 500), 2000);

  const balls = await Ball.find({
    matchId: normalizedId,
    seq: { $gt: parsedSince },
  })
    .sort({ seq: 1 })
    .limit(parsedLimit)
    .exec();

  return balls.map((b) => b.toEventJSON());
};

const getRecentBalls = async (matchId, limit = 30) => {
  const normalizedId = String(matchId).toLowerCase();
  const parsedLimit = Math.min(Math.max(1, Number(limit) || 30), 200);
  const balls = await Ball.find({ matchId: normalizedId })
    .sort({ seq: -1 })
    .limit(parsedLimit)
    .exec();
  return balls.reverse().map((b) => b.toEventJSON());
};

module.exports = {
  withMatchLock,
  registerDeliveryHooks,
  ensureDemoMatch,
  recordDelivery,
  listMatches,
  getMatchSnapshot,
  getBallsSince,
  getRecentBalls,
  generateRealisticDelivery,
  formatOvers,
  calculateRunRate,
};
