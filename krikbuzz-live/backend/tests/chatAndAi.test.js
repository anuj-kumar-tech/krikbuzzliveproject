const request = require('supertest');
const { createApp } = require('../app');
const Ball = require('../models/Ball');
const ChatMessage = require('../models/ChatMessage');
const Match = require('../models/Match');
const { ensureDemoMatch, recordDelivery, registerDeliveryHooks } = require('../services/matchService');
const { getMatchStatistics } = require('../services/matchStatsService');
const { chatRateLimiter } = require('../services/rateLimiter');
const { processCommentaryJob } = require('../services/commentaryService');
const { UNKNOWN_ANSWER } = require('../services/askService');
const { startTestMongo, clearTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

describe('Phases 7 & 8: Fan chat rate limit, 422 moderation, AI commentary & Ask the Match', () => {
  const app = createApp();
  let userToken;

  beforeAll(async () => {
    await startTestMongo();
  }, 30000);

  beforeEach(async () => {
    await clearTestMongo();
    chatRateLimiter.reset();
    await ensureDemoMatch('demo');

    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Chat Tester',
      email: 'chat@test.live',
      password: 'password123',
    });
    userToken = signup.body.token;
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  test('Fan chat accepts 5 messages in 10 seconds and rejects the 6th with HTTP 429', async () => {
    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ text: `Great shot #${i}!` });
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ text: 'Message number 6' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe('RATE_LIMITED');
  });

  test('Abusive message is rejected with HTTP 422 and never saved to MongoDB', async () => {
    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ text: 'I will kill you bastard!' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('MODERATION_REJECTED');
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(0);
  });

  test('Empty chat message is rejected with HTTP 400', async () => {
    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ text: '   ' });

    expect(res.status).toBe(400);
  });

  test('AI commentary runs asynchronously without blocking live ball recording and persists grounded text', async () => {
    let ballBroadcastTime = 0;
    let commentaryFinishedTime = 0;

    registerDeliveryHooks({
      onBallRecorded: () => {
        ballBroadcastTime = Date.now();
      },
      onOverCompleted: null,
      onCommentaryQueued: async (ballDoc) => {
        await new Promise((r) => setTimeout(r, 80));
        await processCommentaryJob(ballDoc);
        commentaryFinishedTime = Date.now();
      },
    });

    const result = await recordDelivery('demo', { batsmanRuns: 6 });
    expect(result.ball.runs).toBe(6);
    expect(ballBroadcastTime).toBeGreaterThan(0);
    // Live ball returns immediately before async commentary completes
    expect(commentaryFinishedTime).toBe(0);

    await new Promise((r) => setTimeout(r, 200));
    expect(commentaryFinishedTime).toBeGreaterThanOrEqual(ballBroadcastTime);

    const saved = await Ball.findOne({ matchId: 'demo', seq: 1 }).lean();
    expect(saved.aiCommentary).toMatch(/SIX/i);
    expect(saved.aiCommentary).toContain(saved.batsman);
    expect(saved.aiCommentary).toContain(saved.bowler);
  });

  test('Ask Match statistics exclude balls from previous continuous demo innings', async () => {
    const match = await Match.findOne({ matchId: 'demo' });
    match.innings = 2;
    match.score = 7;
    match.legalBalls = 2;
    match.lastSeq = 5;
    await match.save();

    const ball = (innings, seq, runs) => ({
      matchId: 'demo',
      innings,
      seq,
      over: 0,
      ball: seq,
      runs,
      batsmanRuns: runs,
      extras: 0,
      extrasType: 'none',
      isLegal: true,
      isWicket: false,
      batsman: 'Test Batter',
      nonStriker: 'Other Batter',
      bowler: 'Test Bowler',
      timestamp: new Date(),
    });
    await Ball.create([
      ball(1, 1, 1),
      ball(2, 2, 6),
      ball(1, 3, 2),
      ball(2, 4, 3),
      ball(2, 5, 4),
    ]);

    const stats = await getMatchStatistics('demo');
    expect(stats.currentInningsBallsRecorded).toBe(2);
    expect(stats.oversBreakdown[0].runs).toBe(7);
  });

  test('Ask the Match returns exact stored match statistics and safe fallback for unknown questions', async () => {
    registerDeliveryHooks({ onBallRecorded: null, onOverCompleted: null, onCommentaryQueued: null });

    await recordDelivery('demo', { batsmanRuns: 4 }); // R. Sharma: 4
    await recordDelivery('demo', { batsmanRuns: 6 }); // R. Sharma: 10
    await recordDelivery('demo', { batsmanRuns: 0, extrasType: 'none', isWicket: true, wicketType: 'bowled' }); // wicket 1

    const topScorer = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'Who is the top scorer?' });
    expect(topScorer.status).toBe(200);
    expect(topScorer.body.answer).toContain('R. Sharma');
    expect(topScorer.body.answer).toContain('10');

    const teamRuns = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'How many runs has the batting team scored?' });
    expect(teamRuns.body.answer).toContain('10');
    expect(teamRuns.body.answer).toContain('1 wicket');

    const firstOver = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'What runs in the first over?' });
    expect(firstOver.status).toBe(200);
    expect(firstOver.body.answer).toContain('over 1');
    expect(firstOver.body.answer).toContain('10 runs');

    const matchUpdate = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: "What's going on?" });
    expect(matchUpdate.status).toBe(200);
    expect(matchUpdate.body.answer).toContain('10/1');

    const sixes = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'How many sixes have been hit?' });
    expect(sixes.body.answer).toContain('1 six');

    const specificBat = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'How many runs did Sharma score?' });
    expect(specificBat.body.answer).toContain('10');

    const unknownPlayer = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'How many runs did FakeLegend score?' });
    expect(unknownPlayer.body.answer).toBe(UNKNOWN_ANSWER);

    const outOfScope = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ question: 'What is the weather tomorrow?' });
    expect(outOfScope.body.answer).toBe(UNKNOWN_ANSWER);
  });
});
