# WSON cloud testing: no PC, Metro or USB

This is the current testing path. `deployment/TESTING.md` describes the older local/Metro workflow only. The new **WSON Staging** app uses a release-mode APK with JavaScript/Hermes bundled, its own `com.wson.staging` identity, the approved WSON icon, and a persistent staging signing certificate. It connects to an always-on HTTPS staging API. It is not a production launch or store submission.

## Current activation state

Repository configuration and local tests are prepared. **No Render resources have been created, no hosting charges approved, no staging URL assigned, no signing secret enrolled and no standalone APK produced.** Workflows deliberately refuse to build/deploy before the real staging endpoint and activation settings exist. The Codex GitHub integration returned HTTP 403 for environment/secret administration; repository read permission is not sufficient to configure those settings.

Before activation, the owner must:

1. Have a **Render account connected to `jazzit01/PuPa`** and approve the displayed cost of the paid web service, paid PostgreSQL and 1GB media disk. The proposed region is Singapore. Review Render's actual quote before creating resources. Free sleeping/expiring services do not meet the always-available testing goal.
2. Create/configure the GitHub **staging** environment and signing secret described below. Keep all secrets in GitHub/Render settings, never chat, code, APKs or public artifacts.
3. Approve an internet-reachable **staging** HTTPS API/admin origin for testers. Login and all privileged actions remain authenticated; PostgreSQL has no public ingress. This is separate from production. Payments remain disabled and introductory registration stays free.

No Render API token is necessary if the owner applies the Blueprint through Render's dashboard. If Codex should provision via API later, provide a scoped Render API credential securely in environment secrets and identify the intended Render workspace, with explicit paid-staging approval. Do not paste tokens here.

## A. Create the persistent staging backend (once, after approval)

1. Open the Render dashboard, connect GitHub if needed, and choose **New → Blueprint**.
2. Select `jazzit01/PuPa`, branch **feature/wson-foundation**, Blueprint file **render.staging.yaml**. Review the resources before applying:
   - `wson-staging-api`: paid Starter Docker web service, one instance, no free-tier sleeping.
   - `wson-staging-db`: separate paid `wson_staging` PostgreSQL 16 database, private ingress only.
   - `wson-staging-media`: persistent 1GB disk mounted at `/var/data/wson`.
3. Apply only when the owner approves those charges. Render manages HTTPS for its assigned service hostname. Keep the automatically generated `SECRET_KEY` stable and the database private. The Blueprint sets `APP_ENV=staging`; the API derives its same-origin CORS setting from Render's automatic `RENDER_EXTERNAL_URL`.
4. Wait for the API to report healthy. Open `https://YOUR_ASSIGNED_HOST/health/ready`; it must report `status: ready`, `environment: staging` and the deployed commit revision. The build refuses production, local, placeholder or unhealthy API targets.
5. In the Render service's browser **Shell**, run:

```sh
python manage_staging_accounts.py
```

Choose and confirm an initial test password (hidden; at least 16 bytes, maximum 72 UTF-8 bytes). Store it privately and share it only with your testers. This creates `test_student`, `test_cafe`, `test_shop`, `test_college`, `test_coaching`, `test_business`, all unverified non-admin accounts. Their reserved `example.invalid` emails do not receive recovery mail. It creates no invented posts/events/popularity.

Seeding is an explicit operator action, **never startup/deploy behavior**. Re-running preserves existing accounts/passwords/content/roles rather than resetting them. To reset an individual password securely in the Render shell, run `python reset_password.py` and follow its hidden-input prompts; sessions are revoked and the operation audited.

The app and shell run as UID 10001. Startup verifies the media disk is writable, obtains a PostgreSQL advisory lock, runs only additive Alembic upgrades, then starts a single API worker on Render's `PORT`. It never stamps unknown tables, seeds data or downgrades. Failed migration/storage checks prevent readiness. One instance supports the current process-local chat fanout; it avoids pretending multiworker messaging is complete.

The paid Postgres instance and disk survive application deploys and APK updates. Do not delete/recreate them or rotate `SECRET_KEY` casually. Configure provider backup retention and test a restore before storing valuable data. The old Codex-local test database is not automatically imported into staging and has not been reset.

Render's internal PostgreSQL TLS uses self-signed certificates. The app requires `sslmode=require`, as documented by Render, to prevent plaintext fallback; explicitly configured stronger verification modes are preserved. [Render PostgreSQL connection documentation](https://render.com/docs/postgresql-creating-connecting).

## B. Enroll stable Android signing entirely in the browser

Follow [deployment/android/README.md](android/README.md). In brief:

1. GitHub **Settings → Environments → staging**. Restrict deployment branches to **feature/wson-foundation**.
2. Add secret **WSON_ANDROID_SIGNING_PASSWORD**: a random password-manager value of at least 32 characters. Keep a private backup.
3. In **Actions**, rerun the existing **WSON initialize staging signing (once)** push run after setting that secret. Alternatively use **Run workflow** if shown.
4. Download and extract **encrypted-wson-staging-signing**. In GitHub's file browser upload only `wson-staging-signing.json` into **deployment/android/** on the feature branch and commit it.

This JSON contains an authenticated-encrypted keystore. The unencrypted keystore is never uploaded or committed. Keep this file and password stable across releases, or Android cannot install updates over the previous staging app. No local development environment is required for download/extract/upload. Do not upload the entire ZIP or a raw `.p12`/`.jks` file.

## C. Connect builds to the real staging API

GitHub **Settings → Environments → staging**:

| Kind | Name | Value / source |
| --- | --- | --- |
| Variable | `WSON_STAGING_API_URL` | Actual HTTPS API origin assigned by Render; no path, credentials or query |
| Variable | `WSON_STAGING_RENDER_SERVICE_ID` | The approved **staging** service ID, `srv-…`, from Render |
| Variable | `WSON_STAGING_ENABLED` | `true`, only after hosting approval and readiness checks |
| Secret | `WSON_ANDROID_SIGNING_PASSWORD` | Stable signing password from step B |
| Secret | `RENDER_STAGING_DEPLOY_HOOK` | The deploy-hook URL copied from that staging service's Render settings; treat the whole URL as a secret |
| Optional secret | `WSON_STAGING_MAPS_ANDROID_KEY` | Android Maps key restricted to `com.wson.staging` and its signing certificate |

Do not add database credentials, JWT signing keys or account passwords to `EXPO_PUBLIC_*` variables or APK configuration. The API URL and Android signing certificate are public metadata; private signing material, Render hooks and backend secrets are not.

The Codex integration currently cannot set these GitHub settings for you (HTTP 403). You can enter them directly through the browser; no personal access token or secret value needs to be shared in chat.

## D. Download → install → log in

1. Open GitHub **Actions → WSON standalone staging APK** on `feature/wson-foundation`. Rerun the existing push run once configuration is ready, or use **Run workflow** if available.
2. Wait for the **standalone** job to succeed. Its checks require HTTPS staging readiness, free registration/billing disabled, correct application/version/signature, a non-debuggable manifest, a real bundled JS/Hermes asset and ARM64 native libraries.
3. Download the **wson-staging-arm64-N** artifact from that run. It contains:
   - `wson-staging-arm64.apk`
   - its SHA-256 checksum
   - `wson-staging-build.json`: API origin, commit, version and certificate fingerprint.
4. On your ARM64 Android phone, extract the ZIP, verify its checksum if your file manager supports it, and tap the APK. Permit installation from that specific browser/file manager when Android asks.
5. Open **WSON Staging** and sign in using a test username and the password chosen in the Render shell. **No PC, local server, Expo Go, Metro, USB, adb or VPN is required.** An internet connection is required to reach staging.
6. For future updates, download and install the new staging APK **over** the old one. Do not uninstall first. The package, signing identity and backend remain stable; PostgreSQL/media retain your content regardless of an app reinstall, but reinstalling may clear the local login token and require signing in again.

The old Metro debug client is `com.wson.testing` and is a different app. Do not download **WSON legacy Metro debug APK** expecting standalone behavior. Its workflow is now manual-only. The new staging package can coexist with it.

If GitHub hides **Run workflow** because the file is not on the default branch, rerun an existing feature-branch push run. If no such run exists, edit a comment in `.github/workflows/wson-android-staging.yml` using GitHub's file editor and commit to the feature branch; its push path triggers a run without merging into main.

## E. Admin access anywhere

Open **https://YOUR_ASSIGNED_HOST/admin** in your phone or PC browser. No terminal or local backend is needed after deployment.

There is no default admin identity. When you choose your preferred email:

1. Temporarily set Render's `STAGING_SIGNUP_ENABLED=true`, save and redeploy, then register that email normally in the staging app. Alternatively keep using the six assigned tester accounts until you choose it.
2. In the trusted Render browser shell, grant the existing account explicitly:

```sh
python manage_admin.py --email YOUR_REGISTERED_EMAIL --role admin --reason "Owner-authorized staging administrator"
```

3. Restore `STAGING_SIGNUP_ENABLED=false` and redeploy to close open registration. Existing accounts and data remain intact.
4. Sign in again at `/admin` with that account. Role grants revoke old sessions and write an audit record. Normal test accounts remain unable to access admin APIs.

Same-origin HTTPS serves the panel and API. No credentials are hardcoded and admin tokens are kept in browser memory. Verification is an explicit admin action; a free business/college account is not automatically verified.

## F. Automatic future updates and operational limits

- Frontend/signing changes on the feature branch trigger the standalone APK workflow. The monotonically increasing workflow run number is the Android version code. Re-running the same run preserves its version code; later runs increase it.
- Backend changes trigger tests followed by the **staging-only** Render deploy hook once activation is true. The hook must match the explicitly approved staging service ID. It first matches the live API's staging identity/service ID, requests the exact GitHub commit and waits for that revision's readiness; an accepted hook response alone is not success. Render's uncontrolled auto-deploy is disabled in the Blueprint.
- Deployment and APK workflows use the GitHub **staging** environment and never deploy production or enable billing. For additional human approval of every deploy, configure a required reviewer on the environment; that will also hold APK jobs for review.
- If the API cannot start at all, use the Render dashboard to inspect logs and manually deploy a repair; the automated hook refuses to act without a live staging-identity proof.
- The current configuration is a persistent, single-instance staging setup, not a high-availability SLA. Redeployments can briefly disconnect chat; the app reconciles on reconnect. Monitor provider logs/storage and restore backups when needed.
- Native Maps stays on its clear fallback until a properly restricted key is provided. The build artifact includes its certificate fingerprint for Google restrictions.
- Password-reset email delivery needs separately configured SMTP credentials/provider verification. Background push, durable multiworker chat, performance/accessibility/device acceptance and production release remain separate work. Do not use real student personal data as disposable staging data.

## Validation boundaries

The Render Blueprint is validated locally against Render's official JSON Schema. Disposable container tests exercise TLS PostgreSQL, non-root startup/migrations, signup gating, persistent accounts/tokens/posts/media across API replacement and idempotent personas. Android native prebuild validates package/version/signing/cleartext settings. Unit tests reject local/HTTP/production targets, payment activation, incorrect signing passwords, tampering and missing bundled JS.

Those checks are not a completed live deployment, real APK build against staging, installation on a physical device, verified hosted Actions run or uptime guarantee. These become testable only after the hosting and GitHub prerequisites above are supplied.
