const { Server } = require('socket.io');
const { env } = require('../config/env');
const { getBallsSince, getMatchSnapshot } = require('../services/matchService');

let ioInstance = null;
// Map<matchId, Set<{ socket, matchId, mode: 'buffering'|'live', buffer: Array, lastSentSeq: number }>>
const subscriptionsByMatch = new Map();

const getOrCreateSet = (matchId) => {
  if (!subscriptionsByMatch.has(matchId)) {
    subscriptionsByMatch.set(matchId, new Set());
  }
  return subscriptionsByMatch.get(matchId);
};

const cleanupSubscription = (sub) => {
  const set = subscriptionsByMatch.get(sub.matchId);
  if (!set) return;
  set.delete(sub);
  if (set.size === 0) {
    subscriptionsByMatch.delete(sub.matchId);
  }
};

/**
 * Delivers a ball event to every local socket watching a match.
 * Sockets currently in 'buffering' mode capture the event for ordered replay-to-live draining.
 */
const dispatchBall = ({ matchId, ballEvent, scoreboard }) => {
  const normalizedId = String(matchId).toLowerCase();
  const subs = subscriptionsByMatch.get(normalizedId);
  if (!subs) return;

  for (const sub of subs) {
    if (sub.mode === 'buffering') {
      sub.buffer.push({ ballEvent, scoreboard });
    } else if (ballEvent.seq > sub.lastSentSeq) {
      sub.lastSentSeq = ballEvent.seq;
      sub.socket.emit('ball', ballEvent);
      if (scoreboard) {
        sub.socket.emit('scoreboard', scoreboard);
      }
    }
  }
};

const broadcastBall = (payload) => {
  dispatchBall(payload);
  // When running multi-instance with Redis adapter, notify peer instances to run dispatchBall
  if (ioInstance && env.redisUrl) {
    ioInstance.serverSideEmit('krikbuzz:ball', payload);
  }
};

const broadcastCommentaryUpdate = ({ matchId, seq, aiCommentary, commentary }) => {
  if (!ioInstance) return;
  const room = `match:${String(matchId).toLowerCase()}`;
  ioInstance.to(room).emit('ball:commentary', {
    matchId: String(matchId).toLowerCase(),
    seq,
    aiCommentary,
    commentary,
  });
};

const broadcastChatMessage = ({ matchId, message }) => {
  if (!ioInstance) return;
  const room = `match:${String(matchId).toLowerCase()}`;
  ioInstance.to(room).emit('chat:message', message);
};

const broadcastLeaderboardUpdate = ({ matchId, leaderboard }) => {
  if (!ioInstance) return;
  const room = `match:${String(matchId).toLowerCase()}`;
  ioInstance.to(room).emit('leaderboard:update', {
    matchId: String(matchId).toLowerCase(),
    leaderboard,
  });
};

const tryAttachRedisAdapter = async (io) => {
  if (!env.redisUrl) return false;
  try {
    // Optional dependency for horizontal scaling across multiple backend instances
    const { createAdapter } = require('@socket.io/redis-adapter');
    const { createClient } = require('redis');
    const pubClient = createClient({ url: env.redisUrl });
    const subClient = pubClient.duplicate();
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    console.log('[WS] Redis Pub/Sub adapter attached for multi-instance scaling');
    return true;
  } catch (err) {
    console.warn(`[WS] Redis adapter skipped (${err.message}); using in-memory adapter`);
    return false;
  }
};

const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: (origin, callback) => {
        if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`WebSocket CORS blocked origin: ${origin}`));
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  ioInstance = io;
  subscriptionsByMatch.clear();

  // Receive ball events propagated from peer Node.js instances when Redis is enabled
  io.on('krikbuzz:ball', (payload) => {
    dispatchBall(payload);
  });

  // Optionally attach Redis Pub/Sub adapter without blocking server startup
  if (env.redisUrl && !env.isTest) {
    tryAttachRedisAdapter(io).catch(() => {});
  }

  io.on('connection', async (socket) => {
    const rawMatchId = socket.handshake.query.matchId || env.simulator.demoMatchId || 'demo';
    const matchId = String(rawMatchId).trim().toLowerCase();
    const rawSince = Number(socket.handshake.query.since);
    const since = Number.isFinite(rawSince) && rawSince >= 0 ? Math.floor(rawSince) : 0;

    // STEP 1 (SYNCHRONOUS): Join room and enter buffering state BEFORE any DB read.
    // This eliminates the replay/live race condition completely.
    const room = `match:${matchId}`;
    socket.join(room);

    const sub = {
      socket,
      matchId,
      mode: 'buffering',
      buffer: [],
      lastSentSeq: since,
    };
    getOrCreateSet(matchId).add(sub);

    socket.on('disconnect', () => {
      cleanupSubscription(sub);
    });

    // Optional manual resync event if client wants to re-request missed balls on same socket
    socket.on('sync', async (payload = {}) => {
      const syncSince = Number(payload.since);
      if (!Number.isFinite(syncSince) || syncSince < 0) return;
      try {
        const missed = await getBallsSince(matchId, Math.floor(syncSince), 2000);
        for (const ball of missed) {
          if (ball.seq > sub.lastSentSeq) {
            sub.lastSentSeq = ball.seq;
          }
          socket.emit('ball', ball);
        }
      } catch (_err) {
        // Ignore transient sync error
      }
    });

    try {
      // STEP 2: Fetch historical balls with seq > since in ascending order.
      // Any balls generated during this await are safely captured in sub.buffer.
      const [historicalBalls, snapshot] = await Promise.all([
        getBallsSince(matchId, since, 2000),
        getMatchSnapshot(matchId).catch(() => null),
      ]);

      // Bail if client disconnected mid-query
      if (!socket.connected) {
        cleanupSubscription(sub);
        return;
      }

      if (snapshot) {
        socket.emit('scoreboard', snapshot);
      }

      // STEP 3: Replay historical balls strictly in ascending sequence order.
      let replayedCount = 0;
      for (const ball of historicalBalls) {
        if (ball.seq > sub.lastSentSeq) {
          sub.lastSentSeq = ball.seq;
          socket.emit('ball', ball);
          replayedCount += 1;
        }
      }

      // STEP 4 (SYNCHRONOUS ATOMIC HANDOFF): Drain buffered live events in ascending order,
      // deduplicating anything already replayed, then switch mode to 'live' in the same JS tick.
      const buffered = sub.buffer.sort((a, b) => a.ballEvent.seq - b.ballEvent.seq);
      sub.buffer = [];
      let latestScoreboard = null;

      for (const item of buffered) {
        if (item.ballEvent.seq > sub.lastSentSeq) {
          sub.lastSentSeq = item.ballEvent.seq;
          socket.emit('ball', item.ballEvent);
          replayedCount += 1;
          if (item.scoreboard) latestScoreboard = item.scoreboard;
        }
      }

      if (latestScoreboard) {
        socket.emit('scoreboard', latestScoreboard);
      }

      sub.mode = 'live';

      socket.emit('replay:complete', {
        matchId,
        since,
        lastSeq: sub.lastSentSeq,
        replayedCount,
      });
    } catch (err) {
      cleanupSubscription(sub);
      socket.emit('ws:error', { message: err.message || 'Failed to subscribe to match stream' });
    }
  });

  return io;
};

const getSocketStats = () => {
  let totalClients = 0;
  const byMatch = {};
  for (const [matchId, subs] of subscriptionsByMatch.entries()) {
    byMatch[matchId] = subs.size;
    totalClients += subs.size;
  }
  return { totalClients, byMatch };
};

const closeSocketServer = async () => {
  if (!ioInstance) return;
  await new Promise((resolve) => ioInstance.close(resolve));
  ioInstance = null;
  subscriptionsByMatch.clear();
};

module.exports = {
  initSocketServer,
  closeSocketServer,
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastChatMessage,
  broadcastLeaderboardUpdate,
  getSocketStats,
};
