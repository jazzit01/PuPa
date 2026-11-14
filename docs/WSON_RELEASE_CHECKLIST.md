# WSON release checklist

Public deployment and live payments require explicit user approval. No billing or automatic charge path is approved.

- [ ] All required product phases integrated and acceptance tested on Android/iOS.
- [ ] PostgreSQL migrations tested on empty and restored existing database; backup/restore rehearsed.
- [ ] All previously exposed credentials rotated; deployment secrets supplied securely.
- [ ] Recovery mail provider/delivery configured and verified end to end.
- [ ] Privacy/block/report/admin authorization tests pass; independent security review complete.
- [ ] CI passes Python tests, migration checks, mobile typecheck/build, dependency/secret checks.
- [ ] Release HTTPS origins, secure storage, logging, observability, rate limits, and backups configured.
- [ ] Eight-second video policy validated against actual files; private media access tested.
- [ ] Mobile feed/startup/network budgets measured with representative data.
- [ ] Admin bootstrap/role grants reviewed; audit retention defined; no self-granted roles.
- [ ] Introduction remains free; no live billing, automatic charges, or payment-based verification.
- [ ] Explicit public deployment approval received.

- [ ] Review the migration consent queue with private-account owners; do not treat legacy follows as approval.
- [ ] Resolve/review the remaining lower-severity mobile build-tool advisories; preserve the tested SDK/Metro adapter until a reviewed upstream upgrade replaces it.
- [ ] Configure native application identifiers and appropriately restricted map-provider keys; verify on actual Android/iOS devices.
- [ ] Approve a retention/erasure process for deactivated accounts and removed content; retained records are not permanent-erasure claims.

## Private testing continuation

- Separate PostgreSQL test database and labeled student/business/college personas are available through `deployment/test_environment.py`; no persistent admin identity is invented. Follow [private test instructions](../deployment/TESTING.md).
- Test credentials use environment injection or an explicitly documented owner-only local fallback; managed secret persistence remains unconfigured.
- Android test build must be an actual APK, installed with a reachable private test backend/Metro; a Hermes export is insufficient. Record native build and device results separately.
- Native Google Maps key/restrictions and physical phone journeys remain required before claiming the map/device experience works.
- Daily engagement metrics begin at instrumentation; do not present unknown legacy retention or suppressed small cohorts as zero.

- [ ] Android APK: blocked by managed-network HTTP 403 on official `repo.reactnative.dev` React Native/Hermes AAR redirects. Network-domain addition is saved in the environment draft but not activated/published. No installable artifact or device pass is claimed. Resume the cached native build after access is applied, or verify the GitHub APK workflow succeeds and inspect its artifact before distributing it.

## Cloud-only staging supersedes local debug testing

Use `deployment/STAGING.md` for the current activation/release-to-testers process. The older Metro/USB workflow is not a standalone deliverable.

- [x] Render Free + Neon Free Blueprint and standalone Android pipeline prepared; database-backed media and stable signer preserve tester state across updates.
- [x] Official Blueprint schema, unit/integration safety checks and native Android prebuild validation run locally.
- [ ] Connect the owner’s existing Render/Neon Free accounts and supply the separate staging database URL securely; no paid resources are required or authorized.
- [ ] Configure GitHub staging branch protections/secrets/variables through an authorized owner; current integration's writes are forbidden.
- [ ] Enroll stable encrypted signing identity, verify real HTTPS staging readiness, explicitly initialize six personas, and set WSON_STAGING_ENABLED only after approval.
- [ ] Observe successful hosted standalone APK build; verify artifact/signature/bundle and install/update on an actual ARM64 phone without Metro/USB.
- [ ] Prove persistent accounts/content/media, admin authorization, backup restoration, cold startup/chat reconnect and stable HTTPS access in the actual provider environment.

## Free-tier testing update

The owner rejected paid staging. Current activation uses only `render.staging.yaml` (Free web service) and the owner's Neon Free project. There is no managed Render PostgreSQL or persistent disk. Historical paid-hosting checkpoints in the tracker are superseded, not current requirements.

- [x] Bounded private BYTEA media storage, quota rejection, video ranges, ephemeral-file cleanup and current privacy rules implemented.
- [x] App/admin/CI use bounded GET wake-up retries; startup failures preserve saved tokens and offer retry, without replaying mutations or adding anti-sleep jobs.
- [ ] Supply the real Neon/Render bindings and complete browser-only Actions account initialization plus audited Neon SQL Editor admin selection.
- [ ] Test real free-tier cold starts, quotas and a standalone APK on the actual phone; do not claim always-on uptime or unlimited media capacity.

## Android redesign acceptance

- [x] Shared light/dark theme, text-first layouts, non-cropping post picker/previews and narrow browser interactions validated.
- [x] Existing API/backend/notification privacy and read-state regressions pass; no schema migration required.
- [ ] Install the next standalone staging APK and test Android IME/insets, TalkBack/font scaling, media permissions/playback, native maps, system appearance and background/reconnect behavior.
- [ ] Review screenshot fixtures/CI artifacts and physical-device findings before launch approval. See `WSON_UI_REDESIGN.md`; browser screenshots are not phone acceptance.
