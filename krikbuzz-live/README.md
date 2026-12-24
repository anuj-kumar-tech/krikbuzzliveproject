# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A production-quality, full-stack real-time cricket match centre featuring live WebSocket scores, atomic replay-to-live reconnection, ball-by-ball commentary, over-wise run predictions, live leaderboard, rate-limited & AI-moderated fan chat, and a grounded **Ask the Match** AI assistant.

---

## Features

- **M1 — Authentication & RBAC**: Signup/login with `bcryptjs` password hashing, JWT Bearer authentication, persistent frontend sessions, logout, and server-side `fan`/`admin` authorization. Public signups always receive `role: "fan"`; admins are provisioned securely via env-based seed script.
- **M2 — Live Cricket Scoreboard**: Continuous demo match (`demo`) obeying cricket laws (wides/no-balls do not increment legal balls, byes/leg-byes count as extras & legal balls, wickets, overs, run rate, strike rotation, bowler rotation, and innings transitions) backed by MongoDB with a single-source-of-truth scoring engine.
- **Automatic Ball Simulator**: Single server-side simulator generating realistic deliveries every 3 seconds indefinitely, coordinated with admin-only `POST /api/matches/:id/simulate` via a per-match async mutex so sequence numbers never collide.
- **M3 — Real-Time WebSockets (`/ws`)**: Socket.IO server with sequence-numbered ball events and **atomic buffering replay-to-live handoff** so reconnecting clients never miss or duplicate deliveries.
- **M4 — Predictions & Leaderboard**: Over-wise bucket predictions (`0-5`, `6-10`, `11+`), locked before the first delivery of the target over, DB-unique index preventing concurrent duplicates, automatic scoring (`10` exact / `3` adjacent / `0` miss), and live leaderboard updates.
- **M5 — Real-Time Fan Chat**: Match-specific chat persisted in MongoDB, server-side sliding-window rate limiter (`5 messages / 10s` per user → `429`), and dual-layer safety + AI moderation rejecting abusive content BEFORE saving/broadcasting (`422`).
- **M6-A — Non-Blocking AI Commentary**: Asynchronous post-broadcast commentary generation using Gemini or Groq (with deterministic factual fallback when unconfigured/unavailable), never delaying live ball delivery.
- **M6-B — Grounded "Ask the Match" AI**: Backend statistics retrieval layer calculates factual numbers directly from MongoDB. Simple factual questions are answered deterministically; open-ended questions pass structured JSON facts to Gemini/Groq; unanswerable questions return `"I don't have enough match data to answer that question accurately."`
- **M7 — Dark Sports UI**: Responsive mobile-first React + Tailwind dashboard with live pulse indicators, loading skeletons, empty states, error handling, accessible labels, and admin console.

---

## Technology Stack

- **Frontend**: React 18, Vite 6, Tailwind CSS 3, React Router 6, Axios, Socket.IO Client, Lucide React
- **Backend**: Node.js 22, Express 4, Socket.IO 4, Mongoose 8, JWT, bcryptjs, Zod
- **Database**: MongoDB (local or MongoDB Atlas)
- **AI (optional live LLM)**: Google Gemini API or Groq API (graceful deterministic fallback built-in)
- **Horizontal Scaling (optional)**: Redis Pub/Sub adapter for Socket.IO (`REDIS_URL`)
- **Testing**: Jest, Supertest, `socket.io-client`, isolated local `mongod` test harness

---

## Architecture & Folder Structure

```text
krikbuzz-live/
  backend/
    config/         # env.js (validation/defaults), db.js (Mongoose manager)
    controllers/    # healthController.js, authController.js, matchController.js
    models/         # User.js, Match.js, Ball.js, Prediction.js, ChatMessage.js
    routes/         # index.js, healthRoutes.js, authRoutes.js, matchRoutes.js
    middleware/     # auth.js (JWT + RBAC), errorHandler.js
    services/       # authService, scoringEngine, matchService, matchStatsService,
                    # predictionService, rateLimiter, moderationService,
                    # chatService, aiClient, commentaryService, askService
    sockets/        # socketServer.js (/ws atomic replay-to-live + Redis adapter hook)
    simulator/      # ballSimulator.js (single-instance auto demo simulator)
    utils/          # ApiError, asyncHandler, validators, seedAdmin
    tests/          # health, auth, matchAndSimulator, websocket (50 clients),
                    # predictions, chatAndAi
    app.js
    server.js
    .env.example
  frontend/
    src/
      components/   # ProtectedRoute, ScoreboardCard, CommentaryFeed,
                    # PredictionsPanel, LeaderboardPanel, FanChatPanel, AskMatchPanel
      pages/        # LandingPage, LoginPage, SignupPage, DashboardPage, AdminPage
      layouts/      # MainLayout
      context/      # AuthContext
      hooks/        # useMatchSocket
      services/     # api.js (Axios + JWT interceptor)
      utils/
      assets/
    vite.config.js
    tailwind.config.js
    .env.example
```

---

## Installation & Setup

### 1. Prerequisites
- Node.js `>= 18` (developed on `v22.13.1`)
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

### 2. Backend Setup
```powershell
cd krikbuzz-live/backend
Copy-Item .env.example .env
# Edit .env with your MONGODB_URI, JWT_SECRET, ADMIN_* and optional GEMINI/GROQ keys
npm install
```

Provision the admin account (reads `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` from `.env`):
```powershell
npm run seed:admin
```

Start the backend server (auto-starts the `demo` match simulator every 3s):
```powershell
npm run dev
```

### 3. Frontend Setup
```powershell
cd krikbuzz-live/frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/ws` directly to `http://localhost:5000`.

### 4. Running Tests
```powershell
cd krikbuzz-live/backend
npm test
```
> The test helper (`tests/helpers/mongoTestServer.js`) automatically starts an isolated temporary `mongod` on a random port (or connects to `TEST_MONGODB_URI` if provided), so tests never touch your dev database.

### 5. Production Frontend Build
```powershell
cd krikbuzz-live/frontend
npm run build
```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Purpose | Default |
|---|---|---|
| `NODE_ENV` | `development` \| `production` \| `test` | `development` |
| `PORT` | HTTP/WebSocket port | `5000` |
| `CORS_ORIGIN` | Allowed comma-separated origins | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection URI | `mongodb://127.0.0.1:27017/krikbuzz_live` |
| `JWT_SECRET` | Secret for signing Bearer JWTs (required in prod) | dev fallback |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Env-only credentials for `npm run seed:admin` | empty |
| `DEMO_MATCH_ID` | Demo match ID | `demo` |
| `SIMULATOR_ENABLED` | Auto-start background simulator | `true` |
| `SIMULATOR_INTERVAL_MS` | Delay between demo deliveries | `3000` |
| `AI_PROVIDER` | `gemini` \| `groq` \| `none` | `none` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Google Gemini credentials & model | `gemini-2.0-flash` |
| `GROQ_API_KEY` / `GROQ_MODEL` | Groq credentials & model | `llama-3.1-8b-instant` |
| `REDIS_URL` | Optional Redis URI for Socket.IO Pub/Sub adapter | empty |

### Frontend (`frontend/.env`)
| Variable | Purpose | Default |
|---|---|---|
| `VITE_API_URL` | Backend REST API base URL | `/api` |
| `VITE_WS_URL` | Backend WebSocket origin | current origin |

> Never commit `.env` files, API keys, DB passwords, or JWT secrets.

---

## Redis Horizontal Scaling Setup (Optional)

To synchronize Socket.IO rooms across multiple backend instances, install the optional adapter packages and set `REDIS_URL`:
```bash
npm install @socket.io/redis-adapter redis
```
`sockets/socketServer.js` detects `REDIS_URL` automatically, attaches the adapter, and uses `io.serverSideEmit('krikbuzz:ball', payload)` so every instance runs atomic per-socket buffering safely.

---

## API Contract

| Method & Endpoint | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | Returns `{ "status": "ok" }` |
| `GET /api/health/details` | Public | Readiness & MongoDB connection info |
| `POST /api/auth/signup` | Public | Body `{ name, email, password }` → `201 { token, user }` (`role: "fan"`) |
| `POST /api/auth/login` | Public | Body `{ email, password }` → `200 { token, user }` |
| `GET /api/auth/me` | Bearer | Returns authenticated user profile |
| `GET /api/matches` | Public | Lists matches with scoreboard snapshots |
| `GET /api/matches/:id` | Public | Single match scoreboard snapshot |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` for `seq > since` ascending |
| `GET /api/matches/:id/stats` | Public | Full batting/bowling stats, simulator & socket status |
| `POST /api/matches/:id/simulate` | Admin | Triggers one delivery safely (mutex-protected) |
| `POST /api/matches/:id/predictions` | Bearer | Body `{ innings, over, bucket }` (`0-5`/`6-10`/`11+`) |
| `GET /api/matches/:id/predictions/me` | Bearer | Authenticated user's predictions for match |
| `GET /api/matches/:id/leaderboard` | Public | Ranked leaderboard by prediction points |
| `GET /api/matches/:id/chat` | Public | Paginated chat history (`limit`, `before`) |
| `POST /api/matches/:id/chat` | Bearer | Body `{ text }` (5 msg/10s → `429`, abuse → `422`) |
| `POST /api/matches/:id/ask` | Bearer | Body `{ question }` → `{ "answer": "..." }` |

**WebSocket Endpoint:** `/ws?matchId=demo&since=0`  
Every `ball` event emits:
```json
{
  "type": "ball",
  "seq": 1,
  "matchId": "demo",
  "runs": 4,
  "innings": 1,
  "over": 0,
  "ball": 1,
  "isLegal": true,
  "isWicket": false,
  "timestamp": "2026-12-22T12:00:00.000Z"
}
```

---

## WebSocket Reconnection Design (Zero Race Condition)

To eliminate the classic replay/live gap:
1. **Synchronous registration**: On socket connection, the server adds the socket to the match subscription map in `buffering` mode **before** issuing any MongoDB query.
2. **Capture during query**: Any live ball broadcast while MongoDB is reading historical balls is appended to that socket's `buffer`.
3. **Ordered replay**: Historical balls (`seq > since`) are emitted in ascending `seq` order while tracking `lastSentSeq`.
4. **Atomic synchronous drain**: In a single JS event-loop tick, `buffer` is sorted by `seq`, events with `seq > lastSentSeq` are emitted, and `mode` flips to `'live'`.
5. **Client deduplication**: `useMatchSocket.js` tracks `seenSeqsRef` and `lastSeqRef`, sending the latest `seq` on every reconnect.

---

## AI Grounding Design

- **AI Commentary (M6-A)**: Queued via `setImmediate` after database write and WebSocket broadcast. Prompt passes strictly the single delivery JSON and forbids inventing match totals/history. On API failure/unavailability, a deterministic factual template is persisted so every delivery still has commentary.
- **Ask the Match (M6-B)**: `matchStatsService.js` computes exact batting, bowling, extras, sixes, fours, run rate, and over-by-over facts from MongoDB. Direct factual questions are answered by deterministic backend functions (zero LLM arithmetic). Out-of-scope or unanswerable queries return `"I don't have enough match data to answer that question accurately."`

---

## Deployment Guide

1. **Database (MongoDB Atlas)**: Create a free/shared cluster, whitelist backend IPs (or `0.0.0.0/0` for Render), copy the `mongodb+srv://...` URI.
2. **Backend (Render)**:
   - Root directory: `krikbuzz-live/backend`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set all required env vars (`NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN=<vercel-url>`, `ADMIN_*`, AI keys).
   - Run `npm run seed:admin` once in the Render Shell.
3. **Frontend (Vercel)**:
   - Root directory: `krikbuzz-live/frontend`
   - Framework preset: `Vite`
   - Set `VITE_API_URL=https://<render-app>.onrender.com/api`
   - Set `VITE_WS_URL=https://<render-app>.onrender.com` (origin only; the client uses the `/ws` Socket.IO path)
   - Ensure the backend `CORS_ORIGIN` includes the exact Vercel frontend origin. The deployed Krikbuzz origin is included by default.

---

## Scaling Discussion: Towards 100,000 Concurrent Fans

This repository is prepared for horizontal scaling, though a single free/starter Node + MongoDB instance is **not** benchmarked for 100,000 concurrent fans. Reaching that scale in production would require:
1. **Stateless WebSocket Fleet + Redis Pub/Sub**: Run multiple Node.js instances behind an L7 load balancer (ALB / Cloudflare / NGINX) with sticky sessions and the Socket.IO Redis adapter enabled.
2. **Dedicated Single Simulator Leader**: Move `ballSimulator` out of web workers into a single elected worker (via Redis Redlock / dedicated service) publishing new deliveries to Redis Streams or Kafka.
3. **Read Caching & Edge Fan-Out**: Cache `/api/matches`, `/api/matches/:id/balls`, and leaderboards in Redis (1–2s TTL) and serve static frontend assets via Vercel CDN.
4. **Shared Distributed Rate Limiter**: Replace in-memory `SlidingWindowRateLimiter` with Redis atomic Lua scripts so the 5 msg / 10s limit is global across all instances.
5. **MongoDB Sharding / Read Replicas**: Keep hot writes on the primary and route ball replay/chat history/AI stats queries to secondary read replicas with covered compound indexes (`{ matchId, seq }`).
6. **Load Testing**: Validate latency and reconnection storms with Artillery or k6 before claiming target capacity.
