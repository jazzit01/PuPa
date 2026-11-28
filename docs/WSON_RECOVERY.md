# WSON recovery and continuation record

Recovery inspection: 12 November 2026.

## Recovered baseline

- Started on clean local branch `work` at `28e70fe47a878842bb8b2af94d80656015da0e29`.
- Queried the origin's advertised refs and fetched all remote branches.
- `main`: `28e70fe47a878842bb8b2af94d80656015da0e29` (initial README and ignore rules).
- `develop`: `daecb4c162839c721fccb54b3cee70280da2c2d4` (Add project handover guide, 20 April 2026).
- Fast-forwarded `work` to `develop`, preserving its complete committed history. No reset, checkout replacement, deletion, or push was performed.
- No local changes, stashes, or unreachable commits were present before recovery. No additional pull-request head refs were advertised.
- Read `docs/history/PUPA_HANDOVER_GUIDE.md`, `docs/history/PUPA_PROJECT_CONTEXT.md`, and `docs/history/PUPA_USER_JOURNEY_AUDIT.md`. The handover is the latest baseline; the context and audit contain stale descriptions.
- Searched available history and filenames for WSON, specifications, tracking, and admin work. No WSON master specification, implementation tracker, or admin panel implementation was found.

The exact WSON stopping point cannot be established from these materials. The last recoverable committed point is the PuPa handover above. Work committed only in the unavailable machine, or its uncommitted files, cannot be recovered from this checkout. Their contents and extent remain unknown; do not assume they were empty or rebuild a guessed replacement.

## Completed continuation

These changes follow explicit current requirements and confirmed defects in the recovered code, rather than an inferred WSON specification:

- All business categories register directly for free during the introductory period. The legacy plan screen also offers free registration, with no payment claims.
- The server assigns new business accounts `free_tier` and personal accounts no plan, regardless of a submitted plan. Signup cannot select an admin account type or grant verification.
- Badges and verified ranking boosts use the actual verification flag; a free or client-supplied plan is not proof of verification or payment. Existing accounts/plans are not rewritten.
- Replaced incompatible Passlib/bcrypt hashing calls with the installed bcrypt API, preserving existing bcrypt hash verification. Password writes reject inputs outside 8–72 UTF-8 bytes; malformed hashes and oversized login passwords fail safely.
- Inactive accounts cannot log in or authenticate with existing bearer tokens.
- Disabled unauthenticated email-only password resets with a uniform 503 response. The mobile screen explains the temporary limitation. Authenticated password changes still require the old password. Verified recovery delivery is not implemented.
- Added API regression tests using an isolated in-memory SQLite database, including signup/login, password change, inactive accounts, reset abuse, role/plan tampering, password limits, legacy hash compatibility, dates, and verified feed boosts.
- Parsed validated signup birth dates into date objects for database portability.

## Reproduce validation

From the repository root, using Python 3.12:

```sh
python -m venv /workspace/pupa-venv
/workspace/pupa-venv/bin/python -m pip install -r backend/requirements-dev.txt
/workspace/pupa-venv/bin/python -m pytest backend/tests -q
cd frontend
npm ci
npx tsc --noEmit
CI=1 EXPO_NO_TELEMETRY=1 __UNSAFE_EXPO_HOME_DIRECTORY=/tmp/pupa-expo-home npx expo export --platform android --output-dir /tmp/pupa-android-export --max-workers 2
```

The test suite sets test-only environment variables before importing the app and uses dependency overrides. It does not use production credentials or a remote database. PostgreSQL deployment, physical-device interaction, email recovery delivery, and WSON/admin functionality are not established by these tests.

## Validation results

- API regression suite: 17 passed (deprecation warnings remain).
- Frontend TypeScript: passed (`npx tsc --noEmit`).
- Expo Android production bundle export: passed, 2,943 modules. This is a JavaScript/assets export, not an APK or device test. The initial attempt could not create the default Expo user settings directory; rerunning with an isolated writable Expo settings directory succeeded.
- Installed Python dependency consistency: `pip check` passed.
- `git diff --check`: passed.

## Required before WSON continuation

Obtain the WSON master specification and implementation tracking documents, plus the branch/commit/repository or file archive containing any newer work. Reconcile them against this recovered baseline before selecting the next feature. Specifically identify the intended admin roles, permissions, moderation workflows, audit requirements, and existing admin implementation before rebuilding an admin panel. Keep introductory business registration free; no expiry or future billing transition was specified.
