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
| 1 | Specifications, migration foundation, secure identity/recovery, privacy, upload controls, RBAC/admin/auditing, tests/CI/deployment | In progress |
| 2 | Follow requests, blocking/reporting, following feed and onboarding, integrated mobile safety flows | Planned |
| 3 | Reliable messaging and notification synchronization, secure mobile token storage and networking | Planned |
| 4 | Eight-second video validation/playback, richer reactions, search completeness and mobile performance | Planned |
| 5 | College/community discussions, reviews, projects/collaboration, events/services/opportunities, business offers | Planned |
| 6 | Admin catalogs/configuration/subscription planning, operational readiness and release hardening | Planned |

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
