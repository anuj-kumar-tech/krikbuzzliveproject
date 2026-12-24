const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const parseBoolean = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  return String(value).toLowerCase() === 'true';
};

const parseNumber = (value, defaultValue) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
};

const parseCorsOrigins = (value) => {
  const configuredOrigins = value
    ? value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : ['http://localhost:5173'];

  return [...new Set([...configuredOrigins, 'https://krikbuzzliveproject.vercel.app'])];
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: parseNumber(process.env.PORT, 5000),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live',
  jwt: {
    secret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev_only_jwt_secret_change_in_prod'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  admin: {
    name: process.env.ADMIN_NAME || 'Match Admin',
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
  },
  simulator: {
    demoMatchId: process.env.DEMO_MATCH_ID || 'demo',
    enabled: parseBoolean(process.env.SIMULATOR_ENABLED, true),
    intervalMs: parseNumber(process.env.SIMULATOR_INTERVAL_MS, 3000),
  },
  ai: {
    provider: (process.env.AI_PROVIDER || 'none').toLowerCase(),
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    groqApiKey: process.env.GROQ_API_KEY || '',
    groqModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
  },
  redisUrl: process.env.REDIS_URL || '',
};

const validateEnv = () => {
  const missing = [];
  if (env.isProduction) {
    if (!process.env.MONGODB_URI) missing.push('MONGODB_URI');
    if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables in production: ${missing.join(', ')}`);
  }
};

module.exports = { env, validateEnv };
