# WSON security checklist

- [x] Disable email-only password reset and reject inactive users (baseline regression tests).
- [x] Prevent public signup from selecting admin type, paid entitlement, or verification.
- [x] Implemented/tested expiring single-use recovery codes and session revocation (actual SMTP delivery remains a release prerequisite).
- [x] Stable immutable user identity in tokens, strict token type/claims (API tests).
- [x] Shared policy and regression coverage for feeds/details/repost originals/search/media/aggregates/interactions (independent review remains a release gate).
- [x] Owner-approved private access, legacy-consent backfill, symmetric blocking, and moderation/report workflows (migration/API tests).
- [x] Authenticated, size/type validated image uploads and protected reads (API tests; video remains planned).
- [x] Server-enforced admin roles, deny by default, transactional audit log (API and Chromium tests; external tamper-evident retention pending).
- [ ] Abuse limits for login/signup/recovery; production trusted proxy configuration.
- [x] Explicit production HTTPS/CORS validation, security headers and schema-aware health endpoints (actual HTTPS deployment remains unapproved).
- [x] Migrations, PostgreSQL integration checks, CI definition, local deployment configuration (hosted CI and production operations unverified).
- [ ] Rotate all historically exposed database/JWT/provider credentials (owner action).
- [ ] Review dependency vulnerabilities, secret scanning, backup restoration, log redaction.
- [ ] Verify mobile storage, device behavior, WebSocket revocation, and multi-worker delivery.

Checked entries describe tested scope only. Production approval requires the release checklist as well.

- [x] Saved community content rechecks privacy/block/moderation/removal; bookmark removal discloses no target existence.
- [x] Campus notification targets recheck current entry visibility; pending-follow alerts require a current pending request.
- [x] Fresh test personas are isolated in an explicitly named PostgreSQL test database; seeding cannot select a production database by inherited DATABASE_URL.
- [x] No persistent test administrator/default admin credentials; trusted role grants support the user's later registered email and revoke sessions with audit logging.
- [ ] Replace local owner-only test-secret fallback with securely configured managed runtime secrets where available. Do not paste secrets into chat or Git.
- [ ] Validate daily analytics disclosure/retention policy before production; small retention cohorts are suppressed but raw daily source rows remain personal data.
