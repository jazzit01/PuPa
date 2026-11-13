# Development and deployment preparation

Nothing here deploys publicly or activates billing. Use the existing checkout; each cloud task is already isolated.

## Local development

1. Install FFmpeg/ffprobe from a trusted system package source for video processing. Python 3.12: create a virtual environment and install `backend/requirements-dev.txt`.
2. Set `DATABASE_URL` and a random `SECRET_KEY` in the process environment or ignored `backend/.env`. PostgreSQL is the supported deployment database. SQLite is supported for isolated tests.
3. From `backend/`, run `alembic upgrade head` for an empty database, then `uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log`.
4. From `frontend/`, run `npm ci`, set `EXPO_PUBLIC_API_URL` to the API address reachable by the device, and run `npm start`. Release bundles require an explicit HTTPS API URL. No tokens or credentials belong in `EXPO_PUBLIC_*` values.
5. `GET /health/ready` checks the database schema; `/health/live` checks the process. Admin shell is `/admin`, with no default account. Register normally, then use trusted server access: `python manage_admin.py --username NAME --role admin --reason 'Initial operator bootstrap'`. Role changes revoke existing sessions and write an audit record. Sign in again.
6. Password recovery requires `SMTP_HOST`, `SMTP_PORT` (STARTTLS), `MAIL_FROM`, and optional `SMTP_USERNAME`/`SMTP_PASSWORD`. Supply these securely, never in Git or chat. Until configured, every recovery request returns the same 503. Only code generated after a request and emailed to that account can reset its password. Configure SPF/DKIM/DMARC and verify delivery before release.

Alternatively set random `WSON_DEV_SECRET_KEY` and URL-safe `WSON_DEV_DB_PASSWORD` through your environment and use `docker compose -f deployment/compose.dev.yml up --build`. It starts a new local PostgreSQL database, migrates it, and binds the API to loopback. The development database password in this file is intentionally local-only. Never use it for production.

## Upgrading an existing PuPa database

Back up first; inspect the actual schema and compare it with migration `0001_legacy_baseline.py` in a disposable restored database. If it matches the baseline, run `alembic stamp 0001`, then `alembic upgrade head`. Do not run the empty-database baseline against an existing schema. Do not stamp an unknown/drifted schema just to bypass an error. The repository had no migration history; real production database drift remains an operator review requirement.

`0003` adds idempotent messaging; `0004` adds bounded short-video media; `0005` adds community/admin catalogs; `0006` adds reactions and reference-safe removal; `0007` enforces explicit private-follow consent. `0002` adds roles (all existing users start with `user`), session versions, onboarding state, moderation visibility, recovery tokens, media ownership, blocks, follow requests, reports and audits. Legacy username-subject tokens intentionally stop working: sign in again. No existing data/verification/plans are automatically rewritten. Legacy follow records do not prove consent. Migration `0007` preserves the graph but queues private-account followers for owner review; private access requires an explicit grant. Switching a public account to private similarly requests review of previously unapproved followers. Owner-approved private grants survive until unfollow/block. Unknown historical media filenames are denied unless referenced by a visible post or profile. New images are authenticated, bounded, decoded and re-encoded without metadata.

## Container and release preparation

Build with `docker build -f backend/Dockerfile -t wson-api .`. In a managed cloud environment, pass a trusted combined CA using `--secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt`. Do not disable certificate verification. The API runs as UID 10001. Mount durable writable storage for `/app/uploads`; keep application code read-only. Run migrations once as a controlled release job, never opportunistically on every API worker.

Production requires `APP_ENV=production`, PostgreSQL, a random signing key of at least 32 characters, explicit HTTPS CORS origins, HTTPS termination, SMTP, durable media/backups, and rate-limit retention. Default proxy headers are disabled in the container; configure only known proxy IPs before enabling them so IP throttling cannot be bypassed. Browser tokens are kept only in memory; native mobile tokens use Expo SecureStore. HTTP access logs are disabled by default to avoid logging recovery/socket credentials.

Credential rotation is mandatory: historic database credentials and signing keys must be revoked at the provider. Do not rewrite shared Git history without a separate recovery plan. Audit rows are append-only through the API; database administrators remain trusted and tamper-evident external retention is a release follow-up. Single-process socket events are an optimization; durable cross-worker fanout and background push are future work.

## Verification

- `python -m pytest backend/tests -q`
- `python backend/tests/admin_browser_smoke.py` (Playwright plus Chromium required; uses isolated temporary DB and server)
- `cd frontend && npx tsc --noEmit`
- `EXPO_PUBLIC_API_URL=https://api.example.invalid CI=1 EXPO_NO_TELEMETRY=1 npx expo export --platform android --output-dir /tmp/wson-android --max-workers 2`

These commands do not establish physical-device behavior, actual SMTP delivery, public production readiness, or completion of the full WSON specification. See the tracker and release checklist.

### Mobile SDK and dependency checks

Use `npm ci` in `frontend`; its tracked postinstall adapter supplies bytes to Metro 0.83.3 so the fixed image-size 2 parser can be used with SDK 54. The adapter verifies the upstream version/source and fails on an unexpected change; review it when upgrading Metro. Do not remove it or force an Expo major upgrade to suppress an audit warning. `npm test` exercises actual Metro image processing and adapter repeatability. The SDK 54 tree is pinned consistently, including the expected native safe-area/SVG packages. Lower-severity Expo/build-tool advisories remain tracked; the current high/critical audit gate does not imply a vulnerability-free dependency tree.


### Container runtime validation

`python backend/tests/container_smoke.py --image wson-api:local` starts its own disposable PostgreSQL and non-root/read-only API containers on an isolated Docker network, binds the API only to a random loopback port, uses temporary credentials/media, and removes its containers/network afterward. It exercises actual migrations, free signup, consent, authenticated image/video processing, admin role bootstrap, verification and auditing. FFmpeg is required on the test runner for a sample clip. CI runs the same check after building the image. The development Compose API also drops capabilities, prevents privilege escalation, uses a read-only root and bounded temporary storage/CPU/memory. No public deployment is performed.

Video decoding admits at most two in-flight requests per API process, before reading upload bodies; excess work gets 429 with a retry hint. Production resource/abuse budgets and multi-worker behavior still require load testing. Posts/comments are removed from user-visible reads while records are retained for referential integrity/moderation; a separate reviewed erasure/retention policy is required before release.
