# PROMPTS.md

Record the 10–20 most important AI coding prompts used by the team.

For each prompt, add:
- Date
- Member
- Prompt summary
- Files/features produced
- What was reviewed or changed manually

Do not paste API keys, passwords, or private information here.

## Member 2 — Backend, GitHub API & Caching (`feature/backend-api`)

### 1. Express Foundation, MongoDB & Initial GitHub Preview
- **Date:** 2026-12-03
- **Member:** Member 2 (Backend lead — Ram Prakash Pandey)
- **Prompt summary:** Initialize the Express backend (`server/src/app.js`, `server.js`, `config/db.js`), define `User` and `Snapshot` Mongoose schemas with TTL expiry, configure `helmet`, `cors`, and rate limiting, and expose `GET /api/v1/health`, `/api/v1/auth/register|login`, and `GET /api/v1/github/preview/:username`.
- **Files/features produced:** `server/package.json`, `server/.env.example`, `server/src/app.js`, `server/src/server.js`, `server/src/config/db.js`, `server/src/models/User.js`, `server/src/models/Snapshot.js`, `server/src/services/github.service.js`, `server/src/routes/github.routes.js`
- **What was reviewed or changed manually:** Verified MongoDB TTL index on `Snapshot.expiresAt`, fixed ESM `dotenv/config` import ordering in `server.js`, and aligned error responses with `{ success: false, error: { code, message } }`.

### 2. Single-Door GitHub Service with ETags, Quota Tracking & Top-12 READMEs
- **Date:** 2026-12-03
- **Member:** Member 2 (Backend lead — Ram Prakash Pandey)
- **Prompt summary:** Upgrade `github.service.js` into a single `githubRequest` wrapper supporting `If-None-Match` ETags (`304 Not Modified` without counting against calls), `ApiQuota` persistence from `x-ratelimit-remaining`/`x-ratelimit-reset`, user OAuth token decryption with fallback to `GITHUB_APP_TOKEN`, paginated repo fetching (up to 400 repos), README retrieval only for the top 12 pre-scored candidates, top-6 + Other language aggregation, GraphQL `contributionsCollection`, and 403 stale-cache / 404 handling.
- **Files/features produced:** `server/src/services/github.service.js`, `server/src/routes/github.routes.js`
- **What was reviewed or changed manually:** Verified 0 GitHub calls on fresh TTL cache hits, tested 403 rate-limit reset calculation and stale fallback, and checked top-12 README cap.

### 3. Generation Pipeline (SSE) & IP-Limited Visitor Preview
- **Date:** 2026-12-03
- **Member:** Member 2 (Backend lead — Ram Prakash Pandey)
- **Prompt summary:** Implement `generation.service.js`, `utils/sse.js`, `generation.routes.js` (`POST /api/v1/generations` and `GET /api/v1/generations/:jobId/stream`), and `preview.routes.js` (`POST /api/v1/preview` rate-limited to 3/hour per IP) streaming live steps (`FETCH_PROFILE`, `FETCH_REPOS`, `FETCH_READMES`, `SCORE_REPOS`, `AI_DESCRIBE`, `BUILD_PORTFOLIO`) and handling 0-repo users and AI fallback cleanly.
- **Files/features produced:** `server/src/utils/sse.js`, `server/src/services/generation.service.js`, `server/src/routes/generation.routes.js`, `server/src/routes/preview.routes.js`, `server/src/middlewares/auth.middleware.js`, `server/src/app.js`
- **What was reviewed or changed manually:** Added event buffering on `activeJobs` so late SSE subscribers replay prior steps, enabled `?token=` fallback on SSE for browser `EventSource`, and added `ipKeyGenerator` in `generationLimiter`.

### 4. Safe Sync Merge, Cooldown & Concurrency Lock
- **Date:** 2026-12-03
- **Member:** Member 2 (Backend lead — Ram Prakash Pandey)
- **Prompt summary:** Implement `sync.service.js` and `POST /api/v1/portfolios/me/sync` using conditional ETag fetches, preserving `isEdited` fields and custom projects, marking deleted repos as `isMissing: true`, adding new non-top-6 repos as `visible: false`, and enforcing a 10-minute cooldown (`429 SYNC_COOLDOWN`) and per-user lock (`409 SYNC_IN_PROGRESS`).
- **Files/features produced:** `server/src/services/sync.service.js`, `server/src/routes/portfolio.routes.js`, `server/tests/member2.backend.test.js`
- **What was reviewed or changed manually:** Added unit and HTTP route tests covering TTL cache, ETag 304, rate limits, sync merge rules, cooldowns, and SSE streaming.

## Member 3 — AI, Scoring & Resume (`feature/ai-resume`)

### 1. Repository Scoring & Ranking
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Implement `portfolio-score.service.js` using the PS01 scoring formula (stars capped at 100, recency 1.0 under 30 days decaying linearly to 0 at 2 years, README quality from length/headings/images/setup, homepage, topics), exclude forks/archived/empty repos, break ties by most recent push, support both GitHub REST and Snapshot repo fields, and add deterministic unit tests with fixed dates and fewer than 6 eligible repos.
- **Files/features produced:** `server/src/services/portfolio-score.service.js`, `server/tests/portfolio-score.service.test.js`, `server/package.json`, `.gitignore`
- **What was reviewed or changed manually:** Verified star saturation at 100, exact 30-to-730 day recency curve, and tie-breaking by `pushed_at`/`pushedAt` using fixed `now` timestamps.

### 2. README Cleaning & Project Descriptions
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Add `cleanReadmeExcerpt` to strip HTML comments/tags and markdown badges/images and enforce a 6,000-character limit, create `server/prompts/describe-project.md`, and update `describeProject` to reuse backend-fetched `repo.readmeExcerpt` and repo metadata.
- **Files/features produced:** `server/prompts/describe-project.md`, `server/src/services/ai.service.js`, `server/tests/ai.service.test.js`
- **What was reviewed or changed manually:** Confirmed HTML/badge stripping preserves readable prose and tested prompt building with both `repo.readmeExcerpt` and explicit README input over 10,000 characters.

### 3. Zod Validation, Retry & AI Fallbacks
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Add Zod schema validation (`description <= 220` chars, `tags` 1..5) to `ai.service.js`, retry once on invalid JSON or schema failure, mark missing/non-English READMEs as `lowConfidence`, synthesize useful fallback descriptions and tech tags when `AI_API_KEY` is missing or the provider fails, and test invalid JSON, missing README, and provider failure.
- **Files/features produced:** `server/package.json`, `server/package-lock.json`, `server/src/services/ai.service.js`, `server/tests/ai.service.test.js`
- **What was reviewed or changed manually:** Verified single-retry behavior, HTML stripping inside Zod transforms, and fallback tag inference from language/topics/keywords.

### 4. Grounded Developer Bio & Manual-Edit Preservation
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Create `server/prompts/write-bio.md`, add Zod-validated grounded bio generation (`generateBio`/`writeBio`) with deterministic fallback from profile and project metadata, and add `regeneratePortfolioCopy` plus field-level `isEdited` checks so manual edits to `bio`, `headline`, and `project.description` are never overwritten during regeneration/sync.
- **Files/features produced:** `server/prompts/write-bio.md`, `server/src/services/ai.service.js`, `server/tests/ai.service.test.js`
- **What was reviewed or changed manually:** Verified that edited fields skip AI API calls completely and custom (`repoId: null`) projects remain intact during regeneration.

### 5. ATS-Friendly One-Page Résumé PDF
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Implement `generateResumePdf` with `pdfkit` and upgrade `buildResumeHtml` in `resume.service.js` to normalize edited portfolio/snapshot data, filter out `visible: false` projects, sort by `order`, strip HTML, render a single-column ATS-friendly page with selectable text and clickable project/contact URI links, and automatically compact/budget vertical space so long portfolios remain strictly 1 page.
- **Files/features produced:** `server/package.json`, `server/package-lock.json`, `server/src/services/resume.service.js`, `server/tests/resume.service.test.js`
- **What was reviewed or changed manually:** Added PDF byte inspection in tests (inflating `FlateDecode` streams and reading `/URI` annotations and `/Type /Page` count) to prove 1-page output, selectable text order, clickable links, and exclusion of hidden projects.

### 6. End-to-End Service Pipeline Integration
- **Date:** 2026-12-03
- **Member:** Member 3 (AI / data)
- **Prompt summary:** Add an end-to-end fixture integration test chaining `pickFeaturedRepositories`, `regeneratePortfolioCopy`, `buildResumeHtml`, and `generateResumePdf`, and verify syntax and test checks across all Member 3 services while keeping live Express route checks separated until backend scaffold merges.
- **Files/features produced:** `server/tests/integration-pipeline.test.js`
- **What was reviewed or changed manually:** Verified full 19/19 test pass via `npm --prefix server test` and documented pending live API/route verification separately.

## Member 4 — Backend, Authentication & Editor (`feature/member4-backend-editor` & `feature/member4-dashboards-security`)

### 1. Schemas, Encryption, Security Middleware & Auth + GitHub OAuth
- **Date:** 2026-12-03
- **Member:** Member 4 (Backend, Auth & Editor — Prakhar Saraswat)
- **Prompt summary:** Update `User`, `Snapshot`, and `Portfolio` schemas with OAuth fields, `tokenVersion`, slug regex validation, and takedown metadata; add AES-256-GCM token encryption (`crypto.js`), Express-5-safe `mongoSanitize`, standard PS01 error responses in `app.js`, and complete `/api/v1/auth` routes (`/register`, `/login`, `/logout` revocation, `/github` + `/github/callback` with CSRF `state`, `GITHUB_CALLBACK_URL`, and `read:user user:email` scope) plus live `isActive`/`role`/`tokenVersion` verification in `requireAuth`.
- **Files/features produced:** `server/src/models/User.js`, `server/src/models/Snapshot.js`, `server/src/models/Portfolio.js`, `server/src/utils/crypto.js`, `server/src/middlewares/sanitize.middleware.js`, `server/src/middlewares/auth.middleware.js`, `server/src/routes/auth.routes.js`, `server/src/app.js`, `server/.env.example`
- **What was reviewed or changed manually:** Preserved `requireAuth` synchronous unit-test compatibility when Mongoose is disconnected, preserved Member 1's SSE `?token=` query support, and enforced `TOKEN_ENC_KEY` during OAuth token storage.

### 2. Portfolio CRUD, Public/Resume PDF, Analytics & Admin APIs + Seed
- **Date:** 2026-12-03
- **Member:** Member 4 (Backend, Auth & Editor — Prakhar Saraswat)
- **Prompt summary:** Build Creator Portfolio CRUD (`POST`, `GET /me`, `PATCH /me`, `PATCH /:id` with `403` ownership check, `DELETE`, `publish`/`unpublish` with `409` slug suggestions), public endpoints (`/public/portfolios/:slug`, `/resume.pdf`, `/events`, `/templates`), daily deduplicated `visitorHash` analytics aggregation (`analytics.service.js`), Admin APIs (`/admin/stats`, `/quota`, `/generations`, `/users`, `/portfolios` takedown/restore, `/templates`), idempotent demo seed (`server/scripts/seed.js`), and route/security tests.
- **Files/features produced:** `server/src/routes/portfolio.routes.js`, `server/src/routes/public.routes.js`, `server/src/routes/admin.routes.js`, `server/src/services/analytics.service.js`, `server/src/utils/visitorHash.js`, `server/scripts/seed.js`, `server/tests/member4.routes.test.js`
- **What was reviewed or changed manually:** Added date-range `$gte: since` filtering across all analytics aggregations, added env overrides for seed passwords, and verified 13 Member 4 route/security tests.

### 3. Split-View Portfolio Editor, Autosave & Dashboards Integration
- **Date:** 2026-12-03
- **Member:** Member 4 (Backend, Auth & Editor — Prakhar Saraswat)
- **Prompt summary:** Upgrade `Editor.jsx` and `api.js` to match the `Portfolio` schema with split-view live preview (Desktop/Mobile), drag-and-drop & arrow project reordering, visibility toggles, custom projects, tags, all five sections (`SKILLS`, `EXPERIENCE`, `EDUCATION`, `ACHIEVEMENT`, `LINKS`), Undo history, takedown banner, and 800ms debounced autosave with a revision guard; add initial `AnalyticsDashboard` and `AdminDashboard` views with role route guards.
- **Files/features produced:** `client/src/features/editor/Editor.jsx`, `client/src/features/editor/editor.css`, `client/src/features/analytics/AnalyticsDashboard.jsx`, `client/src/features/admin/AdminDashboard.jsx`, `client/src/services/api.js`, `client/src/App.jsx`, `client/src/styles.css`
- **What was reviewed or changed manually:** Added `revisionRef` in `Editor.jsx` to prevent stale autosave responses from overwriting newer edits and tested production Vite build.

## Member 5 — Frontend Lead (`feature/member-5-frontend-complete`)

### 1. Client Router, Auth Context & Landing/Visitor Preview Flow
- **Date:** 2026-12-03
- **Member:** Member 5 (Frontend lead)
- **Prompt summary:** Implement the PS01 client-side router (`/` landing, `/preview/:username`, `/login`, `/signup`, `/auth/callback`, `/app`, `/app/generate`, `/app/editor`, `/app/templates`, `/app/analytics`, `/u/:slug`, `/admin`), `AuthContext` with `ProtectedRoute` role guards, Landing page with template showcase, sample portfolio links, and FAQ, and `PreviewPage` wired to `POST /api/v1/preview` with a sticky "Claim this portfolio" banner and 429/404/0-repo handling.
- **Files/features produced:** `client/src/utils/router.js`, `client/src/utils/validation.js`, `client/src/context/AuthContext.jsx`, `client/src/pages/LandingPage.jsx`, `client/src/pages/PreviewPage.jsx`, `client/src/pages/AuthPages.jsx`, `client/src/components/Navbar.jsx`, `client/src/components/Feedback.jsx`
- **What was reviewed or changed manually:** Verified all routes handle `popstate`, query parameters (`?username=`), and OAuth `#token=` callbacks cleanly without breaking existing `api.js` exports.

### 2. Three Distinct Templates, Charts & Public SEO Portfolio View
- **Date:** 2026-12-03
- **Member:** Member 5 (Frontend lead)
- **Prompt summary:** Build three visually distinct responsive templates (`MinimalTemplate`, `BentoTemplate`, `TerminalTemplate`) accepting a normalized portfolio model and theme (`accent`, `mode`, `fontPair`), zero-dependency SVG charts (`LanguageDonutChart`, `ContributionHeatmap`, `ViewsLineChart`, `QuotaUsageChart`), and `PublicPortfolioPage` (`/u/:slug`) with dynamic SEO/OG meta updates, 404 for unpublished slugs, PDF download link, click tracking, and the required `"Generated from public GitHub data."` footer disclaimer.
- **Files/features produced:** `client/src/components/templates/PortfolioTemplates.jsx`, `client/src/components/templates/templates.css`, `client/src/components/charts/Charts.jsx`, `client/src/pages/PublicPortfolioPage.jsx`, `client/src/utils/portfolio.js`
- **What was reviewed or changed manually:** Verified HTML stripping + URL sanitization on all GitHub/AI fields (no `dangerouslySetInnerHTML`), checked 360px mobile layout rules, and wired `Editor.jsx`'s live preview to `PortfolioTemplateRenderer` with `fontPair` support.

### 3. Dashboard, SSE Generation, Template Gallery, Analytics & Admin UI
- **Date:** 2026-12-03
- **Member:** Member 5 (Frontend lead)
- **Prompt summary:** Implement Creator Dashboard (`/app`) with health status, Sync GitHub (`POST /portfolios/me/sync`), Publish/Unpublish, PDF download, OG share preview, and views chart; live SSE Generation checklist (`/app/generate` via `EventSource`); Template Gallery (`/app/templates`) with preview-before-apply and mobile/desktop toggle; Creator Analytics (`/app/analytics`); Admin Console (`/admin`) with quota chart, generation logs, users, templates, and reason-required takedowns; plus frontend unit tests.
- **Files/features produced:** `client/src/pages/DashboardPage.jsx`, `client/src/pages/GeneratePage.jsx`, `client/src/pages/TemplatesPage.jsx`, `client/src/pages/AnalyticsPage.jsx`, `client/src/pages/AdminPage.jsx`, `client/src/services/api.js`, `client/src/styles.css`, `client/tests/*.test.js`
- **What was reviewed or changed manually:** Fixed `Editor.jsx` `isEdited` overwriting on save and React `StrictMode` nested `setHistory` undo bug while preserving Member 4's editor controls and backend files untouched.

