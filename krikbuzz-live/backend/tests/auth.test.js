const request = require('supertest');
const jwt = require('jsonwebtoken');
const express = require('express');
const { createApp } = require('../app');
const User = require('../models/User');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { errorHandler } = require('../middleware/errorHandler');
const { seedAdminFromEnv } = require('../utils/seedAdmin');
const { env } = require('../config/env');
const { startTestMongo, clearTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

describe('Phase 2: Authentication, JWT & Fan/Admin RBAC', () => {
  const app = createApp();

  // Dedicated Express app to test requireAdmin middleware directly before Phase 3 routes exist
  const rbacTestApp = express();
  rbacTestApp.get('/admin-only', authenticate, requireAdmin, (req, res) => {
    res.status(200).json({ ok: true, role: req.user.role });
  });
  rbacTestApp.use(errorHandler);

  beforeAll(async () => {
    await startTestMongo();
  }, 30000);

  afterEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  test('POST /api/auth/signup creates a fan account with hashed password and returns token + user', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Virat Fan',
      email: 'Fan@Krikbuzz.Live',
      password: 'strongPassword123',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      _id: expect.any(String),
      name: 'Virat Fan',
      email: 'fan@krikbuzz.live',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({ email: 'fan@krikbuzz.live' }).select('+passwordHash');
    expect(stored).not.toBeNull();
    expect(stored.passwordHash).not.toBe('strongPassword123');
    expect(stored.passwordHash.startsWith('$2')).toBe(true);
  });

  test('POST /api/auth/signup ignores role="admin" and always assigns "fan"', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'password123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('fan');

    const stored = await User.findOne({ email: 'sneaky@example.com' });
    expect(stored.role).toBe('fan');
  });

  test('POST /api/auth/signup rejects duplicate emails with 409', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'First User',
      email: 'dup@example.com',
      password: 'password123',
    });

    const dup = await request(app).post('/api/auth/signup').send({
      name: 'Second User',
      email: 'DUP@example.com',
      password: 'password123',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('EMAIL_EXISTS');
  });

  test('POST /api/auth/signup rejects invalid payload with 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('POST /api/auth/login succeeds with valid credentials', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Rohit Fan',
      email: 'rohit@example.com',
      password: 'secretPassword!',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'rohit@example.com',
      password: 'secretPassword!',
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      _id: expect.any(String),
      name: 'Rohit Fan',
      email: 'rohit@example.com',
      role: 'fan',
    });
  });

  test('POST /api/auth/login rejects wrong password and unknown email with 401', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Test User',
      email: 'user@example.com',
      password: 'correctPassword',
    });

    const wrongPwd = await request(app).post('/api/auth/login').send({
      email: 'user@example.com',
      password: 'wrongPassword',
    });
    expect(wrongPwd.status).toBe(401);
    expect(wrongPwd.body.code).toBe('INVALID_CREDENTIALS');

    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'correctPassword',
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.code).toBe('INVALID_CREDENTIALS');
  });

  test('GET /api/auth/me enforces valid Bearer tokens', async () => {
    const signupRes = await request(app).post('/api/auth/signup').send({
      name: 'Me User',
      email: 'me@example.com',
      password: 'password123',
    });
    const { token, user } = signupRes.body;

    const ok = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.user).toEqual(user);

    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalid.status).toBe(401);
    expect(invalid.body.code).toBe('INVALID_TOKEN');

    const expiredToken = jwt.sign(
      { sub: user._id, role: user.role },
      env.jwt.secret,
      { expiresIn: -10 }
    );
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.code).toBe('TOKEN_EXPIRED');
  });

  test('Server-side RBAC blocks fans (403) and permits provisioned admins (200)', async () => {
    const fanRes = await request(app).post('/api/auth/signup').send({
      name: 'Regular Fan',
      email: 'fan@example.com',
      password: 'password123',
    });

    const fanAccess = await request(rbacTestApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${fanRes.body.token}`);
    expect(fanAccess.status).toBe(403);
    expect(fanAccess.body.code).toBe('FORBIDDEN');

    const seeded = await seedAdminFromEnv({
      name: 'Provisioned Admin',
      email: 'admin@krikbuzz.live',
      password: 'AdminStrongPassword!9',
    });
    expect(seeded.action).toBe('created');
    expect(seeded.user.role).toBe('admin');

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'AdminStrongPassword!9',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    const adminAccess = await request(rbacTestApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminAccess.status).toBe(200);
    expect(adminAccess.body).toEqual({ ok: true, role: 'admin' });

    // Re-running seedAdminFromEnv is idempotent
    const reseeded = await seedAdminFromEnv({
      name: 'Provisioned Admin',
      email: 'admin@krikbuzz.live',
      password: 'AdminStrongPassword!9',
    });
    expect(reseeded.action).toBe('updated');
    expect(await User.countDocuments({ email: 'admin@krikbuzz.live' })).toBe(1);
  });
});
