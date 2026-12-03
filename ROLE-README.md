# Member 2 — Backend, GitHub API & Database

**Owner:** Ram Prakash Pandey (`feature/backend-api`)

Owns the Express server foundation, MongoDB connection, GitHub REST + GraphQL API integration, conditional ETag caching, API quota tracking, SSE generation pipeline, visitor preview endpoint, and safe sync merge.

## Files
- `server/src/server.js`, `server/src/app.js` — Express server entry, security middleware (`helmet`, `cors`, `mongoSanitize`, rate limits), and central error handler
- `server/src/config/db.js` — MongoDB connection with `sanitizeFilter`
- `server/src/models/` — `User`, `Snapshot`, `Portfolio`, `Generation`, `Event`, `ApiQuota`, `Template`
- `server/src/services/github.service.js` — Single-door `githubRequest`, pagination (up to 400 repos), top-12 README fetching, `If-None-Match` ETags (`304 Not Modified`), `ApiQuota` recording, GraphQL `contributionsCollection`, top-6 + `Other` language aggregation, 403/404 handling
- `server/src/services/generation.service.js` — Asynchronous portfolio generation pipeline with SSE step streaming (`activeJobs` hub), TTL cache reuse (0 GitHub calls), and unsaved visitor preview builder
- `server/src/services/sync.service.js` — Safe sync merge preserving `isEdited` fields, marking deleted repos `isMissing: true`, adding new repos at bottom (`visible: false` unless top 6), 10-minute cooldown (`429`), and per-user lock (`409 SYNC_IN_PROGRESS`)
- `server/src/routes/github.routes.js`, `generation.routes.js`, `preview.routes.js`, `portfolio.routes.js`
- `server/src/utils/sse.js` — Server-Sent Events response helper

## Run
```bash
cd server
cp .env.example .env
# Fill MONGO_URI, JWT_SECRET, GITHUB_APP_TOKEN, AI_API_KEY, TOKEN_ENC_KEY
npm install
npm run seed
npm run dev
```

## Member 2 API Endpoints
- `GET /api/v1/health`
- `GET /api/v1/github/preview/:username`
- `POST /api/v1/preview` (Public, 3 requests/hour per IP)
- `POST /api/v1/generations` (Creator)
- `GET /api/v1/generations/:jobId/stream` (SSE progress stream)
- `POST /api/v1/portfolios/me/sync` (Creator, max 1/10 min)
