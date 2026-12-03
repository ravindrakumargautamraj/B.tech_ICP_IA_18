# PROMPTS.md

Record the 10–20 most important AI coding prompts used by the team.

For each prompt, add:
- Date
- Member
- Prompt summary
- Files/features produced
- What was reviewed or changed manually

Do not paste API keys, passwords, or private information here.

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

## Member 3 (AI, Scoring & Resume) Prompts
- **Project Scoring:** Implemented weighted scoring formula (stars, recency, README quality, homepage, topics) excluding forks, archived, and empty repos.
- **AI Content Generation:** Added README cleaning/trimming (6000 chars), Zod JSON validation, retry-once logic, and fallback to repo description.
- **Resume PDF:** Built one-page, single-column ATS-friendly resume PDF generator with clickable links.

