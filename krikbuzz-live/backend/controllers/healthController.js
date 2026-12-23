const { getDatabaseStatus, isDatabaseConnected } = require('../config/db');

/**
 * GET /api/health
 * Required contract: { "status": "ok" }
 */
const getHealth = (_req, res) => {
  res.status(200).json({ status: 'ok' });
};

/**
 * GET /api/health/details
 * Extended readiness check for diagnostics and deployment platforms.
 */
const getHealthDetails = (_req, res) => {
  const dbConnected = isDatabaseConnected();
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      status: getDatabaseStatus(),
      connected: dbConnected,
    },
  });
};

module.exports = {
  getHealth,
  getHealthDetails,
};
