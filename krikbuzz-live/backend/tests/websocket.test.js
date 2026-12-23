const http = require('http');
const { io: ioClient } = require('socket.io-client');
const { createApp } = require('../app');
const { ensureDemoMatch, recordDelivery, registerDeliveryHooks } = require('../services/matchService');
const { initSocketServer, closeSocketServer, broadcastBall } = require('../sockets/socketServer');
const { startTestMongo, clearTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

const connectAndReady = (url, query, onBall = null) =>
  new Promise((resolve, reject) => {
    const socket = ioClient(url, {
      path: '/ws',
      query,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    if (onBall) {
      socket.on('ball', onBall);
    }
    let connected = false;
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error(`Socket timed out (connected=${connected})`));
    }, 8000);
    socket.once('connect', () => {
      connected = true;
    });
    socket.once('replay:complete', (info) => {
      clearTimeout(timer);
      resolve({ socket, replayInfo: info });
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

const waitForReplayComplete = (socket) =>
  new Promise((resolve) => {
    socket.once('replay:complete', resolve);
  });

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

describe('Phase 5: Real-time WebSocket /ws, replay & 50-client fan-out', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    await startTestMongo();
    const app = createApp();
    server = http.createServer(app);
    registerDeliveryHooks({
      onBallRecorded: broadcastBall,
      onOverCompleted: null,
      onCommentaryQueued: null,
    });
    initSocketServer(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  }, 30000);

  beforeEach(async () => {
    await clearTestMongo();
    await ensureDemoMatch('demo');
  });

  afterAll(async () => {
    await closeSocketServer();
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopTestMongo();
  });

  test('Ball event matches required contract and broadcasts to multiple clients', async () => {
    const [{ socket: c1 }, { socket: c2 }] = await Promise.all([
      connectAndReady(baseUrl, { matchId: 'demo', since: 0 }),
      connectAndReady(baseUrl, { matchId: 'demo', since: 0 }),
    ]);

    const got1 = new Promise((resolve) => c1.once('ball', resolve));
    const got2 = new Promise((resolve) => c2.once('ball', resolve));

    await recordDelivery('demo', { batsmanRuns: 4, extrasType: 'none', isWicket: false });

    const [b1, b2] = await Promise.all([got1, got2]);
    expect(b1.seq).toBe(1);
    expect(b2.seq).toBe(1);
    expect(b1).toMatchObject({
      type: 'ball',
      seq: 1,
      matchId: 'demo',
      runs: 4,
      innings: 1,
      over: 0,
      ball: 1,
      isLegal: true,
      isWicket: false,
    });
    expect(typeof b1.timestamp).toBe('string');

    c1.disconnect();
    c2.disconnect();
  });

  test('Reconnect replays missed balls in ascending order with zero duplicates or gaps', async () => {
    const received = [];
    const { socket: c1 } = await connectAndReady(
      baseUrl,
      { matchId: 'demo', since: 0 },
      (b) => received.push(b.seq)
    );

    // Receive balls 1 and 2 live
    await recordDelivery('demo', { batsmanRuns: 1 });
    await recordDelivery('demo', { batsmanRuns: 2 });
    await delay(120);
    expect(received).toEqual([1, 2]);

    // Simulate network disconnect
    const lastSeq = received[received.length - 1];
    c1.disconnect();
    await delay(80);

    // Balls 3, 4, 5 generated while offline
    await recordDelivery('demo', { batsmanRuns: 4 });
    await recordDelivery('demo', { batsmanRuns: 6 });
    await recordDelivery('demo', { batsmanRuns: 0 });

    // Reconnect passing since=2
    const { socket: c2 } = await connectAndReady(
      baseUrl,
      { matchId: 'demo', since: lastSeq },
      (b) => received.push(b.seq)
    );

    // Live ball 6 arrives immediately after replay handoff
    await recordDelivery('demo', { batsmanRuns: 1 });
    await delay(120);

    expect(received).toEqual([1, 2, 3, 4, 5, 6]);
    c2.disconnect();
  });

  test('Atomic replay-to-live handoff prevents race condition when balls fire during replay', async () => {
    // Pre-populate 15 balls
    for (let i = 0; i < 15; i += 1) {
      await recordDelivery('demo', { batsmanRuns: 1 });
    }

    const received = [];
    const client = ioClient(baseUrl, {
      path: '/ws',
      query: { matchId: 'demo', since: 0 },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    const replayDone = waitForReplayComplete(client);
    client.on('ball', (b) => received.push(b.seq));

    // Fire live deliveries concurrently while socket connects and replays history
    await Promise.all([
      recordDelivery('demo', { batsmanRuns: 4 }),
      recordDelivery('demo', { batsmanRuns: 6 }),
      recordDelivery('demo', { batsmanRuns: 2 }),
    ]);

    await replayDone;
    await recordDelivery('demo', { batsmanRuns: 1 });
    await delay(150);

    const expected = Array.from({ length: 19 }, (_, idx) => idx + 1);
    expect(received).toEqual(expected);
    client.disconnect();
  });

  test('50 simulated concurrent clients all receive the same live ball cleanly', async () => {
    const clientCount = 50;
    const readyClients = await Promise.all(
      Array.from({ length: clientCount }, () => connectAndReady(baseUrl, { matchId: 'demo', since: 0 }))
    );
    const sockets = readyClients.map((r) => r.socket);

    const ballPromises = sockets.map(
      (sock) =>
        new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('Client missed live ball')), 4000);
          sock.once('ball', (ball) => {
            clearTimeout(t);
            resolve(ball.seq);
          });
        })
    );

    await recordDelivery('demo', { batsmanRuns: 6 });

    const seqs = await Promise.all(ballPromises);
    expect(seqs).toHaveLength(50);
    expect(seqs.every((s) => s === 1)).toBe(true);

    sockets.forEach((s) => s.disconnect());
  }, 20000);
});
