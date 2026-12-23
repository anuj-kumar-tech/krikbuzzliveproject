const Ball = require('../models/Ball');
const { isAiConfigured, generateText } = require('./aiClient');
const { buildFallbackCommentary } = require('./scoringEngine');

let onCommentaryUpdated = null;
const setCommentaryUpdateHandler = (handler) => {
  onCommentaryUpdated = handler;
};

/**
 * Generates exactly one grounded commentary line for a recorded ball.
 * Never blocks the live scoreboard or WebSocket ball broadcast.
 */
const generateBallCommentary = async (ball) => {
  const fallback = buildFallbackCommentary(ball);

  if (!isAiConfigured()) {
    return fallback;
  }

  try {
    const facts = {
      overBall: `${ball.over}.${ball.ball}`,
      innings: ball.innings,
      batsman: ball.batsman,
      bowler: ball.bowler,
      totalRuns: ball.runs,
      batsmanRuns: ball.batsmanRuns,
      extras: ball.extras,
      extrasType: ball.extrasType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      isLegal: ball.isLegal,
    };

    const generated = await generateText({
      systemPrompt:
        'You are a concise, energetic cricket commentator. Write EXACTLY one sentence of live commentary ' +
        'describing ONLY the provided delivery JSON. Never invent player stats, match totals, venues, or unmentioned events.',
      userPrompt: `Delivery data: ${JSON.stringify(facts)}`,
      maxTokens: 60,
      temperature: 0.5,
      timeoutMs: 5000,
    });

    if (generated) {
      // Ensure single-line clean output
      return generated.replace(/\s+/g, ' ').trim();
    }
  } catch (_err) {
    // Graceful deterministic fallback
  }

  return fallback;
};

const processCommentaryJob = async (ballDoc) => {
  const text = await generateBallCommentary(ballDoc);

  await Ball.updateOne(
    { matchId: ballDoc.matchId, seq: ballDoc.seq },
    {
      $set: {
        aiCommentary: text,
        commentary: text,
      },
    }
  );

  if (onCommentaryUpdated) {
    onCommentaryUpdated({
      matchId: ballDoc.matchId,
      seq: ballDoc.seq,
      aiCommentary: text,
      commentary: text,
    });
  }

  return text;
};

module.exports = {
  generateBallCommentary,
  processCommentaryJob,
  setCommentaryUpdateHandler,
};
