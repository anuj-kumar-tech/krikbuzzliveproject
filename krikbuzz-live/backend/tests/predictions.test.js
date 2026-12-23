const request = require('supertest');
const { createApp } = require('../app');
const { ensureDemoMatch, recordDelivery, registerDeliveryHooks } = require('../services/matchService');
const { scoreCompletedOver, calculatePredictionPoints } = require('../services/predictionService');
const { startTestMongo, clearTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

describe('Phase 6: Over predictions & live leaderboard', () => {
  const app = createApp();
  let userA;
  let userB;
  let userC;

  beforeAll(async () => {
    await startTestMongo();
    registerDeliveryHooks({
      onBallRecorded: null,
      onOverCompleted: scoreCompletedOver,
      onCommentaryQueued: null,
    });
  }, 30000);

  beforeEach(async () => {
    await clearTestMongo();
    await ensureDemoMatch('demo');

    const signA = await request(app).post('/api/auth/signup').send({
      name: 'Alice',
      email: 'alice@test.live',
      password: 'password123',
    });
    const signB = await request(app).post('/api/auth/signup').send({
      name: 'Bob',
      email: 'bob@test.live',
      password: 'password123',
    });
    const signC = await request(app).post('/api/auth/signup').send({
      name: 'Charlie',
      email: 'charlie@test.live',
      password: 'password123',
    });

    userA = signA.body;
    userB = signB.body;
    userC = signC.body;
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  test('calculatePredictionPoints awards 10 exact, 3 adjacent, 0 opposite', () => {
    expect(calculatePredictionPoints('0-5', '0-5')).toBe(10);
    expect(calculatePredictionPoints('6-10', '6-10')).toBe(10);
    expect(calculatePredictionPoints('11+', '11+')).toBe(10);
    expect(calculatePredictionPoints('0-5', '6-10')).toBe(3);
    expect(calculatePredictionPoints('6-10', '11+')).toBe(3);
    expect(calculatePredictionPoints('0-5', '11+')).toBe(0);
    expect(calculatePredictionPoints('11+', '0-5')).toBe(0);
  });

  test('Duplicate prediction rejected with 409 even under concurrent requests', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ innings: 1, over: 0, bucket: '6-10' }),
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ innings: 1, over: 0, bucket: '11+' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test('Prediction locks immediately after first delivery (including a wide) of the target over', async () => {
    // Wide ball starts over 0
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'wide', extras: 1 });

    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);
    expect(lockedRes.body.code).toBe('OVER_LOCKED');

    // Over 1 has NOT started yet, so it is allowed
    const openRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(openRes.status).toBe(201);
  });

  test('Automatic scoring on over completion updates leaderboard ranking accurately', async () => {
    // Over 0 will score 12 runs -> bucket "11+"
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ innings: 1, over: 0, bucket: '11+' }); // Exact: 10 pts

    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' }); // Adjacent: 3 pts

    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${userC.token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' }); // Incorrect: 0 pts

    // Complete over 0 with 6 legal deliveries of 2 runs each = 12 runs
    for (let i = 0; i < 6; i += 1) {
      await recordDelivery('demo', { batsmanRuns: 2 });
    }

    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toEqual([
      expect.objectContaining({ rank: 1, name: 'Alice', totalPoints: 10, correctPredictions: 1 }),
      expect.objectContaining({ rank: 2, name: 'Bob', totalPoints: 3, correctPredictions: 0 }),
      expect.objectContaining({ rank: 3, name: 'Charlie', totalPoints: 0, correctPredictions: 0 }),
    ]);
  });
});
