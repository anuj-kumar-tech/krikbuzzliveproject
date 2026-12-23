const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const mongoose = require('mongoose');

let mongodProcess = null;
let tempDbPath = null;

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });

const waitForMongoReady = (proc, timeoutMs = 15000) =>
  new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      reject(new Error(`mongod did not start within ${timeoutMs}ms. Output: ${buffer}`));
    }, timeoutMs);

    const onData = (chunk) => {
      buffer += chunk.toString();
      if (buffer.includes('Waiting for connections')) {
        clearTimeout(timer);
        resolve();
      }
    };

    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`mongod exited early with code ${code}. Output: ${buffer}`));
    });
  });

const startTestMongo = async () => {
  if (process.env.TEST_MONGODB_URI) {
    await mongoose.connect(process.env.TEST_MONGODB_URI);
    return process.env.TEST_MONGODB_URI;
  }

  const port = await getFreePort();
  tempDbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'krikbuzz-mongo-'));

  mongodProcess = spawn(
    'mongod',
    ['--dbpath', tempDbPath, '--port', String(port), '--bind_ip', '127.0.0.1', '--quiet'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  await waitForMongoReady(mongodProcess);

  const uri = `mongodb://127.0.0.1:${port}/krikbuzz_live_test`;
  await mongoose.connect(uri);
  return uri;
};

const clearTestMongo = async () => {
  if (mongoose.connection.readyState !== 1) return;
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((col) => col.deleteMany({})));
};

const stopTestMongo = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongodProcess) {
    await new Promise((resolve) => {
      mongodProcess.once('exit', resolve);
      mongodProcess.kill('SIGTERM');
      setTimeout(() => {
        if (mongodProcess && !mongodProcess.killed) mongodProcess.kill('SIGKILL');
        resolve();
      }, 3000);
    });
    mongodProcess = null;
  }
  if (tempDbPath) {
    fs.rmSync(tempDbPath, { recursive: true, force: true });
    tempDbPath = null;
  }
};

module.exports = {
  startTestMongo,
  clearTestMongo,
  stopTestMongo,
};
