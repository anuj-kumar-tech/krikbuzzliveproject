/**
 * Single source of truth for cricket scoring rules and calculations.
 * Used consistently by simulator, scoreboard API, predictions, WebSockets, and AI assistant.
 */

const formatOvers = (legalBalls = 0) => {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
};

const calculateRunRate = (runs = 0, legalBalls = 0) => {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  if (safeBalls === 0) return 0;
  const oversFaced = safeBalls / 6;
  return Number((runs / oversFaced).toFixed(2));
};

const calculateStrikeRate = (runs = 0, balls = 0) => {
  if (!balls || balls <= 0) return 0;
  return Number(((runs / balls) * 100).toFixed(2));
};

const calculateEconomy = (runsConceded = 0, legalBalls = 0) => {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number((runsConceded / (legalBalls / 6)).toFixed(2));
};

const getCurrentOverNumber = (legalBalls = 0) => Math.floor(Math.max(0, legalBalls) / 6);

const getOverBucket = (runs = 0) => {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
};

/**
 * Classifies a delivery according to cricket laws.
 * - Wides and no-balls do NOT increment legal ball count.
 * - Byes and leg-byes DO increment legal ball count and count as extras (not batsman runs).
 * - Wickets on wides can only be stumped or run_out; on no_ball only run_out.
 */
const normalizeDelivery = (input = {}) => {
  const extrasType = input.extrasType || 'none';
  let batsmanRuns = Math.max(0, Math.floor(Number(input.batsmanRuns) || 0));
  let extras = Math.max(0, Math.floor(Number(input.extras) || 0));
  let isLegal = true;
  let isWicket = Boolean(input.isWicket);
  let wicketType = isWicket ? input.wicketType || 'caught' : 'none';

  if (extrasType === 'wide') {
    isLegal = false;
    batsmanRuns = 0; // You cannot score off the bat on a wide
    extras = Math.max(1, extras || 1);
    if (isWicket && !['stumped', 'run_out'].includes(wicketType)) {
      isWicket = false;
      wicketType = 'none';
    }
  } else if (extrasType === 'no_ball') {
    isLegal = false;
    extras = Math.max(1, extras || 1);
    if (isWicket && wicketType !== 'run_out') {
      isWicket = false;
      wicketType = 'none';
    }
  } else if (extrasType === 'bye' || extrasType === 'leg_bye') {
    isLegal = true;
    batsmanRuns = 0;
    extras = Math.max(1, extras || 1);
    if (isWicket && wicketType !== 'run_out') {
      isWicket = false;
      wicketType = 'none';
    }
  } else {
    isLegal = true;
    extras = 0;
  }

  const runs = batsmanRuns + extras;

  return {
    runs,
    batsmanRuns,
    extras,
    extrasType,
    isLegal,
    isWicket,
    wicketType,
  };
};

/**
 * Generates deterministic, factual commentary strictly from delivery data.
 * Used immediately before async AI commentary finishes, and as a fallback if AI fails.
 */
const buildFallbackCommentary = (ball) => {
  const overLabel = `${ball.over}.${ball.ball}`;
  if (ball.isWicket) {
    const typeLabel =
      ball.wicketType && ball.wicketType !== 'none'
        ? ball.wicketType.replace('_', ' ')
        : 'out';
    return `${overLabel}: WICKET! ${ball.batsman} is ${typeLabel} off ${ball.bowler}.`;
  }
  if (ball.extrasType === 'wide') {
    return `${overLabel}: Wide ball from ${ball.bowler}, ${ball.extras} extra run${ball.extras === 1 ? '' : 's'} added.`;
  }
  if (ball.extrasType === 'no_ball') {
    return `${overLabel}: No-ball by ${ball.bowler}! ${ball.runs} total run${ball.runs === 1 ? '' : 's'} from the delivery.`;
  }
  if (ball.extrasType === 'bye') {
    return `${overLabel}: ${ball.extras} bye${ball.extras === 1 ? '' : 's'} taken by ${ball.batsman} off ${ball.bowler}.`;
  }
  if (ball.extrasType === 'leg_bye') {
    return `${overLabel}: ${ball.extras} leg bye${ball.extras === 1 ? '' : 's'} off ${ball.bowler}.`;
  }
  if (ball.batsmanRuns === 6) {
    return `${overLabel}: SIX! ${ball.batsman} launches ${ball.bowler} over the boundary.`;
  }
  if (ball.batsmanRuns === 4) {
    return `${overLabel}: FOUR! ${ball.batsman} strikes ${ball.bowler} cleanly to the rope.`;
  }
  if (ball.batsmanRuns === 0) {
    return `${overLabel}: Dot ball from ${ball.bowler} to ${ball.batsman}.`;
  }
  if (ball.batsmanRuns === 1) {
    return `${overLabel}: Single taken by ${ball.batsman} off ${ball.bowler}.`;
  }
  return `${overLabel}: ${ball.batsmanRuns} runs scored by ${ball.batsman} off ${ball.bowler}.`;
};

const formatBallChip = (ball) => {
  if (ball.isWicket) return 'W';
  if (ball.extrasType === 'wide') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd';
  if (ball.extrasType === 'no_ball') return ball.batsmanRuns > 0 ? `${ball.runs}Nb` : 'Nb';
  if (ball.extrasType === 'bye') return `${ball.extras}B`;
  if (ball.extrasType === 'leg_bye') return `${ball.extras}Lb`;
  return String(ball.runs);
};

const buildScoreboardSnapshot = (match, recentBalls = []) => {
  const overs = formatOvers(match.legalBalls);
  const runRate = calculateRunRate(match.score, match.legalBalls);
  const strikerStats = (match.batsmenStats || []).find((b) => b.name === match.currentStriker) || {
    name: match.currentStriker,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
  };
  const nonStrikerStats = (match.batsmenStats || []).find((b) => b.name === match.currentNonStriker) || {
    name: match.currentNonStriker,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
  };
  const bowlerStats = (match.bowlersStats || []).find((b) => b.name === match.currentBowler) || {
    name: match.currentBowler,
    legalBalls: 0,
    runsConceded: 0,
    wickets: 0,
  };

  const lastSixDeliveries = recentBalls
    .slice(-6)
    .map((b) => ({
      seq: b.seq,
      over: b.over,
      ball: b.ball,
      runs: b.runs,
      isLegal: b.isLegal,
      isWicket: b.isWicket,
      extrasType: b.extrasType,
      label: formatBallChip(b),
    }));

  const currentInningsOver = getCurrentOverNumber(match.legalBalls);
  const hasBallInCurrentOver = recentBalls.some(
    (b) => b.innings === match.innings && b.over === currentInningsOver
  );

  // Next predictable over is always strictly before its first delivery starts.
  const nextPredictableOver = hasBallInCurrentOver ? currentInningsOver + 1 : currentInningsOver;

  return {
    matchId: match.matchId,
    title: match.title,
    format: match.format,
    maxOvers: match.maxOvers,
    venue: match.venue,
    status: match.status,
    teams: match.teams,
    battingTeam: match.teams.batting,
    bowlingTeam: match.teams.bowling,
    innings: match.innings,
    score: match.score,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    overs,
    runRate,
    extras: match.extras,
    target: match.target,
    firstInningsSummary: match.firstInningsSummary,
    resultText: match.resultText,
    lastSeq: match.lastSeq,
    currentOver: currentInningsOver,
    nextPredictableOver,
    currentBatsman: {
      name: strikerStats.name,
      runs: strikerStats.runs,
      balls: strikerStats.balls,
      fours: strikerStats.fours,
      sixes: strikerStats.sixes,
      strikeRate: calculateStrikeRate(strikerStats.runs, strikerStats.balls),
    },
    nonStriker: {
      name: nonStrikerStats.name,
      runs: nonStrikerStats.runs,
      balls: nonStrikerStats.balls,
      fours: nonStrikerStats.fours,
      sixes: nonStrikerStats.sixes,
      strikeRate: calculateStrikeRate(nonStrikerStats.runs, nonStrikerStats.balls),
    },
    currentBowler: {
      name: bowlerStats.name,
      overs: formatOvers(bowlerStats.legalBalls),
      legalBalls: bowlerStats.legalBalls,
      runsConceded: bowlerStats.runsConceded,
      wickets: bowlerStats.wickets,
      economy: calculateEconomy(bowlerStats.runsConceded, bowlerStats.legalBalls),
    },
    lastSixDeliveries,
    updatedAt: match.updatedAt,
  };
};

module.exports = {
  formatOvers,
  calculateRunRate,
  calculateStrikeRate,
  calculateEconomy,
  getCurrentOverNumber,
  getOverBucket,
  normalizeDelivery,
  buildFallbackCommentary,
  formatBallChip,
  buildScoreboardSnapshot,
};
