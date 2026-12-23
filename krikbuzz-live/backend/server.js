const http = require('http');
const { createApp } = require('./app');
const { env, validateEnv } = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const { registerDeliveryHooks, ensureDemoMatch } = require('./services/matchService');
const { scoreCompletedOver, setLeaderboardUpdateHandler } = require('./services/predictionService');
const { setChatBroadcastHandler } = require('./services/chatService');
const { processCommentaryJob, setCommentaryUpdateHandler } = require('./services/commentaryService');
const {
  initSocketServer,
  closeSocketServer,
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastChatMessage,
  broadcastLeaderboardUpdate,
} = require('./sockets/socketServer');
const { simulator } = require('./simulator/ballSimulator');

let server = null;
let isShuttingDown = false;

const wireRealtimeHooks = () => {
  registerDeliveryHooks({
    onBallRecorded: broadcastBall,
    onOverCompleted: scoreCompletedOver,
    onCommentaryQueued: processCommentaryJob,
  });

  setLeaderboardUpdateHandler(broadcastLeaderboardUpdate);
  setChatBroadcastHandler(broadcastChatMessage);
  setCommentaryUpdateHandler(broadcastCommentaryUpdate);
};

const startServer = async () => {
  validateEnv();

  try {
    await connectDatabase();
  } catch (err) {
    console.error('[BOOT] Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }

  const app = createApp();
  server = http.createServer(app);

  wireRealtimeHooks();
  initSocketServer(server);

  await ensureDemoMatch(env.simulator.demoMatchId);

  server.listen(env.port, async () => {
    console.log(`[SERVER] Krikbuzz Live backend running on http://localhost:${env.port} (${env.nodeEnv})`);
    console.log(`[SERVER] Health check: http://localhost:${env.port}/api/health`);
    console.log(`[SERVER] WebSocket endpoint: ws://localhost:${env.port}/ws?matchId=${env.simulator.demoMatchId}&since=0`);

    if (env.simulator.enabled) {
      await simulator.start();
    } else {
      console.log('[SIMULATOR] Disabled via SIMULATOR_ENABLED=false');
    }
  });

  server.on('error', (err) => {
    console.error('[SERVER] HTTP server error:', err.message);
    process.exit(1);
  });
};

const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[SHUTDOWN] Received ${signal}. Closing server cleanly...`);

  try {
    simulator.stop();
    await closeSocketServer();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
    console.log('[SHUTDOWN] Clean exit complete.');
    process.exit(0);
  } catch (err) {
    console.error('[SHUTDOWN] Error during shutdown:', err.message);
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

if (require.main === module) {
  startServer();
}

module.exports = { startServer, wireRealtimeHooks };
