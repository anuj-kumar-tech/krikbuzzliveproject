const request = require('supertest');
const { createApp } = require('../app');
const Ball = require('../models/Ball');
const { ensureDemoMatch, recordDelivery } = require('../services/matchService');
const { formatOvers, calculateRunRate } = require('../services/scoringEngine');
const { seedAdminFromEnv } = require('../utils/seedAdmin');
const { startTestMongo, clearTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

describe('Phases 3 & 4: Match scoring engine, simulator & ball-by-ball API', () => {
  const app = createApp();
  let adminToken;
  let fanToken;

  beforeAll(async () => {
    await startTestMongo();
  }, 30000);

  beforeEach(async () => {
    await clearTestMongo();
    await ensureDemoMatch('demo');

    await seedAdminFromEnv({
      name: 'Admin User',
      email: 'admin@test.live',
      password: 'StrongAdminPassword!1',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.live',
      password: 'StrongAdminPassword!1',
    });
    adminToken = adminLogin.body.token;

    const fanSignup = await request(app).post('/api/auth/signup').send({
      name: 'Fan User',
      email: 'fan@test.live',
      password: 'password123',
    });
    fanToken = fanSignup.body.token;
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  test('Scoring rules: wides and no-balls do not increment legalBalls; byes/leg-byes do', async () => {
    await recordDelivery('demo', { batsmanRuns: 4, extrasType: 'none', isWicket: false }); // legal 1, runs 4
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'wide', extras: 1, isWicket: false }); // illegal, runs 5
    await recordDelivery('demo', { batsmanRuns: 1, extrasType: 'no_ball', extras: 1, isWicket: false }); // illegal, runs 7
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'bye', extras: 2, isWicket: false }); // legal 2, runs 9
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'leg_bye', extras: 1, isWicket: false }); // legal 3, runs 10
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'none', isWicket: true, wicketType: 'bowled' }); // legal 4, wicket 1

    const res = await request(app).get('/api/matches/demo');
    expect(res.status).toBe(200);
    const match = res.body.match;

    expect(match.score).toBe(10);
    expect(match.wickets).toBe(1);
    expect(match.legalBalls).toBe(4);
    expect(match.overs).toBe('0.4');
    expect(match.overs).toBe(formatOvers(4));
    expect(match.runRate).toBe(calculateRunRate(10, 4));
    expect(match.runRate).toBe(15);
    expect(match.extras).toEqual({
      total: 5,
      wides: 1,
      noBalls: 1,
      byes: 2,
      legByes: 1,
    });
    expect(match.lastSeq).toBe(6);

    // Byes & leg-byes must NOT be charged to the bowler
    expect(match.currentBowler.runsConceded).toBe(7); // 4 + 1(wd) + 2(nb+1)
    expect(match.currentBowler.wickets).toBe(1);
    expect(match.currentBowler.overs).toBe('0.4');
  });

  test('GET /api/matches/:id/balls?since=<seq> returns strictly ascending balls with seq > since', async () => {
    for (let i = 0; i < 5; i += 1) {
      await recordDelivery('demo', { batsmanRuns: i % 3, extrasType: 'none', isWicket: false });
    }

    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(allRes.body.balls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5]);

    const sinceRes = await request(app).get('/api/matches/demo/balls?since=2');
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.body.balls.map((b) => b.seq)).toEqual([3, 4, 5]);
  });

  test('POST /api/matches/:id/simulate enforces admin RBAC and handles concurrent calls with zero duplicate seq', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate').send({});
    expect(unauth.status).toBe(401);

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(fanRes.status).toBe(403);

    // 10 concurrent admin triggers must yield unique monotonic sequences 1..10
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/matches/demo/simulate')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ batsmanRuns: 1 })
      )
    );

    results.forEach((r) => expect(r.status).toBe(201));
    const seqs = results.map((r) => r.body.ball.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(await Ball.countDocuments({ matchId: 'demo' })).toBe(10);
  });

  test('GET /api/matches returns list containing demo match', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    expect(res.body.matches.some((m) => m.matchId === 'demo')).toBe(true);
  });
});
