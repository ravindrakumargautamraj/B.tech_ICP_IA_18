## Contributors

### Ram Prakash Pandey — Member 2 (Backend, GitHub API & Caching)
- Express backend architecture (`server/src/app.js`, `server/src/server.js`, `server/src/config/db.js`), security middleware (`helmet`, `cors`, `mongoSanitize`, rate limits), and PS01 error envelope.
- Single-door GitHub service (`server/src/services/github.service.js`) with pagination (up to 400 repos), top-12 candidate README retrieval, conditional `If-None-Match` ETags (`304 Not Modified`), `ApiQuota` header tracking, GraphQL `contributionsCollection`, top-6 + `Other` language aggregation, and 403/404 edge-case handling.
- MongoDB `Snapshot` TTL caching (0 GitHub calls on repeat generation within TTL) and user OAuth token decryption with `GITHUB_APP_TOKEN` fallback.
- Asynchronous generation pipeline + SSE live progress (`POST /api/v1/generations`, `GET /api/v1/generations/:jobId/stream`) and IP-rate-limited visitor preview (`POST /api/v1/preview`, 3/hour).
- Safe sync merge (`POST /api/v1/portfolios/me/sync`) with 10-minute cooldown (`429`), concurrent job lock (`409 SYNC_IN_PROGRESS`), `isEdited` preservation, `isMissing` tracking for deleted repos, and automated backend tests (`server/tests/member2.backend.test.js`).

- ### Ravindra Kumar Gautam — Member 3
GitHub: `ravindrakumargautamraj`

- Ranked GitHub repositories and selected up to six featured projects.
- Generated project descriptions, technology tags and a developer bio from GitHub data. Added Zod validation, one retry for invalid AI output, and a fallback when the AI service is unavailable.
- Preserved manually edited content during regeneration.
- Generated a one-page résumé PDF with selectable text and clickable links, using the creator’s project order and visibility settings.
- Added 19 automated tests covering ranking, AI output, edit preservation and PDF generation.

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
