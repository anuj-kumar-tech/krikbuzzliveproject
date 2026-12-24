const { getMatchStatistics } = require('./matchStatsService');
const { isAiConfigured, generateText } = require('./aiClient');

const UNKNOWN_ANSWER = "I don't have enough match data to answer that question accurately.";

const OVER_ORDINALS = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
};

const findOverNumber = (question) => {
  const match = question.match(
    /\b(?:(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|\d{1,2})(?:st|nd|rd|th)?\s+over|over\s+(?:number\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|\d{1,2})(?:st|nd|rd|th)?)\b/i
  );
  if (!match) return null;

  const ordinal = (match[1] || match[2]).toLowerCase();
  return OVER_ORDINALS[ordinal] || Number(ordinal);
};

const findMentionedBatsman = (question, batsmen) => {
  const q = question.toLowerCase();
  return batsmen.find((b) => {
    const full = b.name.toLowerCase();
    const parts = full.split(/[\s.]+/).filter((p) => p.length >= 3);
    return q.includes(full) || parts.some((part) => new RegExp(`\\b${part}\\b`, 'i').test(q));
  });
};

const findMentionedBowler = (question, bowlers) => {
  const q = question.toLowerCase();
  return bowlers.find((bw) => {
    const full = bw.name.toLowerCase();
    const parts = full.split(/[\s.]+/).filter((p) => p.length >= 3);
    return q.includes(full) || parts.some((part) => new RegExp(`\\b${part}\\b`, 'i').test(q));
  });
};

const isObviouslyOutOfScope = (q) => {
  return /\b(weather|temperature|rain tomorrow|forecast|world cup \d{4}|ipl \d{4}|who won the \d{4}|stock|bitcoin|president|capital of|recipe|movie|election|next match|ticket price|injury history|salary|wife|age of|height of|career runs|career wickets|all-time)\b/i.test(
    q
  );
};

/**
 * Deterministic backend calculations for factual/numerical questions so the LLM never hallucinates numbers.
 */
const tryDeterministicAnswer = (question, stats) => {
  const q = question.trim().toLowerCase();

  if (isObviouslyOutOfScope(q)) {
    return UNKNOWN_ANSWER;
  }

  // No deliveries yet guard for ball-dependent stats
  if (stats.currentInningsBallsRecorded === 0 && !/(who is.*batting|who is.*bowling|current bowler|venue|teams)/i.test(q)) {
    return UNKNOWN_ANSWER;
  }

  // Specific batsman runs / stats (skip team-level questions like "the batting team")
  const runsByPlayerMatch = q.match(/how many runs (?:did|has) (.+?) (?:score|scored|made|make)/i);
  if (runsByPlayerMatch) {
    const subject = runsByPlayerMatch[1].trim().toLowerCase();
    const isTeamSubject =
      /\b(the team|batting team|this team|their team|team|they|side|innings)\b/.test(subject) ||
      subject.includes(stats.battingTeam.toLowerCase());
    if (!isTeamSubject) {
      const mentioned = findMentionedBatsman(question, stats.batsmen);
      if (!mentioned) return UNKNOWN_ANSWER;
      return `${mentioned.name} has scored ${mentioned.runs} run${mentioned.runs === 1 ? '' : 's'} off ${mentioned.balls} ball${mentioned.balls === 1 ? '' : 's'} (${mentioned.fours} four${mentioned.fours === 1 ? '' : 's'}, ${mentioned.sixes} six${mentioned.sixes === 1 ? '' : 'es'}, SR ${mentioned.strikeRate}).`;
    }
  }

  // Specific bowler wickets / figures (skip team-level questions)
  const wicketsByBowlerMatch = q.match(/how many wickets (?:did|has) (.+?) (?:take|taken|got|get)/i);
  if (wicketsByBowlerMatch) {
    const subject = wicketsByBowlerMatch[1].trim().toLowerCase();
    const isTeamSubject =
      /\b(the team|bowling team|batting team|this team|team|they|side|fallen)\b/.test(subject) ||
      subject.includes(stats.bowlingTeam.toLowerCase());
    if (!isTeamSubject) {
      const mentioned = findMentionedBowler(question, stats.bowlers);
      if (!mentioned) return UNKNOWN_ANSWER;
      return `${mentioned.name} has taken ${mentioned.wickets} wicket${mentioned.wickets === 1 ? '' : 's'} in ${mentioned.overs} overs, conceding ${mentioned.runsConceded} run${mentioned.runsConceded === 1 ? '' : 's'} (economy ${mentioned.economy}).`;
    }
  }

  // Top scorer
  if (/(top scorer|highest scorer|leading scorer|most runs)/i.test(q)) {
    if (!stats.topScorer) return UNKNOWN_ANSWER;
    return `${stats.topScorer.name} is the top scorer with ${stats.topScorer.runs} run${stats.topScorer.runs === 1 ? '' : 's'} off ${stats.topScorer.balls} ball${stats.topScorer.balls === 1 ? '' : 's'} (SR ${stats.topScorer.strikeRate}).`;
  }

  // Top / best bowler
  if (/(top bowler|best bowler|leading wicket|most wickets)/i.test(q)) {
    if (!stats.topBowler) {
      return `No wickets have fallen yet in the current innings. ${stats.currentBowler} is currently bowling.`;
    }
    return `${stats.topBowler.name} leads the bowling with ${stats.topBowler.wickets} wicket${stats.topBowler.wickets === 1 ? '' : 's'} for ${stats.topBowler.runsConceded} run${stats.topBowler.runsConceded === 1 ? '' : 's'} in ${stats.topBowler.overs} overs.`;
  }

  // Current run rate
  if (/(run rate|scoring rate|\bcrr\b)/i.test(q)) {
    return `The current run rate is ${stats.runRate} (${stats.battingTeam}: ${stats.score}/${stats.wickets} in ${stats.overs} overs).`;
  }

  // Current bowler
  if (/(current bowler|who is bowling|who's bowling)/i.test(q)) {
    const bw = stats.bowlers.find((b) => b.name === stats.currentBowler);
    if (!bw) return `The current bowler is ${stats.currentBowler}.`;
    return `The current bowler is ${bw.name} (${bw.wickets}/${bw.runsConceded} in ${bw.overs} overs, economy ${bw.economy}).`;
  }

  // Current batsmen
  if (/(who is batting|current batsman|current batsmen|on strike|at the crease)/i.test(q)) {
    return `${stats.currentStriker} (on strike) and ${stats.currentNonStriker} are currently batting for ${stats.battingTeam}.`;
  }

  // Total sixes
  if (/\bsixes\b|how many six/i.test(q)) {
    return `${stats.sixes} six${stats.sixes === 1 ? '' : 'es'} ${stats.sixes === 1 ? 'has' : 'have'} been hit in innings ${stats.innings} so far.`;
  }

  // Total fours
  if (/\bfours\b|how many four|boundaries/i.test(q)) {
    return `${stats.fours} four${stats.fours === 1 ? '' : 's'} and ${stats.sixes} six${stats.sixes === 1 ? '' : 'es'} have been hit in innings ${stats.innings} so far.`;
  }

  // Extras
  if (/\bextras\b/i.test(q)) {
    return `There have been ${stats.extras.total} extra${stats.extras.total === 1 ? '' : 's'} in innings ${stats.innings} (wides: ${stats.extras.wides}, no-balls: ${stats.extras.noBalls}, byes: ${stats.extras.byes}, leg-byes: ${stats.extras.legByes}).`;
  }

  // Wickets fallen
  if (/(how many wickets|wickets fallen|wickets lost|wickets down)/i.test(q)) {
    return `${stats.wickets} wicket${stats.wickets === 1 ? '' : 's'} ${stats.wickets === 1 ? 'has' : 'have'} fallen in innings ${stats.innings} (${stats.battingTeam}: ${stats.score}/${stats.wickets} in ${stats.overs} overs).`;
  }

  // Total runs / score
  if (/(how many runs|what is the score|current score|team score|total runs|score\?)/i.test(q)) {
    return `${stats.battingTeam} has scored ${stats.score} run${stats.score === 1 ? '' : 's'} for the loss of ${stats.wickets} wicket${stats.wickets === 1 ? '' : 's'} in ${stats.overs} overs (run rate ${stats.runRate}).`;
  }

  // Overs bowled
  if (/(how many overs|current over|overs bowled)/i.test(q)) {
    return `${stats.overs} overs have been bowled in innings ${stats.innings} by ${stats.bowlingTeam}.`;
  }

  const requestedOver = findOverNumber(q);
  if (requestedOver && /\b(?:runs?|score|scored|happened|total)\b/i.test(q)) {
    const over = stats.oversBreakdown.find((item) => item.over === requestedOver - 1);
    if (!over) return UNKNOWN_ANSWER;

    const progress = over.legalBalls >= 6 ? '' : ' so far';
    return `In over ${requestedOver} of innings ${stats.innings}, ${over.runs} run${over.runs === 1 ? ' was' : 's were'} scored${progress} with ${over.wickets} wicket${over.wickets === 1 ? '' : 's'} fallen.`;
  }

  // Last over summary
  if (/(last over|previous over|recent over|what happened in the last over)/i.test(q)) {
    if (!stats.lastOver) return UNKNOWN_ANSWER;
    const ballSummary = stats.lastOver.events
      .map((e) => (e.isWicket ? 'W' : e.extrasType !== 'none' ? `${e.runs}(${e.extrasType})` : `${e.runs}`))
      .join(', ');
    return `In over ${stats.lastOver.over + 1}, ${stats.lastOver.runs} run${stats.lastOver.runs === 1 ? '' : 's'} were scored with ${stats.lastOver.wickets} wicket${stats.lastOver.wickets === 1 ? '' : 's'} fallen (balls: ${ballSummary}).`;
  }

  // Venue / teams
  if (/(venue|stadium|where is the match)/i.test(q)) {
    return `This match is being played at ${stats.venue}.`;
  }
  if (/(which teams|who is playing|what teams)/i.test(q)) {
    return `${stats.battingTeam} is batting against ${stats.bowlingTeam} in ${stats.title}.`;
  }

  if (/\bwhat(?:'s|s| is)\s+(?:going on|happening)\b|\bgive me (?:a )?match update\b|\bcurrent match situation\b/i.test(q)) {
    return `Current match update: ${stats.battingTeam} are ${stats.score}/${stats.wickets} after ${stats.overs} overs (run rate ${stats.runRate}). ${stats.currentStriker} is on strike with ${stats.currentNonStriker}, and ${stats.currentBowler} is bowling.`;
  }

  return null;
};

const askMatchAssistant = async (matchId, question) => {
  const trimmed = String(question || '').trim();
  if (!trimmed) {
    return { answer: UNKNOWN_ANSWER, source: 'validation' };
  }

  const stats = await getMatchStatistics(matchId);

  // 1. Always prefer deterministic backend calculations for factual/numerical questions.
  const directAnswer = tryDeterministicAnswer(trimmed, stats);
  if (directAnswer !== null) {
    return {
      answer: directAnswer,
      source: directAnswer === UNKNOWN_ANSWER ? 'out_of_scope' : 'match_stats',
    };
  }

  // 2. If AI is configured, pass strictly structured stored facts to the LLM.
  if (isAiConfigured()) {
    try {
      const llmAnswer = await generateText({
        systemPrompt:
          'You are "Ask the Match", a strictly grounded cricket match assistant. ' +
          'Answer ONLY using the exact JSON match facts provided below. ' +
          'NEVER invent player names, statistics, scores, overs, or events. ' +
          `If the question cannot be answered from the provided facts, respond EXACTLY with: "${UNKNOWN_ANSWER}"`,
        userPrompt: `Match Facts JSON:\n${JSON.stringify(stats)}\n\nQuestion: ${trimmed}`,
        maxTokens: 160,
        temperature: 0.1,
        timeoutMs: 6000,
      });

      if (llmAnswer) {
        return { answer: llmAnswer, source: 'grounded_ai' };
      }
    } catch (_err) {
      // Safe fallback when AI service is unavailable
    }
  }

  // 3. Safe fallback when neither deterministic retrieval nor AI can answer.
  return { answer: UNKNOWN_ANSWER, source: 'insufficient_data' };
};

module.exports = {
  UNKNOWN_ANSWER,
  askMatchAssistant,
};
