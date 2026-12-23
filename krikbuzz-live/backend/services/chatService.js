const ChatMessage = require('../models/ChatMessage');
const Match = require('../models/Match');
const ApiError = require('../utils/ApiError');
const { chatRateLimiter } = require('./rateLimiter');
const { moderateChatMessage } = require('./moderationService');

let onChatMessageBroadcast = null;
const setChatBroadcastHandler = (handler) => {
  onChatBroadcast = handler;
};

const postChatMessage = async ({ matchId, user, text }) => {
  const normalizedMatchId = String(matchId).toLowerCase();
  const trimmed = String(text || '').trim();

  if (!trimmed) {
    throw new ApiError(400, 'Message text cannot be empty', { code: 'EMPTY_MESSAGE' });
  }
  if (trimmed.length > 500) {
    throw new ApiError(400, 'Message cannot exceed 500 characters', { code: 'MESSAGE_TOO_LONG' });
  }

  const matchExists = await Match.exists({ matchId: normalizedMatchId });
  if (!matchExists) {
    throw new ApiError(404, `Match not found: ${matchId}`, { code: 'MATCH_NOT_FOUND' });
  }

  // Server-side rate limit: max 5 messages per 10 seconds per user
  const rate = chatRateLimiter.check(user._id);
  if (!rate.allowed) {
    throw new ApiError(
      429,
      `Rate limit exceeded. Please wait ${Math.ceil(rate.retryAfterMs / 1000)} second(s) before sending another message.`,
      {
        code: 'RATE_LIMITED',
        details: { retryAfterMs: rate.retryAfterMs },
      }
    );
  }

  // Server-side AI + local safety moderation BEFORE saving or broadcasting
  const moderation = await moderateChatMessage(trimmed);
  if (!moderation.allowed) {
    throw new ApiError(422, moderation.reason, {
      code: 'MODERATION_REJECTED',
      details: { source: moderation.source },
    });
  }

  const saved = await ChatMessage.create({
    matchId: normalizedMatchId,
    userId: user._id,
    userName: user.name,
    text: trimmed,
    timestamp: new Date(),
  });

  const payload = saved.toPublicJSON();

  if (onChatMessageBroadcast) {
    onChatMessageBroadcast({ matchId: normalizedMatchId, message: payload });
  }

  return payload;
};

const getChatHistory = async (matchId, { limit = 50, before = null } = {}) => {
  const normalizedMatchId = String(matchId).toLowerCase();
  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 100);

  const query = { matchId: normalizedMatchId };
  if (before) {
    const beforeDate = new Date(before);
    if (!Number.isNaN(beforeDate.getTime())) {
      query.timestamp = { $lt: beforeDate };
    }
  }

  const docs = await ChatMessage.find(query)
    .sort({ timestamp: -1 })
    .limit(safeLimit)
    .exec();

  const messages = docs.reverse().map((m) => m.toPublicJSON());
  return {
    messages,
    hasMore: docs.length === safeLimit,
  };
};

module.exports = {
  postChatMessage,
  getChatHistory,
  setChatBroadcastHandler,
};
