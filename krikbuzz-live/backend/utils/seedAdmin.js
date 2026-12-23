const { connectDatabase, disconnectDatabase } = require('../config/db');
const { env } = require('../config/env');
const User = require('../models/User');

/**
 * Idempotently provisions or updates the admin account using environment variables.
 * Never hardcodes credentials in source code.
 */
const seedAdminFromEnv = async ({
  name = env.admin.name,
  email = env.admin.email,
  password = env.admin.password,
} = {}) => {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const normalizedName = (name || 'Match Admin').trim();

  if (!normalizedEmail || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in the environment to seed an admin user.');
  }
  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const passwordHash = await User.hashPassword(password);
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    existing.name = normalizedName;
    existing.role = 'admin';
    existing.passwordHash = passwordHash;
    await existing.save();
    return { action: 'updated', user: existing.toPublicJSON() };
  }

  const admin = await User.create({
    name: normalizedName,
    email: normalizedEmail,
    passwordHash,
    role: 'admin',
  });

  return { action: 'created', user: admin.toPublicJSON() };
};

const runCli = async () => {
  try {
    await connectDatabase();
    const result = await seedAdminFromEnv();
    console.log(`[SEED] Admin account ${result.action}: ${result.user.email} (role: ${result.user.role})`);
  } catch (err) {
    console.error('[SEED] Failed to provision admin account:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

if (require.main === module) {
  runCli();
}

module.exports = { seedAdminFromEnv };
