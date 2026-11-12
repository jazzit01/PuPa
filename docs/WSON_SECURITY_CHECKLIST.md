# WSON security checklist

- [x] Disable email-only password reset and reject inactive users (baseline regression tests).
- [x] Prevent public signup from selecting admin type, paid entitlement, or verification.
- [x] Implemented/tested expiring single-use recovery codes and session revocation (actual SMTP delivery remains a release prerequisite).
- [x] Stable immutable user identity in tokens, strict token type/claims (API tests).
- [ ] Consistent privacy for feeds/details/reposts/search/media/aggregates/interactions.
- [ ] Private follow approval, symmetric blocking, moderation/report workflows.
- [x] Authenticated, size/type validated image uploads and protected reads (API tests; video remains planned).
- [x] Server-enforced admin roles, deny by default, transactional audit log (API and Chromium tests; external tamper-evident retention pending).
- [ ] Abuse limits for login/signup/recovery; production trusted proxy configuration.
- [ ] TLS and explicit CORS; security headers; health/readiness endpoints.
- [x] Migrations, PostgreSQL integration checks, CI definition, local deployment configuration (hosted CI and production operations unverified).
- [ ] Rotate all historically exposed database/JWT/provider credentials (owner action).
- [ ] Review dependency vulnerabilities, secret scanning, backup restoration, log redaction.
- [ ] Verify mobile storage, device behavior, WebSocket revocation, and multi-worker delivery.

Checked entries describe tested scope only. Production approval requires the release checklist as well.
