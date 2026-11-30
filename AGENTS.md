# AGENTS.md — WSON Engineering & Design Constitution

You are building **WSON**, a hyperlocal student social & campus utility app (launching in Pune, engineered for multi-city scale on iOS, Android, and Web). Follow every rule below without exception.

---

## 1. Visual & UX Philosophy ("Zero-Clutter Gen-Z Minimalism")
- **Icon-First, Copy-Light:** Never write instructional paragraphs, empty-state essays, or verbose tooltips. Max 1–3 words for badges, buttons, and pills (e.g., `drop a vibe`, `join squad`, `claim deal`).
- **Tone:** Natural, crisp, lowercase-friendly Gen-Z voice. Never sound corporate, robotic, or formal.
- **No Visual Noise:**
  - Bottom tab bar uses clean vector icons ONLY—zero text labels underneath tabs.
  - Separate feed cards with subtle `1px` hairlines and generous whitespace—never heavy borders, drop shadows, or nested boxes.
  - Show max 4 action icons per post (`Vibe`, `Reply`, `Shoutout`, `Collab/DM`).
- **Content Hierarchy (Strict Order):**
  1. **Text Posts:** High-contrast editorial typography (`16px–18px`), scannable line height, compact metadata pill (`🚀 collab · mit-wpu · 2m`).
  2. **Photos:** Fixed `4:5` or `16:9` containers with instant blur/skeleton placeholders—zero layout shift while scrolling.
  3. **Micro-Clips (≤ 15 seconds):** Muted autoplay in-feed when 70% visible, rounded `16px` corners, single floating mute/unmute icon in corner. Never render clunky video timeline scrubbers in the feed.
- **0ms Optimistic UI:** Likes/vibes, saves, deal claims, and chat messages MUST update local UI state immediately before the API responds, rolling back cleanly only on network failure.
- **Brand Tokens:** Respect existing immutable teal brand tokens and semantic theme variables in `frontend/src/design/tokens.ts`. Support both Dark and Light modes cleanly.

---

## 2. Backend & Architecture Rules (`backend/`)
- **Atomic Transactions:** Never split media upload commits from post creation, or comment creation from notification generation. Wrap mutations in single database transactions.
- **No Media Blobs in PostgreSQL:** Never store images or videos in database columns. All media goes to S3-compatible object storage (Cloudflare R2) via pre-signed URLs, storing only `media_key`, `thumb_key`, `mime_type`, and `duration_sec` in Postgres.
- **GET Requests Are Read-Only:** Never mutate database state (such as writing analytics or marking messages read) inside `GET` endpoints. Use explicit `POST` or `PATCH` endpoints.
- **Multi-City Ready:** Every location-aware table (`users`, `posts`, `hotspots`, `deals`) must carry `city_id` (defaulting to `'pune'`) and optional `campus_id`.
- **Shared Visibility Contract:** Any change to post, media, or profile privacy MUST preserve parity across `backend/services/policy.py`, `routers/posts.py`, `routers/users.py`, `routers/community.py`, `routers/notifications.py`, and `routers/media.py`.
- **Single-Source Auth:** Preserve native `SecureStore` bearer tokens, web in-memory sessions, and `session_version` checks across HTTP and WebSockets.

---

## 3. Git & Verification Workflow
- **One Issue = One Branch:** Keep PRs focused and small. Never touch unrelated files.
- **Mandatory Checks Before Finishing Any Task:**
  - Backend changes: Run `python -m alembic -c backend/alembic.ini check` and `python -m pytest backend/tests -q`.
  - Frontend changes: Run `cd frontend && npx tsc --noEmit && npm test`.
- **No Regressions:** Preserve Metro `0.83.3` postinstall compatibility (`frontend/tools/metro-image-size-compat.cjs`) and Android signing/build configs (`frontend/app.config.js`).
