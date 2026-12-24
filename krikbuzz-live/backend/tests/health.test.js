const request = require('supertest');
const { createApp } = require('../app');
const { env } = require('../config/env');

describe('Phase 1: Backend foundation & health checks', () => {
  const app = createApp();

  test('GET /api/health returns exact contract { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('GET /api/health allows the deployed frontend origin', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://krikbuzzliveproject.vercel.app');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://krikbuzzliveproject.vercel.app');
  });

  test('GET /api/health/details returns database connectivity metadata', async () => {
    const res = await request(app).get('/api/health/details');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('database.status');
    expect(res.body).toHaveProperty('database.connected');
    expect(res.body).toHaveProperty('uptimeSeconds');
  });

  test('GET /api/does-not-exist returns structured 404 JSON error', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
    expect(res.body.statusCode).toBe(404);
    expect(typeof res.body.error).toBe('string');
  });

  test('POST with malformed JSON returns 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{ bad json');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });

  test('config/env exposes safe defaults for simulator and server', () => {
    expect(env.simulator.demoMatchId).toBe('demo');
    expect(env.simulator.intervalMs).toBeGreaterThanOrEqual(1000);
    expect(Array.isArray(env.corsOrigins)).toBe(true);
  });
});
