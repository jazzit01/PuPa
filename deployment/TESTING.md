# Private WSON testing (legacy local workflow)

For the current **cloud-only standalone APK and persistent hosting** setup, use [STAGING.md](STAGING.md). The instructions below intentionally describe the older Metro/USB development client.

This workflow creates test infrastructure only. It does not deploy publicly, recover old accounts, configure email delivery, or enable payments. Test data must never be copied into production. The original database remains unverified; the owner requested a fresh start.

## Fresh PostgreSQL and API

Prerequisites: Docker, Python 3.12 virtual environment with `backend/requirements-dev.txt`, and FFmpeg/ffprobe. Run from the repository root, using your virtual environment's Python:

```sh
python deployment/test_environment.py setup
python deployment/test_environment.py api
```

The database is named `wson_test`, binds a random port on `127.0.0.1`, and persists in Docker volume `wson-development-test-data`. Media and owner-only runtime secrets reside in `.wson-test` beside the repository (not inside Git). `setup` preserves existing test accounts and runs additive migrations; it does not reset or delete data.

Prefer injecting `WSON_TEST_DB_PASSWORD`, `WSON_TEST_SECRET_KEY`, and `WSON_TEST_PASSWORD` through your platform's secure runtime environment **before the first setup**. No managed-secret values are configured automatically. If omitted, setup generates random local development secrets in a directory with mode 0700/file 0600, outside Git. This fallback is local test storage, not a managed secret service. Never publish or paste that file. Do not reuse its credentials in production. Changing supplied variables later does not rotate an existing database/account password automatically.

The test personas are:

| Username | Reserved test email | Type/category |
| --- | --- | --- |
| `test_student` | `test_student@example.invalid` | Student |
| `test_cafe` | `test_cafe@example.invalid` | Café/restaurant |
| `test_shop` | `test_shop@example.invalid` | Shop/store |
| `test_college` | `test_college@example.invalid` | College |
| `test_coaching` | `test_coaching@example.invalid` | Coaching centre |
| `test_business` | `test_business@example.invalid` | Other business |

These are newly created synthetic accounts, not recovered PuPa users. They start unverified with no posts, followers or fake popularity. Their generated test password is private; set your own per-account password without displaying the generated one:

```sh
python deployment/test_environment.py exec -- python backend/reset_password.py
```

The command prompts for username, audit reason and a new password twice with hidden input. Password changes revoke prior sessions. Reserved test emails cannot receive mail. For a real registered email, the implemented recovery flow requires securely configured SMTP and a verified end-to-end delivery test; until then recovery returns a generic unavailable response.

## Admin access and your later email

On the machine running the API, open **http://127.0.0.1:8000/admin**. The HTML shell is served publicly on that local origin, but all admin data/actions require an authenticated server-enforced staff role. There is no default admin account or password.

1. Register your preferred real email through normal signup when you choose it. Registration remains free; choosing business/college does not grant verification or staff access.
2. From the trusted server terminal, grant that existing account the role:

```sh
python deployment/test_environment.py exec -- python backend/manage_admin.py --email YOUR_REGISTERED_EMAIL --role admin --reason "Owner-authorized initial administrator"
```

3. Sign in again at `/admin` with your registered username/email and password. Granting the role revokes old sessions and writes an audit record. A missing/invalid account fails; the CLI does not create or guess one. Revoke later with `--role user` and a reason.

For a backend you run directly, use `python backend/manage_admin.py ...` with that backend's securely configured environment. Never point the test wrapper at production.

Your PC/phone's `127.0.0.1` is **not this cloud machine**. To test from your PC, run this checkout/backend locally or use an approved authenticated private tunnel to the cloud loopback API. No public preview/tunnel has been provisioned here. For a private SSH host you control, `ssh -N -L 8000:127.0.0.1:8000 YOUR_APPROVED_DEV_HOST` forwards the API to your PC; this cloud session does not automatically provide such SSH access. Do not expose PostgreSQL or publish an unauthenticated admin proxy.

## Android debug APK

The separate test application ID is `com.wson.testing`; no production/store identity has been chosen. Install JDK 17 and Android SDK platform 36, build-tools 36.0.0, NDK 27.1.12297006 and CMake 3.22.1. Keep package signatures, TLS verification and checksums enabled. Configure `JAVA_HOME`, `ANDROID_HOME`, and optionally `GRADLE_USER_HOME` in writable user directories.

```sh
cd frontend
npm ci
npm run android:apk
```

The build script prebuilds the ignored Android project and produces `artifacts/wson-test-arm64.apk` plus its SHA-256 file at the repository root. It builds an ARM64 **debug client requiring Metro**; it is not a standalone production/store release and has no signing/release credentials. A JavaScript export alone does not satisfy this build. Check the tracker for the actual recorded build result; do not assume the command succeeded merely because these instructions exist.

To test with your Android phone connected to your PC by USB:

1. Enable Developer options/USB debugging and trust only your own PC. Install trusted Android platform-tools.
2. Make the API reachable privately on that PC's `127.0.0.1:8000` (local backend or the private forwarding described above).
3. Run Metro from this same checkout on your PC:

```sh
cd frontend
EXPO_PUBLIC_API_URL=http://127.0.0.1:8000 npx expo start --host localhost --port 8081
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8081 tcp:8081
adb install -r ../artifacts/wson-test-arm64.apk
adb shell monkey -p com.wson.testing 1
```

On PowerShell, set `$env:EXPO_PUBLIC_API_URL='http://127.0.0.1:8000'` before `npx expo start ...`. The APK uses its debug Metro connection; start the development menu and choose `localhost:8081` if necessary. USB reverse makes phone loopback reach your PC, not the cloud directly. A standalone distributed test release would instead need an approved private HTTPS backend and reviewed signing/build configuration. Release bundles continue to reject HTTP.

Native maps need an approved Google Maps Android API key restricted to the test package and signing certificate. Supply `GOOGLE_MAPS_ANDROID_API_KEY` to prebuild before `npm run android:apk`; it is embedded in the app and must be restricted at Google. Without a key, the app shows a clear map fallback and disables location pin selection instead of creating a native map that may crash. No key has been supplied; do not claim map tiles work on a device without testing them. Browser discovery shows the real hotspot list with a clear native-map fallback; browser post creation cannot select map coordinates.

## Acceptance journeys

- Student: sign in/reset a private test password; choose college/interests or skip; visit Home, For You/Following, Explore, Create, Hotspot, Profile, Inbox, Activity and Safety. Verify empty/loading/retry states, first text/image post, ≤15-second video, reactions/comments/Shoutouts, saves and sharing.
- Community: create a clearly labeled test discussion/project/event/opportunity; open/reply/save/filter saved; close/remove it. Confirm expiry, dates, authors, report and owner controls; no invented trending/activity.
- Privacy: private-account follow request, owner acceptance/rejection, block/unblock, hidden/deleted content and media access. A saved entry is not permission to read it after access is revoked.
- Organizations: use each partner persona, edit optional address/contact/category details, publish an offer, search the profile and open its offers. Free registration must never grant verification or create a charge. College personas use partner category College.
- Admin: after your explicit role grant, verify an organization, manage real catalogs, review reports/media, moderate content with reasons, inspect audit and aggregate metrics. Ordinary accounts must receive 403. Draft plans never enroll or charge accounts.
- Connectivity/device: offline/retry, foreground/resume chat reconciliation, expired sessions, Android permissions, video playback, maps, keyboard/forms, accessibility and scrolling. Browser checks do not certify native behavior.

Current known limits: no configured SMTP/push service, durable multiworker chat fanout, production object storage, completed native device acceptance, performance/load certification, or reviewed production retention/erasure operations. Analytics start at instrumentation, use UTC user-days rather than click counts, and suppress retention cohorts under five; notification read metrics do not prove delivery or click-through attribution.

A GitHub workflow, **WSON Android test APK**, also builds the separate debug APK and uploads a seven-day `wson-test-arm64-debug` artifact on feature-branch frontend changes or manual dispatch. Download it only after that job actually succeeds. Hosted workflow results are not verified by the local build/tests.

Recorded cloud build blocker: the official Maven Central React Native/Hermes debug AAR URLs redirect to `repo.reactnative.dev`, which this environment currently denies with HTTP 403. The required domain is saved in the environment draft, not applied/published. No APK has been produced in this run. After approved network access is active, rerun `npm run android:apk`; do not bypass the policy or claim an artifact exists before verifying the output.
