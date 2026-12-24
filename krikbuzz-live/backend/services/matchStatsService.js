const Match = require('../models/Match');
const Ball = require('../models/Ball');
const ApiError = require('../utils/ApiError');
const { formatOvers, calculateRunRate, calculateStrikeRate, calculateEconomy } = require('./scoringEngine');

/**
 * Data retrieval layer calculating factual statistics strictly from MongoDB.
 * Used by Ask the Match AI assistant and Admin statistics dashboard.
 */
const getMatchStatistics = async (matchId) => {
  const normalizedId = String(matchId).toLowerCase();
  const match = await Match.findOne({ matchId: normalizedId }).lean();
  if (!match) {
    throw new ApiError(404, `Match not found: ${matchId}`, { code: 'MATCH_NOT_FOUND' });
  }

  const previousInningsBall = await Ball.findOne({
    matchId: normalizedId,
    innings: { $ne: match.innings },
  })
    .sort({ seq: -1 })
    .select({ seq: 1 })
    .lean();
  const inningsBalls = await Ball.find({
    matchId: normalizedId,
    innings: match.innings,
    seq: { $gt: previousInningsBall?.seq || 0 },
  })
    .sort({ seq: 1 })
    .lean();

  const totalBalls = await Ball.countDocuments({ matchId: normalizedId });

  const batsmen = (match.batsmenStats || []).map((b) => ({
    name: b.name,
    runs: b.runs,
    balls: b.balls,
    fours: b.fours,
    sixes: b.sixes,
    isOut: b.isOut,
    dismissal: b.dismissal,
    strikeRate: calculateStrikeRate(b.runs, b.balls),
  }));

  const bowlers = (match.bowlersStats || []).map((bw) => ({
    name: bw.name,
    overs: formatOvers(bw.legalBalls),
    legalBalls: bw.legalBalls,
    runsConceded: bw.runsConceded,
    wickets: bw.wickets,
    economy: calculateEconomy(bw.runsConceded, bw.legalBalls),
  }));

  const sortedBatsmen = [...batsmen].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const topScorer = sortedBatsmen.length > 0 && sortedBatsmen[0].runs > 0 ? sortedBatsmen[0] : sortedBatsmen[0] || null;

  const sortedBowlers = [...bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
  const topBowler = sortedBowlers.length > 0 && sortedBowlers[0].wickets > 0 ? sortedBowlers[0] : null;

  let fours = 0;
  let sixes = 0;
  let dotBalls = 0;
  const overMap = new Map();

  for (const ball of inningsBalls) {
    if (ball.batsmanRuns === 4) fours += 1;
    if (ball.batsmanRuns === 6) sixes += 1;
    if (ball.isLegal && ball.runs === 0 && !ball.isWicket) dotBalls += 1;

    if (!overMap.has(ball.over)) {
      overMap.set(ball.over, {
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        extras: 0,
        events: [],
      });
    }
    const overSummary = overMap.get(ball.over);
    overSummary.runs += ball.runs;
    overSummary.extras += ball.extras || 0;
    if (ball.isLegal) overSummary.legalBalls += 1;
    if (ball.isWicket) overSummary.wickets += 1;
    overSummary.events.push({
      ball: `${ball.over}.${ball.ball}`,
      runs: ball.runs,
      isWicket: ball.isWicket,
      extrasType: ball.extrasType,
      batsman: ball.batsman,
      bowler: ball.bowler,
    });
  }

  const oversBreakdown = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const completedOvers = oversBreakdown.filter((o) => o.legalBalls >= 6);
  const lastOver = completedOvers.length > 0
    ? completedOvers[completedOvers.length - 1]
    : oversBreakdown.length > 0
      ? oversBreakdown[oversBreakdown.length - 1]
      : null;

  const recentWickets = inningsBalls
    .filter((b) => b.isWicket)
    .slice(-5)
    .map((b) => ({
      overBall: `${b.over}.${b.ball}`,
      batsman: b.batsman,
      bowler: b.bowler,
      wicketType: b.wicketType,
    }));

  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    venue: match.venue,
    format: match.format,
    innings: match.innings,
    battingTeam: match.teams.batting,
    bowlingTeam: match.teams.bowling,
    score: match.score,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    overs: formatOvers(match.legalBalls),
    runRate: calculateRunRate(match.score, match.legalBalls),
    extras: match.extras,
    target: match.target,
    firstInningsSummary: match.firstInningsSummary,
    currentStriker: match.currentStriker,
    currentNonStriker: match.currentNonStriker,
    currentBowler: match.currentBowler,
    totalBallsRecorded: totalBalls,
    currentInningsBallsRecorded: inningsBalls.length,
    fours,
    sixes,
    dotBalls,
    topScorer,
    topBowler,
    batsmen,
    bowlers,
    oversBreakdown,
    lastOver,
    recentWickets,
  };
};

module.exports = { getMatchStatistics };
