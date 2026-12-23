const { env } = require('../config/env');
const { ensureDemoMatch, recordDelivery } = require('../services/matchService');

/**
 * Single server-side ball simulator for the demo match.
 * Runs independently of connected clients so multiple users never trigger duplicate balls.
 */
class BallSimulator {
  constructor() {
    this.timer = null;
    this.isRunning = false;
    this.isTicking = false;
    this.matchId = env.simulator.demoMatchId;
    this.intervalMs = env.simulator.intervalMs;
    this.totalSimulated = 0;
    this.lastBallAt = null;
    this.lastError = null;
  }

  async start() {
    if (this.isRunning) return;
    await ensureDemoMatch(this.matchId);

    this.isRunning = true;
    this.lastError = null;

    const tick = async () => {
      if (!this.isRunning || this.isTicking) return;
      this.isTicking = true;
      try {
        await recordDelivery(this.matchId, null, { autoResetDemo: true });
        this.totalSimulated += 1;
        this.lastBallAt = new Date().toISOString();
        this.lastError = null;
      } catch (err) {
        this.lastError = err.message;
        if (!env.isTest) {
          console.error('[SIMULATOR] Delivery error:', err.message);
        }
      } finally {
        this.isTicking = false;
      }
    };

    // Use setInterval with re-entrancy guard (isTicking) + match mutex so intervals never collide
    this.timer = setInterval(tick, this.intervalMs);
    if (this.timer.unref) this.timer.unref();

    if (!env.isTest) {
      console.log(
        `[SIMULATOR] Started single-instance simulator for match "${this.matchId}" every ${this.intervalMs}ms`
      );
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
  }

  getStatus() {
    return {
      running: this.isRunning,
      matchId: this.matchId,
      intervalMs: this.intervalMs,
      totalSimulated: this.totalSimulated,
      lastBallAt: this.lastBallAt,
      lastError: this.lastError,
    };
  }
}

const simulator = new BallSimulator();

module.exports = {
  simulator,
  BallSimulator,
};
