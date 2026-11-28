# WSON (What's On)

Working brand for the student social and local discovery app, initially focused on Pune. Built on the existing PuPa React Native / Expo / TypeScript frontend and FastAPI / PostgreSQL backend.

Development branch: `feature/wson-foundation`, based on verified `develop` commit `daecb4c`. Completed checkpoints are pushed; no work from the unavailable earlier workspace is assumed recovered.

- [Product specification](docs/WSON_PRODUCT_SPEC.md)
- [Implementation tracker and actual validation results](docs/WSON_IMPLEMENTATION_TRACKER.md)
- [Architecture](docs/WSON_ARCHITECTURE.md)
- [Security checklist](docs/WSON_SECURITY_CHECKLIST.md)
- [Release checklist](docs/WSON_RELEASE_CHECKLIST.md)
- [Items deferred to launch](docs/WSON_LAUNCH_DEFERRED.md)
- [Development, migrations, admin bootstrap and container instructions](deployment/README.md)

## Cloud testing

The current phone-testing path is [free Render + Neon staging with a standalone APK](deployment/STAGING.md): no local development setup, Metro or USB. Render Free, a separate Neon Free database and secure GitHub settings are required; no paid hosting is needed. The free API sleeps and the app handles waking it. Staging deploys automatically from `feature/wson-foundation` once its GitHub/Render/Neon bindings are configured, and standalone staging APKs are built by GitHub Actions. The older local debug workflow remains available separately.

## Development

Install Python 3.12 dependencies from `backend/requirements-dev.txt` and configure an ignored `backend/.env` or process variables using the example. Apply Alembic migrations explicitly before starting the API; never stamp an unknown existing database schema. From `frontend`, run `npm ci`, configure `EXPO_PUBLIC_API_URL` for the device, and run `npm start`.

Student, business and college registration remains free during the introductory period. Verification requires an administrator decision. Subscription definitions are draft/archived planning records; there is no live billing or automatic charging.

The admin panel is served at `/admin` on the API origin. It has no default account or password; use the trusted operator CLI after normal signup. See deployment instructions for role grants, SMTP recovery configuration, and retained-data semantics.

For isolated PostgreSQL personas, later admin-email setup and Android debug-client testing, see [private testing instructions](deployment/TESTING.md).

## Checks

```sh
python -m pytest backend/tests -q
# Also set WSON_TEST_DATABASE_URL to an isolated test PostgreSQL database for both backends' migration checks.
python backend/tests/admin_browser_smoke.py
# After building the API image:
python backend/tests/container_smoke.py --image wson-api:local
cd frontend
npx tsc --noEmit
npm test
npm audit --omit=dev --audit-level=high
```

A passing build is not production acceptance. Real email delivery, rotation of historically exposed credentials, native device testing, backups, dependency follow-up and explicit public-release approval remain release gates. Nothing in this branch publicly deploys the app or activates payments. Older PuPa documents are archived in [docs/history](docs/history/README.md); the WSON documents track current work.
