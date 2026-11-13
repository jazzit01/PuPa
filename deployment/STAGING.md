# WSON free cloud testing: Render Free + Neon Free

This is the current setup. It supersedes the earlier paid Render proposal, which the owner rejected. **No paid Render database, persistent disk, always-on plan or production deployment is required or authorized.** The standalone Android pipeline, approved artwork and stable encrypted signing stay intact.

After one-time browser setup: **download APK → install → log in → test anywhere**. No PC development environment, Metro, Expo Go, USB, local server or Render paid shell is needed.

## What the free tiers can and cannot do

- **Render Free:** runs FastAPI and `/admin` with managed HTTPS. It sleeps after about 15 minutes without inbound activity. Waking can take roughly a minute or longer. It is not always-on hosting. Workspace free-instance hours, bandwidth/build quotas and provider availability still apply; check the dashboard's current limits. No cron, external keep-alive service or sleep-prevention trick is configured.
- **Neon Free:** separate PostgreSQL staging database persists accounts, posts, chat, audit logs and bounded test media across Render sleep/redeploys and APK updates. Neon can also scale its compute to zero; the first request may wait for it to resume. Its free compute/storage/transfer quotas still apply. Do not upgrade the plan automatically.
- **Photo/video storage:** validated JPEGs and transcoded ≤8-second videos are stored privately in PostgreSQL `media_blobs` (BYTEA), not on Render's ephemeral disk. Shared media capacity is **100 MiB maximum across all testers**, optionally lowered with `MEDIA_DATABASE_LIMIT_MB` (1–100). Encoded assets are limited to 20 MiB each; existing input/duration/resolution/rate limits remain. Staging transcodes one video at a time to reduce memory pressure on the Free instance. This is deliberately small prototype storage, not a production media service.
- Uploads stop with **HTTP 507** when the app's media budget is full; login/text features continue. The admin metrics show stored-media bytes and budget. Nothing is deleted automatically. Database row/index/TOAST/history overhead and non-media data also consume Neon's quota: the 100 MiB cap does not guarantee that all provider quotas remain below their free limits. Downloads consume database/network transfer. Review the Neon dashboard and ask for an explicit safe cleanup when needed.
- Render `/tmp` is used only for bounded validation/transcoding and a regenerated default avatar. Uploaded bytes are committed to PostgreSQL before success and the temporary file is removed. Authenticated reads reapply privacy/block/moderation rules and support video byte ranges. There is no public bucket or anonymous upload access.

GitHub hosted-runner minutes and artifact-storage quotas also apply. APK artifacts are retained for three days to reduce storage usage; download promptly or rerun a build later. No paid runner is configured.

Free projects can be paused or become unavailable at quota limits. Choose **Free** plans in both dashboards and review provider billing controls; the app never upgrades plans or enables charges. This is not an uptime/SLA or unlimited-storage promise.

Official references: [Render Free](https://render.com/docs/free), [Neon plans](https://neon.com/docs/introduction/plans), [Neon TLS](https://neon.com/docs/connect/connect-securely).

## 1. Prepare your Neon database in the browser

1. In your existing Neon account, create a **separate Free staging project/branch**, keeping production separate.
2. Create/select the database **`wson_staging`** with Neon's database controls. The startup/operator tools refuse other database names. Do not point this at an existing production database.
3. Open **Connect**, select `wson_staging`, and turn **connection pooling OFF**. Copy the direct PostgreSQL connection URL privately. Session advisory locks for serialized migrations/media quota need a direct connection, not a transaction-pooler endpoint.
4. Keep the supplied TLS/channel-binding options. For `*.neon.tech`, the application requires `sslmode=verify-full` with system CA trust. It does not disable certificate or hostname validation.

Never paste the URL/password into chat, committed YAML, GitHub variables or the APK. You will put it in Render's and GitHub's secret fields below. Prefer a role scoped to this staging database and keep its password stable across app updates.

## 2. Create the Render Free API

1. In Render, connect `jazzit01/PuPa`. Choose **New → Blueprint**, branch **feature/wson-foundation**, path **render.staging.yaml**.
2. Review that it creates **one Free web service only**. There is no `databases` resource, paid plan or disk. Do not apply the rejected paid proposal from an older commit.
3. Enter your direct Neon `wson_staging` connection URL into the prompted secret **DATABASE_URL**. Keep the generated **SECRET_KEY** stable; it signs sessions. Both remain server-side secrets.
4. Apply the Free configuration. Render provides the API's HTTPS hostname. Startup performs additive migrations under a PostgreSQL advisory lock, with bounded connection retries, then starts one non-root API worker on Render's assigned port. It never seeds, resets, downgrades or stamps existing data.
5. Open `https://YOUR_ASSIGNED_HOST/health/ready`. Allow time for Render and Neon to wake. It should report `status: ready`, `environment: staging` and the commit revision.

Default settings are `MEDIA_STORAGE=database`, `MEDIA_DATABASE_LIMIT_MB=100`, `UPLOAD_DIR=/tmp/wson/uploads`, `STAGING_SIGNUP_ENABLED=false`. Do not change storage to local: ephemeral Render files would disappear. No disk needs to be attached.

If you already created a service from the paid proposal, do not delete its data blindly. Review/export any existing database/media first, then explicitly switch the service to Free and supply Neon credentials. These changes do not automatically copy data from an old provider or Codex-local database. No existing deployment has been modified by this repository commit.

## 3. Configure GitHub secrets/variables

GitHub **Settings → Environments → staging**. Restrict deployment branches to **feature/wson-foundation**. If Actions already created the environment, edit it rather than replacing it. The current Codex integration cannot administer environments/secrets (HTTP 403); enter values directly through GitHub's browser UI.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `WSON_STAGING_API_URL` | Actual Render HTTPS origin, no path/query |
| Variable | `WSON_STAGING_RENDER_SERVICE_ID` | The approved staging `srv-…` ID from Render |
| Variable | `WSON_STAGING_ENABLED` | `true` after the Free API is configured and ready |
| Secret | `WSON_STAGING_DATABASE_URL` | Same direct Neon `wson_staging` URL, used only by the explicit account-initialization workflow |
| Secret | `WSON_STAGING_TEST_PASSWORD` | Password-manager-generated initial tester password, 16–72 UTF-8 bytes; keep a private copy |
| Secret | `WSON_ANDROID_SIGNING_PASSWORD` | Existing stable signing password, or a new random ≥32-character value only if signing was never initialized |
| Secret | `RENDER_STAGING_DEPLOY_HOOK` | Deploy-hook URL of this Free staging service, copied privately from Render settings |
| Optional secret | `WSON_STAGING_MAPS_ANDROID_KEY` | Android Maps key restricted to staging package/certificate; maps otherwise use a clear fallback |

Do not copy Render's JWT `SECRET_KEY` into GitHub or the APK; account initialization uses a temporary import context and issues no tokens. Do not expose database credentials in `EXPO_PUBLIC_*` values.

## 4. Initialize accounts without Render shell access

Render Free does not offer the paid browser shell. Instead:

1. Open GitHub **Actions → WSON initialize free staging test accounts** for the feature branch.
2. Rerun its initial push run after setting the database URL, tester password and staging URL above, or use **Run workflow** if shown.
3. It connects directly to Neon over verified TLS, refuses any database except `wson_staging`, and creates these assigned non-admin, unverified accounts:

`test_student`, `test_cafe`, `test_shop`, `test_college`, `test_coaching`, `test_business`.

Log in with one of those usernames and the private password you chose. No default password is committed or shown in logs. Reseeding preserves existing accounts/passwords/content/roles. Account initialization is never run during an API restart, deployment or APK update.

Reserved `example.invalid` tester emails cannot receive recovery mail. Use a password manager; changing the initialization secret does not silently reset existing accounts. An intentional password-reset operation needs a separate explicit operator action, not data deletion/reseeding.

## 5. Preserve/enroll Android signing

If `deployment/android/wson-staging-signing.json` is already committed and its matching GitHub secret exists, **keep both unchanged**. Do not regenerate them when switching hosting providers.

For first enrollment only, follow [android/README.md](android/README.md): set the signing secret, rerun **WSON initialize staging signing (once)**, download/extract its encrypted JSON artifact, then upload that JSON through GitHub's file browser to `deployment/android/` on the feature branch. Only encrypted material is exported; raw keystore files are deleted. No local terminal is needed.

The app remains **com.wson.staging**, with its stable certificate and increasing version code. Changing hosting does not require uninstalling the app or losing database data. The approved WSON icon and splash configuration remain unchanged.

## 6. Download, install, test

1. Open **Actions → WSON standalone staging APK** on the feature branch. Rerun its initial push run after configuration/signing enrollment, or use **Run workflow** if available.
2. The workflow wakes free hosting with bounded GET probes, checks staging identity/free registration, builds release-mode bundled JavaScript/Hermes, and verifies the signature/package/version/non-debuggable manifest/JS bundle before exporting.
3. Download **wson-staging-arm64-N**, extract the ZIP, and open `wson-staging-arm64.apk` on an ARM64 Android phone. Permit installation from your chosen browser/file manager when Android asks. The artifact also contains a checksum and build/API metadata.
4. Open **WSON Staging**, wait for the free server to wake, and log in. **No PC, Metro, Expo Go, USB, adb or locally running server is required.**
5. Install later staging APKs over the existing app. Keep the package/signing identity and Neon database stable. If reinstallation clears the local token, sign in again; server-side account/content data remains in Neon.

On startup, the app shows a waking message, waits up to about three minutes, and offers **Retry connection** if the free host is unavailable. It keeps saved credentials on transient failures. Subsequent API requests share a bounded readiness probe; it never automatically replays a login/post/upload mutation. There are no background keep-alive timers added to defeat provider sleeping. Existing foreground chat/notification traffic consumes free usage while testing.

GitHub may hide **Run workflow** for files not on the default branch. Rerun an existing push run instead. If none exists, edit a comment in the relevant workflow through GitHub's file editor and commit to the feature branch to trigger its configured push event. Do not merge application changes into main just to get a button.

The older **WSON legacy Metro debug APK** is a separate manual-only development client; it is not this standalone app.

## 7. Admin panel, browser only

Open **https://YOUR_ASSIGNED_HOST/admin**. The first browser load can show Render's own wake-up page; wait for it. The admin app also performs bounded readiness checks before API calls.

There is no default admin. To promote an explicitly chosen existing staging account without a paid shell:

1. Open Neon's **SQL Editor**, selecting the staging project/branch/database `wson_staging`.
2. Open [neon_grant_staging_admin.sql](neon_grant_staging_admin.sql) in GitHub, copy it into the editor, and replace **YOUR_REGISTERED_USERNAME** with your selected existing account username. You may choose an assigned tester account or register your preferred real-email account first.
3. Review and run that transaction. It refuses another database/missing/inactive account, grants the role, revokes old sessions and writes an audit record. It never displays or changes a password.
4. Sign in again at `/admin` with that account. This is a trusted database-owner action, not a public role-grant API.

For your later preferred email, temporarily enable `STAGING_SIGNUP_ENABLED=true` in Render, redeploy, register normally in the app, then restore it to false. Promotion remains an explicit separate action. No administrator email has been invented.

## Automatic updates and limits

Frontend changes/signing enrollment trigger standalone APK builds. Backend changes run PostgreSQL tests, wake the existing staging service, verify service identity, request a specific commit through its secret hook and wait for that revision's readiness. If the API cannot start at all, inspect Render's browser logs and use its manual deploy controls for a repair.

Accounts, messages, posts, test media and audits are in Neon; migrations are additive. No database reset, paid upgrade, charge, production deployment or signing rotation is tied to APK updates.

The app media cap is not a provider billing control. Watch both dashboards' storage/compute/transfer quotas, keep plans Free, and close testing sessions when finished. Free-tier sleep, maintenance, quota pauses, brief redeploy interruptions and lack of an uptime guarantee are expected. This is for limited testing, not production or a campus-wide launch.

No live Render/Neon staging, actual standalone APK against it, phone installation or provider uptime is verified until you supply the real secret bindings and complete setup. Repository tests/prebuild/container checks do not substitute for those acceptance tests.
