# DevFolio AI (GitHub → Portfolio Generator) — PS 01 | Team <Team Name>

## Team
| Name | Roll No. | GitHub | Primary responsibility |
|------|----------|--------|------------------------|
| Ram Prakash Pandey | `<Roll No.>` | `prakashpandey95069` | Member 2 — Backend, GitHub API & Caching |
| Ravindra Kumar Gautam | `<Roll No.>` | `ravindrakumargautamraj` | Member 3 — AI, Scoring & Résumé PDF |
| Prakhar Saraswat | `2415001132` | `prakharsaraswat07` | Member 4 — Backend, Authentication & Editor |
| Prakhar Pandey | `2415001131` | `prakharppp` | Member 5 — Frontend Lead |

## Live Links
- Frontend: `http://localhost:5173` *(replace with live Vercel/Netlify URL)*
- Backend : `http://localhost:5000` *(replace with live Render/Railway URL)*
- Demo video: `<Google Drive / YouTube unlisted link>`

## Tech Stack
- **Frontend:** React, Vite, Lucide React, custom CSS design system & zero-dependency SVG charts
- **Backend:** Node.js, Express 5, Mongoose (MongoDB), Octokit (`octokit`), Zod, bcryptjs, jsonwebtoken, Helmet, express-rate-limit, CORS, AES-256-GCM (`node:crypto`)
- **AI:** Google Gemini API (`gemini-2.0-flash`) with JSON mode, Zod validation, 1-retry & deterministic fallback
- **PDF:** PDFKit (`pdfkit`) — single-column, ATS-friendly one-page résumé PDF

## Features
- [x] `AUTH-1` / `AUTH-2`: Email signup/login (`bcrypt`, JWT with `tokenVersion` revocation) + GitHub OAuth (`state` CSRF, AES-256-GCM encrypted tokens)
- [x] `GEN-1` / `GEN-2` / `GEN-3`: Paginated GitHub repo fetch (up to 400), top-12 README fetch, SSE live step progress, documented 100-point scoring formula
- [x] `GEN-4` / `GEN-5`: Gemini AI descriptions, tags & bio with Zod validation, single retry & fallback + GitHub GraphQL contribution heatmap
- [x] `CACHE-1` / `CACHE-2`: MongoDB TTL `Snapshot` cache (0 GitHub calls within TTL), conditional `If-None-Match` ETags (`304`), and `ApiQuota` tracking
- [x] `ED-1` / `ED-2`: Split-view autosave editor (`revisionRef` race guard), Undo, drag-and-drop/arrow reorder, visibility toggles, custom projects, and 5 extra sections (`SKILLS`, `EXPERIENCE`, `EDUCATION`, `ACHIEVEMENT`, `LINKS`)
- [x] `TPL-1` / `TPL-2`: 3 distinct responsive templates (`Minimal`, `Bento`, `Terminal`) with `accent`, `light/dark`, and `fontPair` controls
- [x] `PUB-1` / `PDF-1` / `SYNC-1`: Custom slug publishing (`/u/:slug`), `404` for unpublished, 1-page ATS résumé PDF, and non-destructive Sync (`isEdited` preservation + `isMissing`)
- [x] `AN-1` / `ADM-1` / `PRE-1`: Daily deduplicated `visitorHash` analytics, Admin console (KPIs, quota chart, generation logs, user toggle, takedown/restore), and IP-limited visitor preview (`3/hour`)
- [ ] `PUB-2` (Partial): Client-side SEO/OG meta updates implemented; server-side `@vercel/og` image card & `sitemap.xml` not implemented yet
- [ ] `EXP-1` / `AI-2`: P2 bonus features (static HTML zip export, AI README improver diff) not implemented

## Architecture
The React (Vite) frontend communicates with the Express (`/api/v1`) REST + SSE API using JWT Bearer auth. Raw GitHub payloads (profile, paginated repos, top-12 READMEs, aggregated languages, GraphQL contributions, and ETags) are cached in MongoDB `snapshots` with a TTL index, while user-editable layers and `isEdited` flags live separately in `portfolios`. During generation, `portfolio-score.service.js` ranks eligible repositories, `ai.service.js` generates Zod-validated JSON copy (with deterministic fallback), and `resume.service.js` renders an ATS-friendly one-page PDF on demand.

```text
[React/Vite Client] ──(REST + JWT / SSE)──▶ [Express API (/api/v1)]
                                                 │
       ┌─────────────────────┬───────────────────┼──────────────────────┐
       ▼                     ▼                   ▼                      ▼
[MongoDB Atlas/Local]  [GitHub REST/GQL]   [Gemini 2.0 Flash]      [PDFKit]
(User, Snapshot TTL,   (Single-door w/     (JSON + Zod retry     (1-page ATS
 Portfolio, Event,      ETags & ApiQuota)   & fallback copy)      resume PDF)
 Generation, ApiQuota)
```

## Local Setup
1. `git clone https://github.com/ravindrakumargautamraj/B.tech_ICP_IA_18.git && cd B.tech_ICP_IA_18`
2. `cd server && npm install && cp .env.example .env` *(fill `MONGO_URI`, `JWT_SECRET`, `TOKEN_ENC_KEY`, `GITHUB_APP_TOKEN`, `AI_API_KEY`)*
3. `npm run seed && npm run dev`
4. `cd ../client && npm install && cp .env.example .env && npm run dev`

## Test Credentials
- `admin@demo.com` / `Admin@123` *(role: `ADMIN`)*
- `aman@demo.com` / `Creator@123` *(role: `CREATOR` — slug `/u/aman-codes`, template `minimal`)*
- `priya@demo.com` / `Creator@123` *(role: `CREATOR` — slug `/u/priya-builds`, template `bento`)*
- `rohan@demo.com` / `Creator@123` *(role: `CREATOR` — slug `/u/rohan-cli`, template `terminal`)*

## API Documentation
Base URL: `/api/v1`

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | API health check |
| `POST` | `/auth/register`, `/auth/login` | Public | Email signup & login |
| `GET` | `/auth/github`, `/auth/github/callback` | Public | GitHub OAuth flow → JWT |
| `POST` | `/auth/logout` | Public/Auth | Revoke token (`tokenVersion`) & clear OAuth cookie |
| `GET` | `/auth/me` | Auth | Current authenticated user |
| `POST` | `/preview` | Public (3/hr IP) | Unsaved scored + AI portfolio preview |
| `GET` | `/github/preview/:username` | Public | Cached raw GitHub profile & snapshot stats |
| `POST` | `/generations` | Creator | Start async portfolio generation job (`jobId`) |
| `GET` | `/generations/:jobId/stream` | Creator / Admin | SSE stream of generation progress |
| `POST` | `/portfolios` | Creator | Create blank draft portfolio |
| `GET` | `/portfolios/me` | Creator | Get own portfolio + snapshot |
| `PATCH` | `/portfolios/me`, `/portfolios/:id` | Creator (Owner) | Update portfolio (`403` for non-owner, `409` slug suggestions) |
| `DELETE` | `/portfolios/me`, `/portfolios/:id` | Creator (Owner) | Delete own portfolio |
| `POST` | `/portfolios/me/sync` | Creator | Conditional ETag sync (`429` < 10 min, `409` lock) |
| `POST` | `/portfolios/me/publish`, `/unpublish` | Creator | Publish/unpublish portfolio |
| `GET` | `/portfolios/me/analytics` | Creator | Views, downloads, top projects & referrers |
| `GET` | `/public/portfolios/:slug` | Public | Published portfolio (`404` if unpublished) + deduped `VIEW` |
| `GET` | `/public/portfolios/:slug/resume.pdf` | Public | Stream 1-page ATS résumé PDF + log download |
| `POST` | `/public/portfolios/:slug/events` | Public | Track `VIEW`, `RESUME_DOWNLOAD`, `PROJECT_CLICK` |
| `GET` | `/templates` | Public | List active templates |
| `GET` | `/admin/stats`, `/quota`, `/generations` | Admin | Platform KPIs, quota chart & generation logs |
| `GET/PATCH` | `/admin/users`, `/admin/users/:id` | Admin | List & activate/deactivate users |
| `GET/PATCH` | `/admin/portfolios`, `/admin/portfolios/:id` | Admin | List & take down/restore portfolios with reason |
| `GET/POST/PATCH` | `/admin/templates`, `/admin/templates/:id` | Admin | Manage portfolio templates |

## Known Limitations
- Public `/u/:slug` is rendered client-side (React SPA) with dynamic document meta tags rather than Next.js SSR, so WhatsApp/LinkedIn link crawlers that do not execute JavaScript will see generic `index.html` meta tags; auto-generated `@vercel/og` images and `/sitemap.xml` are not implemented yet.
- Bonus P2 features (`EXP-1` static HTML zip export and `AI-2` README improver diff) are not implemented.
- Exported Postman collection / live production deployment URLs need to be added once deployed.

## Contributors

### Ram Prakash Pandey — Member 2 (Backend, GitHub API & Caching)
- Express backend architecture (`server/src/app.js`, `server/src/server.js`, `server/src/config/db.js`), security middleware (`helmet`, `cors`, `mongoSanitize`, rate limits), and PS01 error envelope.
- Single-door GitHub service (`server/src/services/github.service.js`) with pagination (up to 400 repos), top-12 candidate README retrieval, conditional `If-None-Match` ETags (`304 Not Modified`), `ApiQuota` header tracking, GraphQL `contributionsCollection`, top-6 + Other language aggregation, and 403/404 edge-case handling.
- MongoDB `Snapshot` TTL caching (0 GitHub calls on repeat generation within TTL) and user OAuth token decryption with `GITHUB_APP_TOKEN` fallback.
- Asynchronous generation pipeline + SSE live progress (`POST /api/v1/generations`, `GET /api/v1/generations/:jobId/stream`) and IP-rate-limited visitor preview (`POST /api/v1/preview`, 3/hour).
- Safe sync merge (`POST /api/v1/portfolios/me/sync`) with 10-minute cooldown (`429`), concurrent job lock (`409 SYNC_IN_PROGRESS`), `isEdited` preservation, `isMissing` tracking for deleted repos, and automated backend tests (`server/tests/member2.backend.test.js`).

### Ravindra Kumar Gautam — Member 3
GitHub: `ravindrakumargautamraj`

- Ranked GitHub repositories and selected up to six featured projects.
- Generated project descriptions, technology tags and a developer bio from GitHub data. Added Zod validation, one retry for invalid AI output, and a fallback when the AI service is unavailable.
- Preserved manually edited content during regeneration.
- Generated a one-page résumé PDF with selectable text and clickable links, using the creator’s project order and visibility settings.
- Added 19 automated tests covering ranking, AI output, edit preservation and PDF generation.

### Prakhar Saraswat — Member 4 (Backend, Authentication & Editor)
GitHub: `prakharsaraswat07`

- Extended MongoDB schemas (`User`, `Snapshot`, `Portfolio`) with GitHub OAuth fields, encrypted token storage, `tokenVersion` revocation, `^[a-z0-9-]{3,30}$` slug validation, and admin takedown fields; added AES-256-GCM encryption (`server/src/utils/crypto.js`), daily SHA-256 visitor hashing (`server/src/utils/visitorHash.js`), and Express-5-safe `mongoSanitize` middleware.
- Implemented Zod-validated auth APIs (`/api/v1/auth/register`, `/login`, `/logout` with `tokenVersion` revocation, `/me`, and GitHub OAuth `/github` & `/github/callback` with CSRF `state`, `GITHUB_CALLBACK_URL`, and `read:user user:email` scope) plus live `isActive`, `role`, and `tokenVersion` checks in `requireAuth`.
- Built Creator Portfolio CRUD and publishing APIs (`POST /api/v1/portfolios`, `GET /me`, `PATCH /me`, `PATCH /:id` with `403` ownership enforcement, `DELETE /me` & `/:id`, `POST /me/publish` with `409` slug suggestions, `POST /me/unpublish`) and public routes (`GET /api/v1/public/portfolios/:slug`, `GET .../resume.pdf`, `POST .../events`, `GET /api/v1/templates`).
- Built date-filtered Creator Analytics (`GET /api/v1/portfolios/me/analytics`) and Admin Management APIs (`/api/v1/admin/stats`, `/quota`, `/generations`, `/users`, `/portfolios` takedown/restore, `/templates`), plus idempotent demo seeding (`server/scripts/seed.js`).
- Upgraded the split-view `Editor` with 800ms debounced autosave (with `revisionRef` race guard), Undo history, drag-and-drop/arrow reordering, visibility toggles, custom projects, all five extra sections, Admin/Analytics dashboards, and 13 automated route/security tests (`server/tests/member4.routes.test.js`).

### Prakhar Pandey — Member 5 (Frontend Lead)
- Built the dark developer-premium UI design system, client-side router, auth screens (`/login`, `/signup`, GitHub OAuth callback), landing page, and unsaved visitor preview (`/preview/:username` via `POST /api/v1/preview`).
- Implemented three visually distinct responsive templates (`Minimal`, `Bento`, `Terminal`) with `accent`, `mode`, and `fontPair` controls, SVG data visualizations (`LanguageDonutChart`, `ContributionHeatmap`, `ViewsLineChart`, `QuotaUsageChart`), and public `/u/:slug` page with SEO/OG meta updates, 404 handling, resume PDF download, and `"Generated from public GitHub data."` disclaimer.
- Built Creator Dashboard (`/app`), live SSE Generation checklist (`/app/generate`), Template Gallery (`/app/templates`), Analytics (`/app/analytics`), Admin Console (`/admin`), and frontend unit tests (`client/tests/*.test.js`).

## How featured projects are ranked

Forks, archived repositories and empty repositories are excluded. Each eligible repository receives a score out of 100.

| Factor | Maximum points | Rule |
|---|---:|---|
| Stars | 30 | Logarithmic score, capped at 100 stars |
| Recent activity | 25 | Full points for a push within 30 days, decreasing linearly to zero at 730 days |
| README quality | 20 | Based on length, headings, images and setup instructions |
| Homepage | 15 | Awarded when the repository has a homepage URL |
| Topics | 10 | Awarded when the repository has at least one topic |

The six highest-scoring repositories are featured. Ties are resolved by the most recent push. If fewer than six repositories qualify, all eligible repositories are featured.
