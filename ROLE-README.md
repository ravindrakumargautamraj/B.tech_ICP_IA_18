# Member 2 — Backend, GitHub API & Database

**Branch:** `feature/backend-api`

Owns the Express server foundation, MongoDB connection, GitHub REST API integration, repository fetching and initial snapshot cache.

## Files
- `server/src/server.js`, `app.js` — server entry and middleware
- `server/src/config/db.js` — MongoDB connection
- `server/src/models/` — User and Snapshot models
- `server/src/services/github.service.js` — GitHub API calls
- `server/src/routes/github.routes.js` — GitHub preview endpoint
- `server/package.json`, `server/.env.example`

## Run
```bash
cd server
cp .env.example .env
# Set MONGO_URI and JWT_SECRET
npm install
npm run dev
```

## API
- `GET /api/v1/health`
- `GET /api/v1/github/preview/:username`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`

## Next tasks
Implement full repository scoring, README retrieval for top candidates, ETag conditional requests, quota tracking, complete snapshot TTL/cache behavior, consistent API validation, and seed admin/demo data. The current cache is a starter and does not yet satisfy every PS01 requirement.
