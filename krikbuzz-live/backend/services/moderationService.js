const { isAiConfigured, generateText } = require('./aiClient');

// Defense-in-depth deterministic moderation patterns (catches abuse even when AI is offline/unconfigured).
const BLOCKED_PATTERNS = [
  /\b(kill\s+you(rself)?|i\s+will\s+kill|murder\s+you|die\s+you|stab\s+you|shoot\s+you|bomb\s+the)\b/i,
  /\b(fuck(ing|er|ed)?|motherfuck(er|ing)?|bitch(es)?|asshole|bastard|dickhead|slut|whore|cunt|retard(ed)?)\b/i,
  /\b(nigger|faggot|kike|chink|spic|paki)\b/i,
  /\b(hate\s+all\s+\w+|go\s+back\s+to\s+your\s+country|you\s+are\s+trash|piece\s+of\s+shit)\b/i,
  /\b(kys|burn\s+in\s+hell|hope\s+you\s+die)\b/i,
];

const checkLocalModeration = (text) => {
  const normalized = String(text || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message rejected by moderation for abusive, hateful, or threatening content.',
        source: 'local_filter',
      };
    }
  }
  return { allowed: true, reason: null, source: 'local_filter' };
};

/**
 * Moderates fan chat text BEFORE saving or broadcasting.
 * Combines fast deterministic safety checks with Gemini/Groq AI moderation when configured.
 */
const moderateChatMessage = async (text) => {
  const localResult = checkLocalModeration(text);
  if (!localResult.allowed) {
    return localResult;
  }

  if (!isAiConfigured()) {
    return { allowed: true, reason: null, source: 'local_filter' };
  }

  try {
    const raw = await generateText({
      systemPrompt:
        'You are a strict content moderation classifier for a live sports fan chat. ' +
        'Flag abusive, hateful, racist, sexist, threatening, sexually explicit, or harassing messages. ' +
        'Allow normal excited cricket banter (e.g., "What a shot!", "Bad ball", "Bowled him!"). ' +
        'Respond ONLY with a single word: ALLOW or BLOCK.',
      userPrompt: `Classify this fan chat message:\n"${String(text).replace(/"/g, '\\"')}"`,
      maxTokens: 10,
      temperature: 0,
      timeoutMs: 4000,
    });

    if (raw && raw.toUpperCase().includes('BLOCK')) {
      return {
        allowed: false,
        reason: 'Message rejected by AI moderation for inappropriate or abusive language.',
        source: 'ai_moderation',
      };
    }
  } catch (_err) {
    // Graceful fallback: local safety check already passed.
  }

  return { allowed: true, reason: null, source: 'ai_moderation' };
};

module.exports = {
  moderateChatMessage,
  checkLocalModeration,
};
