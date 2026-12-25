# WSON implementation tracker

Status vocabulary: **verified** = implemented with recorded checks; **partial** = existing or implemented but incomplete validation/integration; **planned** = no completion claim.

## Verified starting point

- Remote baseline: `develop` at `daecb4c`.
- Branch: `feature/wson-foundation`, created from that remote baseline.
- Preserved recovery fixes: `8f437ee` (cherry-pick of `9b603ac`). Free introductory registration, bcrypt compatibility, inactive-account rejection, email-only reset disabled, no plan-based verification.
- Baseline verification: 17 API tests, TypeScript, and Android asset/JavaScript export passed. Device and PostgreSQL behavior not covered by that baseline.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Specifications, migration foundation, secure identity/recovery, privacy, upload controls, RBAC/admin/auditing, tests/CI/deployment | Implemented/tested core; real transport, credential and release gates remain open |
| 2 | Follow requests, blocking/reporting, following feed and onboarding, integrated mobile safety flows | Implemented; API/typecheck/export verified; device validation pending |
| 3 | Reliable messaging and notification synchronization, secure mobile token storage and networking | Implemented core; unit/API/socket checks passed; push/multi-worker delivery pending |
| 4 | Eight-second video validation/playback, richer reactions, search completeness and mobile performance | Implemented core; API/build tests passed; device/performance acceptance pending |
| 5 | College/community discussions, reviews, projects/collaboration, events/services/opportunities, business offers | Basic end-to-end implementation; API/typecheck/export verified; native UX acceptance pending |
| 6 | Admin catalogs/configuration/subscription planning, operational readiness and release hardening | Admin implemented and Chromium-tested; operational/release gates remain open |

The existing feed, posts, profiles, discovery, map, chat, and notifications are inherited functionality, not newly verified WSON completion. Each phase must record actual changes and test outcomes below. Introductory student/business/college access stays free; billing remains inactive.

## Execution record

- Recovered all commits advertised by the repository. The old unavailable workspace has no recoverable local files here. See `WSON_RECOVERY.md` for original evidence. The master spec is now saved in `WSON_PRODUCT_SPEC.md`; the previous specification blocker is resolved.

### Foundation checkpoint

Implemented:

- Frozen Alembic legacy baseline (`0001`) and additive security migration (`0002`); no automatic schema mutation during app startup.
- Immutable numeric token subjects, required token claims/type, database session versions, password/logout/suspension revocation; PyJWT replaces the legacy JOSE dependency.
- Random 256-bit, SHA-256-digested, 15-minute, single-use recovery codes; conditional atomic consumption and password update; generic responses and database-backed IP/address limits. SMTP STARTTLS adapter and integrated mobile request/code/reset screen. No real SMTP provider is configured or delivery-verified in this workspace.
- Shared post privacy checks for feed, details, interactions, repost originals, saved/topic/discovery/profile paths. Hidden colleges excluded from nested public payloads; explicit response projection prevents leaking ORM user credentials in untyped feed routes. Public-only aggregated hotspots require three distinct authors and round coordinates.
- Authenticated bounded image uploads, decoded/re-encoded JPEG output, metadata stripping, ownership validation, protected media reads and authenticated mobile image component.
- Server APIs for blocks, private follow requests/approval, and reporting. Mobile safety controls and chat/notification blocking coverage are next, so cross-feature privacy is not yet marked complete.
- Web admin shell and DB-enforced user/moderator/admin roles: paginated users, suspension, verification, reports, text moderation/hide/restore, basic count analytics, and audit history. Transactional reasoned mutation audits and audited private-text review. Operator-only role bootstrap/revocation. No public role-grant API, default admin, billing, or plan-derived verification. College/category/configuration/subscription management remains planned.
- Native tokens moved to Expo SecureStore; browser tokens are memory-only. HTTPS API configuration required for release builds; no hardcoded LAN API host. Existing legacy tokens require re-login.
- Safe maintenance scripts, non-destructive opt-in demo seed, explicit migration/credential rotation guidance, non-root API Dockerfile, local-only development Compose, and CI workflow.

Validation evidence:

- Baseline plus new API/migration suite: **30 passed against PostgreSQL 16**, using isolated per-test schemas. SQLite API suite: 29 passed; standalone migration test passed after the portable-boolean fix.
- PostgreSQL `alembic upgrade head` and `alembic check`: passed. SQLite migration test preserves a legacy user across upgrade/repeat/downgrade/upgrade and checks metadata drift.
- Real Chromium admin flow passed: staff rejection, admin login, business verification, XSS-safe hostile-text review, hide/resolve, audit and signout. Screenshot is a local test artifact, not a public preview.
- Frontend `npx tsc --noEmit`: passed. Android JavaScript/assets export: passed (2,947 modules), not an APK or physical-device test.
- API Docker image built with verified CA trust. Started locally with PostgreSQL as non-root; `/health/ready` and `/health/live` returned success.
- CI definition added; hosted CI outcome is not yet claimed. No public deployment or payment activation occurred.

### Social safety and reliable messaging checkpoint

- Added cursor-bounded For You (ranked within each recent page) and chronological following feeds; mobile timeline uses a virtualized FlatList and explicit pagination. No measured device performance budget is claimed yet.
- Added persisted topic/college onboarding with optional skip, integrated into authenticated app navigation.
- Mobile safety screen submits real reports, blocks/unblocks accounts, and approves/declines private follow requests. All active feed/detail report actions now open that screen instead of showing false success alerts. Follow buttons represent pending requests and allow cancellation. The unused legacy profile now reuses the integrated screen.
- Blocking/suspension now applies to inbox, unread counts, conversations, message mutations, notifications, search, and follows; message-circle restrictions cannot be bypassed by following the recipient. Profile post projections now include actual counts and safe original-post data.
- Added migration `0003`: sender-scoped message request IDs prevent duplicate sends/retries. Replies are checked against the same conversation and visible history.
- Fixed the mobile event merge bug that replaced history with one message. Added confirmation deduplication, snapshot reconciliation, bounded older-history loading, read receipts, correct per-recipient reaction events (including clearing), and UTC message timestamps.
- Socket tokens travel in the first frame, not URLs. Session validity is rechecked on incoming frames and event delivery. Foreground polling still reconciles while sockets are live, since socket fanout remains process-local.
- Stabilized unread refresh callbacks (avoids connection churn), fetches independent badges concurrently, and suppresses background polling. Release push/background delivery remains planned.
- Signup normalizes/validates emails and handles, protects against case-variant identity reuse, and validates birth dates. Password recovery transport remains unconfigured; no successful real email delivery is claimed.
- Account removal is explicitly deactivation with retained records, not a false permanent-erasure promise. A reviewed erasure/retention process remains a release task.

Validation: **37 PostgreSQL-backed API/migration tests passed**, including live WebSocket read/reaction/revocation tests. SQLite suite passed 36 tests before the final signup-validation test was added; that additional test passed in the PostgreSQL run. **Six Node chat-sync tests passed**. Frontend typecheck and Android export (2,950 modules) passed. Chromium admin smoke and PostgreSQL migration/drift checks passed again. Hosted GitHub Actions status could not be read: `api.github.com` returned Forbidden; no hosted-CI success is claimed.

Next: authenticated eight-second video upload/playback; community/college/opportunity/business-offer integration and admin catalogs/configuration. Device smoke tests, real mail delivery, credential rotation, multi-worker fanout/push, and release approval remain open.

### Short-video checkpoint

- Migration `0004` adds video references and stored encoded duration. Authenticated video uploads accept bounded MP4/MOV media, inspect actual streams/duration/resolution, reject inputs beyond eight seconds/1080p, and transcode to metadata-free H.264/AAC MP4 with an output duration below eight seconds. FFmpeg input network protocols and external data references are disabled; processing has timeouts and a two-thread limit.
- Protected video reads support HTTP range playback and the same block/private/suspension rules as images. Media references enforce owner and media kind; videos cannot be used as avatars/images.
- Upload authentication now precedes multipart parsing. A global request-body limit covers chunked uploads as well as bounded per-file reads and per-account upload rates.
- Mobile composer selects, previews and uploads clips; feeds, details, profile grids and Shoutouts render protected short videos on explicit play rather than autoplay. Expo Video is registered in native configuration.
- FFmpeg is included in container/CI prerequisites. Thumbnail generation, native-device codec/accessibility testing, background upload and durable object storage remain follow-ups.

Validation: **44 PostgreSQL-backed API/migration tests passed**, including actual FFmpeg transcoding, eight-second boundary/over-limit rejection, range playback authorization, ownership/privacy, fake media, anonymous parsing rejection and chunked body limits. Frontend typecheck and Android export (2,959 modules) passed. PostgreSQL upgrade and metadata-drift checks passed. Physical-device playback is unverified.

### Community/admin backend checkpoint

- Migration `0005` adds canonical college/category/place catalogs, typed campus/local records, discussion replies, platform configuration, and draft future plan definitions. Catalogs start empty: trusted admins populate real records rather than shipping invented campus data. Legacy profile college strings remain intact; new community references use catalog IDs.
- API supports discussions, one active review per author/college (database-enforced), projects, collaborations, scheduled events, services, opportunities, and business/college offers. Includes paginated discovery, owner editing/closing/removal, replies, rating/date/link validation, private-account/block/suspension policy, and entry reporting/moderation. Offers require a partner account but do not require payment or self-grant verification.
- Explore API adds administered colleges, places and opportunities. Fixed an uncovered inherited discovery-overview call and hidden-college search inference; nested feed relevance no longer discloses a hidden college through a `same_college` flag.
- Web admin now manages/archives catalogs, reviews media through audited protected endpoints, moderates community entries, updates a public banner/community-publishing control, and creates/edits draft or archived subscription definitions. There is no active subscription state, enrollment, payment endpoint, automatic charge or billing toggle. Registration remains free regardless of configuration/plan records.
- Reports have account rate limits and reuse an existing open report instead of creating duplicates.
- Updated six Python runtime pins in response to actual dependency advisories. Runtime `pip-audit -r backend/requirements.txt` now reports **no known vulnerabilities**; added the runtime advisory check to CI. This does not prove absence of vulnerabilities or address historical credential exposure.

Validation: **56 PostgreSQL-backed tests passed** with the updated runtime packages. PostgreSQL migration/drift check passed after replacing generated SQLite integer boolean defaults with portable SQL expressions. Extended Chromium checks passed for staff authorization, verification, hostile text, media review, moderation, catalogs, configuration, draft plans, audit history and signout. Mobile community integration is under validation and not claimed complete at this backend checkpoint: npm remediation exposed a mixed Expo SDK dependency tree, caught by the Android/Hermes export check. The lockfile is being repaired to keep SDK 54 uniform before the next mobile commit.

### Mobile community integration checkpoint

- Added campus/local list, filter/search, typed publishing/editing forms, native date/time pickers, college/category/place choices, ratings, external-link confirmation, detail/reply threads, author messaging, report/close/remove actions, and pagination. Explore links to college communities, places and opportunity detail results.
- Fixed the dependency tree exposed by security remediation: Expo is pinned uniformly to SDK 54.0.38; native safe-area/SVG versions match its bundled metadata; `expo-constants` is now declared directly instead of depending on accidental transitive hoisting.
- Kept the fixed `image-size` 2 parser and added a small reviewed, version-guarded install adapter for Metro 0.83.3 to supply image bytes instead of its obsolete filename API. `tools/metro-image-size-compat.cjs` is repeatable and fails if upstream source/version changes; no downloaded integrity checks are disabled. Added real Metro asset-processing tests. This avoids retaining the vulnerable image parser or silently upgrading the mobile SDK major.
- Frontend dependency audit is now **0 critical / 0 high / 11 moderate / 1 low**; lower-severity build-tool advisories remain a release review item. CI gates high/critical findings. Backend runtime audit remains clean from the previous checkpoint.

Validation: frontend TypeScript passed; **eight Node tests passed** (chat synchronization and actual Metro asset processing/repeatable adapter); uniform Expo dependency-tree check passed; bundled native-version metadata check reported up to date (offline metadata check, not an online compatibility certification); Android/Hermes export passed with 2,969 modules. Native device interactions and actual email delivery are still unverified. The earlier failed mixed-SDK/Hermes and image-parser exports were diagnosed and superseded by this passing build.


### Final core integration and consent checkpoint

Implemented:

- Migration `0006`: six typed post reactions, legacy praise compatibility, per-type/own-reaction responses, and reference-safe post/comment removal. Mobile feeds/details have a reaction picker; the home timeline updates the changed row without discarding loaded pages. Removed originals also hide their Shoutouts; moderators cannot restore user-deleted records. Deleted comment parents do not break surviving replies or foreign keys.
- Business profile details/address persist, display with privacy enforcement, and can be cleared. Business profiles link to their own offers. Admin college/category catalogs now feed signup, onboarding and profile pickers, with legacy/free-form fallback and a short public-data cache. College accounts retain the existing partner/category representation; role and verification remain separate.
- Dynamic topic following supports valid custom hashtags and exact topic matching. Coordinate limits reject invalid map data. Profile/owner controls use immutable IDs, and identity uniqueness checks include blocked accounts. Blocked comment authors cannot be targeted through direct comment IDs; blocked accounts can still be reported.
- Migration `0007`: explicit private-access consent. A follow edge is not proof of approval. All legacy edges are preserved; private-account edges are queued for review with no automatic grant. Public-to-private changes queue existing unapproved followers. Only owner acceptance grants private access, and accepted-edge rules apply to content, profiles, counts/follow lists, discovery and messaging-circle checks. This supersedes any earlier wording suggesting legacy private follows were approved.
- Foreground-aware chat reconnect/reconciliation, deferred cold-screen module initialization, generic error logging that does not dump Axios credentials/content, two-slot bounded video processing, and hardened local container resource/storage controls. These changes do not substitute for measured native startup/scroll/load testing.
- README now points to the WSON specification, architecture, security/release checklists and reproducible development instructions. No shared branch was reset or history rewritten; main/develop are untouched.

Final validation record:

- **66 API/migration tests passed**, no skips, with PostgreSQL enabled. Both SQLite and PostgreSQL frozen-migration cases preserve legacy users/follow edges through upgrade/repeat/downgrade/upgrade and verify the new private-consent queue. Deprecation warnings remain.
- **Eight client/build-tool tests passed**, plus TypeScript and the final Android/Hermes export (5.73 MB JavaScript bytecode; not an APK/device test). Fresh `npm ci` successfully reapplies the reviewed Metro compatibility adapter.
- PostgreSQL migration/metadata-drift checks passed. Python installed-dependency consistency passed. Runtime Python advisory audit: no known findings at its recorded run.
- Frontend high/critical audit gate passed. The final SDK-54 lockfile reports **20 moderate / 1 low** findings in the remaining dependency/build-tool graph; the earlier lower count was superseded by the repaired, consistently pinned SDK tree. These require review or a separately tested upstream SDK/tooling upgrade before release.
- Updated API Docker image built successfully. A disposable PostgreSQL + non-root/read-only/resource-bounded API container test passed actual migrations, free signup, private-follow consent, authenticated image/video processing, operator role bootstrap, session revocation, verification, and audit writes. It cleaned up its containers/network.
- Local Compose configuration validation passed. CI includes advisory gates, SQLite/PostgreSQL tests/migrations, real Chromium admin checks, container runtime smoke, client tests/typecheck and Android export. Hosted CI status remains unverified because GitHub's API was forbidden in this environment.

## Remaining work / release gates

No public deployment or billing activation has occurred. The full product must not be called production-ready yet:

1. Configure an approved recovery-email provider securely and prove real delivery/recovery end to end. The SMTP adapter is implemented and tested with a captured transport; production delivery is not configured here.
2. Rotate all historically exposed credentials at their providers and supply new deployment secrets securely. Removing source literals does not revoke historical copies.
3. Run Android/iOS device acceptance, including SecureStore, native maps/location permissions, date pickers, video codecs/playback, background/resume behavior and accessibility. This Linux environment has no configured Android SDK/emulator/KVM or iOS device runtime; no device acceptance is claimed.
4. Review/resolve lower-severity mobile advisories, deprecations and upstream SDK upgrade work. Maintain the tested Metro adapter until a reviewed upstream fix replaces it.
5. Validate a restored real database/schema before stamping its legacy baseline; review the private-consent queue, backup/restore, retention/erasure policy and audit retention. The existing remote production database was not accessed or changed.
6. Measure startup/scroll/query/load budgets and tune abuse limits for actual campus/shared-network traffic. Add production media/object-storage operations and observability as needed; current media is local durable-volume storage.
7. Durable cross-worker socket fanout, background push delivery, richer time-series analytics and independently reviewed operational hardening remain beyond the verified foreground/core implementation. Current DM persistence/idempotency and foreground REST reconciliation are tested.
8. Obtain explicit release approval before any public deployment or live payment/subscription activation. Draft plans never activate charges, and introductory registration remains free.

### Saved campus content milestone (2026-11-13)

- Added additive migration `0008`, private per-account community bookmarks, idempotent save/remove endpoints and cursor-paginated saved filtering. Saved results always reapply current privacy, blocking, moderation and deletion rules; removal remains available after access changes.
- Mobile community details now save/remove posts; campus discovery filters saved opportunities, events and other useful content. Closed/expired records retain their honest status rather than manufacturing urgency.
- Validation: 14 community API tests passed, including new bookmark isolation/privacy/removal/pagination cases; frontend TypeScript passed. Native interaction is not yet verified.
- This session has no original `DATABASE_URL`, SMTP binding or existing account identity supplied. No original database has been accessed, no original account recovery is claimed, and no admin role has been assigned to a guessed account.

### Fresh test environment and useful engagement milestone (2026-11-13)

- Per the owner's new instruction, started fresh with a separate PostgreSQL `wson_test` database, loopback-only Docker port and separate durable test volume/media directory. `deployment/test_environment.py` bootstraps migrations and runs commands with explicit test environment credentials; secret values never enter Git or command output. The managed secret store is not configured: locally generated fallback secrets are kept in an owner-only file outside the checkout. Environment-injected `WSON_TEST_DB_PASSWORD`, `WSON_TEST_SECRET_KEY` and `WSON_TEST_PASSWORD` are supported for managed-secret use.
- Six explicitly synthetic test personas cover student, café, shop, college, coaching centre and other business. Reserved `example.invalid` emails, no admin, no verified status, no invented activity/posts, and no production data. Seeding refuses non-test/non-PostgreSQL databases and preserves existing accounts.
- Optional public business contact text is persisted and displayed subject to profile privacy. Account type, verification and plan no longer buy feed-ranking bonuses; follows, college, interests, recency and real interactions remain relevant.
- Home includes real recent campus discussions and current events/projects/opportunities, useful discovery shortcuts, saved content access and retry/empty states. Expired/closed offers are not featured and no urgency/popularity is fabricated.
- Daily activity records contain only account ID, UTC date and allowlisted action kind, deduplicated per day with bounded 90-day retention. Admin sees aggregate DAU/WAU, onboarding completion, useful action user-days and exact-day D1/D7/D30 retention. Unknown legacy signup dates remain unknown; immature/cohorts smaller than five show no retention percentage. These are user-day metrics, not click counts, notification delivery/open-rate attribution or pre-instrumentation history.
- Community replies notify only the entry owner; pending-follow alerts disappear when the request is resolved/cancelled. Notification visibility is reapplied before reads. Fixed the Activity screen overwriting notification types with a generic row discriminator. No bulk opportunity spam or background push added.
- Trusted admin operator CLI now accepts either existing username or registered email. No preferred admin email was invented and no persistent admin was created.

Validation at checkpoint: 36 targeted auth/community/engagement API tests passed; TypeScript and eight Node tests passed; Chromium admin smoke passed including aggregate metrics and suppressed retention display. A prior full run on this session's separate PostgreSQL passed 70 tests before the final contact/notification edits; final full validation is in progress and will be recorded separately. Android SDK/NDK and Java 17 are being prepared for a real native debug APK; JavaScript export is not an APK.

### Browser journeys, admin access and native-build preparation

- Added `deployment/TESTING.md` with exact separate-test setup, secure hidden-input password setup, later email-based admin grant, local admin URL, private PC/USB forwarding, six persona identities and Android/backend acceptance instructions. Cloud loopback is not a phone/PC URL; no public tunnel was provisioned.
- All five main tabs now have visible labels and accessible names. Login uses clear account/password language. Browser bundling previously failed on native map imports; platform-specific wrappers keep native maps and show an honest browser fallback. Browser post creation cannot select pretend map coordinates.
- Native Gradle validation caught a previously unnoticed SDK mismatch: the vector-icon peer had installed `expo-font` 58 alongside SDK 54. Pinned the actual SDK-54 native font module and added a real Android autolinking test for all bundled module versions and complete publication metadata. Nine client/build-tool tests and TypeScript pass. The current dependency advisory gate passes with 23 moderate / 1 low findings still requiring release review; no high/critical findings at that run.
- Added reproducible ARM64 debug APK build script with a separate test identity, artifact checksum and no deployment/store signing. Added a GitHub APK artifact workflow; hosted outcome is unverified. The debug client requires Metro and a privately reachable test API; it is not a standalone release.
- Real Chromium mobile-sized browser journeys passed for all six test personas: login/onboarding, all five selected tabs and saved discovery; student first text publishing/removal; five organization contact edit forms; each organization remains unverified and is denied admin access. Script `backend/tests/mobile_browser_smoke.py` runs only through the explicit test environment. Created content is clearly labeled and removed afterward.
- Admin Chromium checks pass on desktop and a 412px mobile viewport, including server RBAC, catalogs/moderation/config/audit and aggregate analytics with no horizontal overflow. Added metric definitions to the panel. Operator tests pass for missing-email refusal, existing-email audited grant/session revocation and test seeding refusal outside the dedicated test scope.
- Privacy hardening: community reply counts exclude blocked/suspended participants, matching reply lists; analytics failures cannot prevent notification/message badge refresh.

Final PostgreSQL suite, refreshed container runtime and local native APK compilation are still running at this checkpoint. Native device acceptance, real map tiles/API key, SMTP delivery, durable push/fanout, production secrets and release approval remain open. No production admin, production data, public deployment or payment activation has been created.

### Verified integration results and map-key fallback

- Final integrated backend suite: **76 tests passed**, no skips, with the dedicated PostgreSQL connection enabled; includes SQLite/PostgreSQL frozen migration upgrade/check/downgrade/re-upgrade, isolated API tests and operator-tool safeguards. Deprecation warnings remain.
- Updated API Docker image built; disposable PostgreSQL plus non-root/read-only/resource-bounded runtime smoke passed migrations, free signup, privacy consent, authenticated image/video processing and audited admin authorization. Test containers/network were cleaned up; the separate persistent test database was retained.
- Nine Node/build-tool tests and TypeScript pass. Chromium admin checks pass at desktop and phone width; six real mobile-sized browser persona journeys pass. This does not certify a physical Android/iOS device.
- Android maps now read an optional restricted `GOOGLE_MAPS_ANDROID_API_KEY` at prebuild. Without a key, native Android shows an honest fallback and disables map-pin selection, avoiding an unconfigured Google Map view. iOS uses its default provider; Expo Go can use its configured native map integration. Organizations explicitly display verified/unverified status.
- Local native APK compilation is ongoing with verified Android SDK/NDK, official checksum-verified Temurin JDK 17, proxy CA trust intact, and ARM64-only debug configuration. No APK/device success is claimed at this checkpoint.

### Android native build: verified external blocker

The actual Gradle ARM64 debug build ran **138 tasks (114 executed, 24 up to date)** and failed while resolving the required React Native/Hermes debug AARs. Maven Central redirects these official artifacts to `repo.reactnative.dev`; the managed proxy returned **HTTP 403 Forbidden** for:

- `https://repo.reactnative.dev/maven2/com/facebook/react/react-android/0.81.5/react-android-0.81.5-debug.aar`
- `https://repo.reactnative.dev/maven2/com/facebook/react/hermes-android/0.81.5/hermes-android-0.81.5-debug.aar`

**No APK was produced or installed.** This supersedes the preceding “compilation ongoing” notes. Do not bypass the denied host, change package checksums, disable TLS, or call the JavaScript export/device experience complete. The fixed font/autolinking mismatch no longer causes this failure. JDK 17, Android SDK/NDK, verified trust, native generated sources and downloaded Gradle artifacts remain available in the current machine for continuation.

Saved a configuration draft adding only `repo.reactnative.dev` to the known custom allowlist, raw runtime-variable requirements for `WSON_TEST_DB_PASSWORD`, `WSON_TEST_SECRET_KEY`, `WSON_TEST_PASSWORD` (no values), and tested service startup/readiness instructions. The save returned `status=saved`, `requires_publish=true`. No environment publication/runtime application is claimed or performed. The user previously instructed against publication; retry the native build only after the required network access is actually applied. Existing package-manager preset access is retained by the draft contract; no repository membership/ref was changed. The GitHub APK workflow is an alternative build path, but its hosted run/artifact outcome remains unverified.

All independent integration work is complete at this checkpoint: 76 backend/API/operator/migration tests, nine Node tests, TypeScript, desktop/mobile admin browser checks, six test-persona mobile browser journeys and the refreshed container runtime smoke passed. Native phone acceptance, APK installation and an approved private remote test endpoint remain unfinished. The separate local PostgreSQL database and loopback API are running; neither is a public deployment.

### Official app icon and splash artwork (13 November 2026)

- Adopted the owner's approved PNG from the uploaded ZIP as WSON's official icon; retained the exact 1254px original with SHA-256 `5fe6d701a1cb48723b14ecea0e483979e1e60443b8fab7139482744d68bfdc27`. No redraw, cropping, background removal or artwork substitution.
- Added a repeatable Pillow asset generator, opaque 1024px Expo/iOS icon, padded Android adaptive foreground, all five Android launcher density exports, thirteen iOS icon sizes, splash and favicon. Explicit iOS/Android Expo icon paths and the SDK-compatible `expo-splash-screen` plugin configure white, contained launch screens with Android mask-safe padding.
- Validation: byte-for-byte original comparison against ZIP, all primary dimensions, iOS opacity and adaptive safe-zone bounds passed. Expo prebuild for **both Android and iOS** passed in a disposable project; the generated iOS launcher matches the derived icon pixel-for-pixel, and all five Android densities' launcher/round/foreground/splash files decode correctly. TypeScript and all nine existing client/build-tool tests passed with the new splash module. Expo's existing optional `expo-system-ui` light-style warning remains; no appearance module or unrelated UI behavior was changed.
- The existing APK pipeline always prebuilds native resources and will incorporate this artwork in its next build, including a later standalone variant. This checkpoint does **not** claim a newly built APK, standalone distribution build, installed launcher verification or physical Android/iOS launch testing. A native rebuild/reinstall is required to change installed icons; Metro-only reloads cannot do that.

### Cloud-only standalone staging preparation (13 November 2026)

The owner develops through GitHub/Codex and requires phone testing without a PC, Metro, USB or manually running servers. This replaces the local debug-client workflow as the primary testing path; see `deployment/STAGING.md`.

Implemented:

- **Standalone Android staging pipeline:** separate `com.wson.staging` identity/name, approved artwork, HTTPS API validation, release-mode JavaScript/Hermes bundling, persistent encrypted PKCS12 signing, monotonically increasing workflow version code, and post-build verification of signature/package/version/non-debuggable manifest/actual bundled JS/ARM64 libraries. Exports APK, checksum and public build metadata. It refuses unapproved staging, unavailable/production/placeholder/local endpoints and billing activation. The legacy Metro client is now manual-only.
- **Browser-only signing enrollment:** one-time Actions workflow generates the key, AES-256-GCM encrypts it with a GitHub environment secret, deletes raw temporary material and exports only encrypted JSON for browser upload into `deployment/android`. Existing identities cannot be overwritten automatically. APK updates keep a stable package/certificate; no production/store signer is created.
- **Render staging Blueprint:** paid always-on single API instance in Singapore, separate paid PostgreSQL 16 `wson_staging`, private database ingress and persistent media disk. TLS is required for database access; stronger explicitly supplied verification modes are retained. Render-managed HTTPS serves API/admin. `SECRET_KEY` is provider-generated and stable; no real credentials are committed. Blueprint passes Render's official JSON Schema, but provider provisioning has not occurred.
- **Safe hosted startup:** staging-only database identity checks, writable persistent-media preflight, serialized additive Alembic upgrades under a PostgreSQL advisory lock, Render `PORT` support, non-root single-worker API, HSTS and staging/revision/service identity health metadata. Startup never seeds, resets, downgrades or stamps existing data.
- **Persistent assigned accounts:** explicit trusted Render-shell setup creates the same six labeled personas idempotently, with hidden operator-selected passwords, no fake content/admin/verification. Staging signup defaults invite-only. Existing account passwords/data remain unchanged on reseeding and deployments; later admin grants use the existing audited registered-email CLI.
- **Controlled automatic backend deploy:** PostgreSQL tests precede an activated, secret-backed staging hook. Hook URL/service ID/live API staging identity must match; the exact Git SHA is requested, and readiness must report that SHA before success. No production deployment workflow or payment activation was added.

Validation at preparation checkpoint: 80 PostgreSQL-backed API/operator/migration tests and all 15 client/build-tool tests passed (including staging-target, authenticated signing encryption/tampering and guarded deploy-revision tests); TypeScript passed. Disposable staging container smoke passed actual TLS PostgreSQL/migrations/non-root execution/invite-only access, and preserved account login/JWT/posts/uploaded media across replacing the API container; idempotent reseeding retained six non-admin personas. Native Android staging prebuild passed its package/version/signing/cleartext checks. Updated port/TLS guard regression checks are being finalized before the final validation record.

Activation remains pending: no Render account/API credential or cost approval was supplied, and no service/database/hosting charge/staging URL has been created. Existing GitHub authentication can read repository metadata, but environment creation and repository-secret access both returned HTTP 403 `Resource not accessible by integration`; no environment or signing secret was created. Owner browser steps are documented rather than bypassing this permission. No live staging deployment, actual standalone APK, physical-device acceptance, hosted workflow success or uptime guarantee is claimed.

Final staging-preparation validation: **80 PostgreSQL-backed tests passed**, no skips; **15 Node/client/build/deployment tests passed**, TypeScript passed. Render Blueprint official-schema validation and workflow YAML parsing passed. Native Android staging prebuild passed; no full native APK compilation/device installation was possible before the real staging URL and signing enrollment exist. Both refreshed container checks passed: the existing core/security/media/admin smoke, and the dedicated staging TLS/PostgreSQL/persistent-data smoke including provider-style port 10000 and API-container replacement. The initial full-test attempt failed because the restored local PostgreSQL container was stopped; restarting the existing test environment preserved its accounts and the subsequent full runs passed. No data reset or production deployment occurred.

### Render Free + Neon Free replaces the rejected paid proposal

The owner explicitly rejected paid Render staging. The active setup is now `render.staging.yaml`: **one Render Free web service**, secret-supplied direct Neon Free `wson_staging` database, and **no Render database or persistent disk**. Paid-hosting notes above are historical and superseded. See the rewritten browser-only `deployment/STAGING.md`.

- Added additive migration `0012` and private PostgreSQL BYTEA media storage. Validated JPEGs and ≤8-second transcoded videos persist before temporary Render files are removed. Auth/privacy/block rules and audited moderation apply to reads; HEAD uses metadata only and ranges fetch just the requested database slice, reducing Neon transfer. Aggregate media is capped at 100 MiB (configurable downward), enforced with a PostgreSQL transaction advisory lock; 507 rejects excess uploads without orphan metadata. No automatic deletion, public bucket, paid storage or unlimited-capacity claim.
- Startup no longer depends on a disk. It checks the dedicated database, requires verified Neon hostname/CA TLS, rejects transaction-pooler URLs for session-lock correctness, retries cold database connections within bounds, and migrates additively. A small recycled connection pool and one staging video transcoder reduce free-instance resource pressure.
- Added bounded GET-only wake-up/retry handling for app, admin, CI preflight and deployment identity checks. The app displays free-host startup status, preserves saved tokens after transient failures, offers Retry and gates requests without replaying mutations. Logout remains local/offline-capable. No cron/anti-sleep job was introduced. Render/Neon free compute/storage/transfer limits and sleep remain real constraints.
- Render Free has no paid browser shell dependency: a one-time GitHub Actions initializer uses secret Neon URL/test password to seed the six personas idempotently. It does not need/copy the server JWT key and issues no tokens. Trusted Neon SQL Editor admin bootstrap refuses a different database/missing/inactive account, revokes sessions and writes the operator audit log. No admin identity/password was invented.
- Standalone release-mode APK, `com.wson.staging`, encrypted stable signing and approved artwork are preserved. The staging build explicitly embeds its public environment flag alongside the HTTPS origin. APK artifact retention is three days to reduce free Actions storage; runner/storage quotas still apply.

Validation:

- **84 PostgreSQL-backed API/operator/migration tests passed**, no skips, including actual FFmpeg database-video playback/privacy and concurrent quota enforcement. After optimizing SQL range reads, all four database-media tests passed again on PostgreSQL; SQLite media checks passed three tests with the PostgreSQL-only concurrency case explicitly skipped.
- **18 client/build/deployment tests passed**, including cold 503/HTML responses, bounded outage failure, production rejection and GET-only retries. TypeScript passed.
- Updated API image built. Core/security/media/admin container regression passed. The free-staging container test passed with TLS PostgreSQL, a non-root 512 MiB API, no media volume, photo/video persistence and ranges across API replacement, stable accounts/tokens, idempotent seeding and an explicit audited SQL Editor admin grant/session revocation.
- Real Chromium admin checks passed. Mocked mobile-sized browser cold-start and terminal-error/Retry scenarios passed, reaching login with no credentials/mutations sent and no JavaScript errors. These are not live Render/Neon or physical-device acceptance claims.
- Blueprint passes Render's official JSON Schema, plus explicit Free-only/no-database/no-disk checks; workflow YAML parses. Original artwork, app identity and signing source are unchanged.

No Render/Neon deployment was activated, no paid resources created/approved, and no live standalone APK is claimed. Required live bindings (`DATABASE_URL`/Neon URL, Render access/hook and real staging HTTPS origin) are not configured here. The owner can complete setup entirely through existing Render/Neon/GitHub browser accounts. Product payments and production deployment remain disabled.

### Post-PR #3 quick audit (13 November 2026)

PR #3 merged feature/wson-foundation into main at `99208cf`; the staging branch remained at `2e9bb38` and its tracked tree matched main before this audit's small CSS fix. Existing workflow branch conditions still target staging explicitly; merging main did not launch staging deployment/APK jobs. Earlier failed runs predate the merge.

Confirmed failures: the latest WSON checks failed only the mobile-width admin-layout assertion (mobile/client job passed); staging deploy/APK runs stopped with staging activation absent; free-account initialization lacked DATABASE_URL; initial signing enrollment lacked its signing password. Older SDK-manager/package-list failures were followed by successful legacy Android builds and require no repeat fix. Current secret/variable name-list APIs return HTTP 403, so current configuration is unverified; historical missing bindings are not proof of their current state. The encrypted staging signing file is absent on both merged trees. Account/APK readiness therefore remains blocked on owner configuration/enrollment and actual HTTPS/Neon readiness.

Safe correction: metric cards now shrink/wrap long numeric/text values at mobile widths. The existing isolated Chromium admin smoke passed after the change. Commit uses skip-CI/skip-Render markers to avoid deployment; hosted verification of this fix remains pending. No merge, deployment, live account initialization, database reset or signing operation was performed.

### Android staging Activity delivery fix (13 November 2026)

Reproduced the red-dot/empty-Activity mismatch in an isolated API test: likes (legacy praise and typed reactions) and comments persist recipient notifications and increment `/notifications/unread_count`, but the app requested `/notifications` while the list route only accepted `/notifications/`. Behind Render HTTPS termination and the existing `--no-proxy-headers` startup, FastAPI returned a 307 with an **HTTP** Location. Android release cleartext policy blocks that redirect; the Activity screen swallowed the failure and displayed a false empty state. No missing notification rows or recipient-policy bypass was needed to reproduce it.

- Both list URL forms now return the same authenticated, recipient/visibility-filtered response directly, supporting installed APKs without relaxing TLS or proxy trust. New clients request the canonical slash URL.
- Activity shows load/read failures and Retry, uses bounded request timeouts, ignores superseded/account-stale loads, and updates local read state/badge only after successful writes. Likes/comments retain their event type when grouped and filtered. Self-notification exclusions and creation transactions are preserved.
- Added API regressions for creation/persistence, no HTTPS downgrade redirect, recipient isolation, self-exclusion, reaction-update deduplication, idempotent single-read and recipient-scoped read-all/counts. Added an actual Expo web/Chromium Activity regression against a temporary local API/database, and wired it into WSON checks. The bell now has an accessible label for users and the browser test.

Validation: 86 backend tests passed on isolated SQLite (two PostgreSQL-only tests skipped); all 22 notification/community tests passed on isolated local PostgreSQL. All 18 client/build tests and TypeScript passed. Actual Activity browser checks passed for like/comment rendering, filters, failed-load Retry, failed read-all preserving unread rows, and successful read-all persistence. Android Hermes JavaScript/assets export passed. These checks do not claim physical Android or live Render/Neon acceptance. No live database access/reset, secret/signing changes, production deployment or main merge was performed.

### Backend container-check startup fix (13 November 2026)

Confirmed GitHub run `43407521680` failed only the generic container smoke step after the image built; preceding backend/API/migration/browser checks passed. Reproducing the image's default startup locally produced exit code 1 and `RuntimeError: This launcher only starts staging`. The image intentionally defaults to `python staging_start.py` for Render Free, but the generic smoke provisions development-mode `wson_test`, migrates separately and tests filesystem media. Its implicit reliance on the old Uvicorn default caused the process to exit before serving readiness; this was not a slow-start or read-only filesystem failure.

- The generic smoke explicitly launches the development API with Uvicorn and preserves its read-only/non-root/resource restrictions. The readiness timeout is unchanged.
- Failed startup now fails promptly with container state and bounded, credential-redacted logs. The stopped test container is retained only until diagnostic capture, then removed in cleanup.
- The dedicated staging smoke now invokes the image's default command directly, guarding Render's actual startup path rather than overriding it with the same command. Staging-only database/TLS/migration/media safeguards are unchanged.

Validation: rebuilt `wson-api:ci`; the generic PostgreSQL/read-only container smoke passed including auth, free signup, privacy, image/video upload and admin audit. The TLS PostgreSQL staging container smoke passed including default startup/migrations, 512 MiB non-root/read-only operation, and durable accounts/tokens/posts/media across container replacement. Full isolated SQLite backend suite: 86 passed, two PostgreSQL-only checks skipped; PostgreSQL paths were exercised by both container smokes. All resources used were disposable/local; no Neon access/reset, hosted secret/signing changes or main merge.

### WSON Android UI redesign (14 November 2026)

Audited all 22 screen implementations plus the profile alias and documented route/feature inventory in `WSON_UI_REDESIGN.md`. Implemented reusable semantic light/dark tokens, theme/appearance persistence, safe areas, accessible controls/states, compact navigation and text-first post layouts. Migrated every screen, retaining feature handlers/API contracts, free business registration and approved artwork. Composer is scrollable/keyboard-safe; forced 4:3 selection editing is removed and original media previews are contained with loaded dimensions. Added navigable other-user profiles, compact Activity/Inbox/discovery, wrapped narrow controls and clear errors. One official SDK-compatible `expo-system-ui` module enables Android system appearance.

The existing notification redirect fix (`1c6aa75`) was verified, not reimplemented: recipient creation/persistence/filtering/counts/read behavior and self-exclusion tests still pass, including actual Activity rendering/retry/read interactions.

Validation: 86 SQLite tests passed (two PG-only skips), 88 PostgreSQL tests passed, admin Chromium passed, 21 client/build/contrast/media tests and TypeScript passed; Android Hermes export/native appearance introspection and narrow light/dark UI flows passed. CI retains fixture previews for three days; committed examples and exact acceptance limits are in the UI redesign document. No API/schema, Neon data, Render configuration, secret, signing credential, APK workflow or main-branch change. Physical Android/TalkBack/IME/native-map and standalone APK acceptance remain pending.

### Physical Android Home corrections — original brand and category icons

Recovered original colors from pre-redesign `58ce761`: primary #008080, action #007367, deep #006D68, tint #E0F2F1, soft tint #EAF7F6, liked #E91E63 and unread #FF3B30. Removed the incorrect violet substitution; frozen brand tokens, regression assertions, `WSON_BRAND.md` and frontend `AGENTS.md` prohibit future unrequested palette substitutions. Retained light/dark layout/typography; dark small-action text uses the original teal tint for contrast.

Removed CampusHighlights and its fetch/space from Home. Header/college pill/composer/feed tabs/posts remain; Explore/Community still provides campus/local flows. Replaced Business/Student category text chips with one 16px outline-icon component across posts/reposts, profile headers, comments, search/discovery and other identity rows. Uses actual normal/partner types, existing signup/catalog labels and staging persona categories; custom/hidden categories fall back neutrally with accessible names. Missing metadata uses existing authenticated profile reads, session-scoped coalescing/expiry and denial fallback; no API/schema change. Verification remains independently server-controlled.

Validation: TypeScript, 26 client/build/brand/category/cache/contrast tests, four notification API regressions, Android Hermes/assets export and expanded 320px light/dark browser flows passed. Browser checks confirm the absent Home panel, partner category resolution in feed/profile, preserved campus access, posting/reactions/comments/messages and notification read states. Review fixtures updated. No physical-device retest is claimed; no Neon reset, backend API/signing changes or main merge.

### Mobile UI precision corrections — 14 November 2026

Audited and corrected shared dimensions, icon baselines, action targets, screen gutters, typography, avatars, profile statistics/grid, composer controls, reply layout, scrollable menus and safe areas across existing screens. Original teal brand, account-category icons, navigation, API contracts and deployment/signing configuration preserved. Added five responsive-layout/token regressions and expanded actual Expo/API browser geometry and interaction checks. See `WSON_UI_PRECISION_AUDIT.md` for inventory, findings and manual acceptance limits.

Validation: TypeScript; 31 client tests; 86 backend tests (two PostgreSQL-only skips); expanded narrow light/dark browser/social/Activity flows; Android Hermes/assets export passed. Physical-device font scaling, TalkBack, keyboard and native media/map acceptance remain pending.

### Scoped feed refinement — 14 November 2026

Corrected composer/feed-tab hierarchy, author/timestamp competition, empty metadata margins, nested repost typography/wrapping, engagement density and counter centering, post spacing and bottom-tab alignment. Protected main header, logo, pill and header controls unchanged. See `WSON_FEED_REFINEMENT.md` for exact scope and acceptance limits. Existing routes/handlers/API/media protections and original teal remain intact.

Validation: TypeScript, 31 client tests, Android Hermes/assets export and expanded isolated Expo/API browser flows passed, including aligned 48-point engagement controls/counters and nested repost overflow checks at 320/360/412/680 points. Before/after feed crops saved under `docs/ui-previews`. Physical Android accessibility/IME/media acceptance remains unverified; no standalone APK was installed in this session.

### Hardening test pass and frontend architecture — 24 December 2026

PR #5 verification: one SQLite failure was a test conflict (the new per-account login limit fired before the per-IP limit the test checks), fixed by rotating usernames. One real PostgreSQL bug: on a non-UTC database server the API returned local-offset timestamps and naive-UTC comparisons (feed recency, expiry windows) shifted by the server offset. Every PostgreSQL session (app, migrations, staging launcher, tests) is now pinned to UTC with a regression test.

Frontend architecture: all ~100 API calls now go through one client (`src/api`) with base URL, 15s default timeout (2-minute uploads), active-token injection and one 401 session clear, replacing global axios interceptors and hand-built URL/header blocks in 28 files. Idempotent reads retry twice with jittered backoff on network/502/503/504; mutations are never replayed. `usePostActions` replaces ~100 duplicated lines in Home, TopicFeed, Explore and HotspotArea (optimistic update with rollback, in-flight guard, confirmed delete and repost).

Reliability and UX: non-blocking toasts, an offline notice with Retry (driven by real API traffic, two consecutive unreachable requests), the free-host wake-up message and a root error boundary share one bottom stack positioned from the measured tab-bar height. API failures show the server's message or a human transport/5xx/429 message instead of generic "Error" alerts across 11 screens; login/signup/password errors use the same helper.

Validation: 89 SQLite and 92 PostgreSQL backend tests, migrations with no drift, pip-audit and npm audit, TypeScript, 45 frontend tests (14 new: client, retry policy, no mutation replay, 401 scoping, list updates), Android Hermes/assets export, admin Chromium smoke and the Expo web smoke including toast placement and the offline notice at 320px. Not run in the authoring sandbox: gitleaks and the Docker container smokes (CI covers them). Physical-device TalkBack/offline behaviour remains an acceptance item.

Dependency advisories (24 December 2026): new npm advisories made the CI `npm audit --audit-level=high` gate fail without any lockfile change (cross-spawn critical; tar, ws, domutils and css-select high). Raised `axios` to ^1.23.0 and added overrides for `ws` (6/7/8 lines), `tar` ^8.2.0 (build tooling only, Node 22), `cross-spawn`, `domutils` and `css-select`. The css-select/domutils path comes from react-native-svg's CSS/XML parsing, which the app does not use. The high gate passes; 23 moderate and 1 low advisories remain and should be reviewed periodically. Android export, TypeScript, tests and both browser smokes re-verified after the change.

Python advisory (24 December 2026): Pillow 13.0.0 (latest) is flagged by GHSA-rr9w-vmjp-9cg9 (ImageMath INT32_MIN / -1). No patched release exists, and the backend does not use ImageMath (upload validation uses Image.open; the placeholder uses Image.new/ImageDraw). CI ignores only this advisory, with the reason inline in `wson-ci.yml`. Action: bump Pillow and remove the ignore when a fixed version is published.
