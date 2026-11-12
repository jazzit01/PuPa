# WSON security checklist

- [x] Disable email-only password reset and reject inactive users (baseline regression tests).
- [x] Prevent public signup from selecting admin type, paid entitlement, or verification.
- [ ] Verified expiring single-use password recovery and session revocation.
- [ ] Stable immutable user identity in tokens, strict token type/claims.
- [ ] Consistent privacy for feeds/details/reposts/search/media/aggregates/interactions.
- [ ] Private follow approval, symmetric blocking, moderation/report workflows.
- [ ] Authenticated, size/type validated uploads; no public private-media bypass.
- [ ] Server-enforced admin roles, deny by default, transactional audit log.
- [ ] Abuse limits for login/signup/recovery; production trusted proxy configuration.
- [ ] TLS and explicit CORS; security headers; health/readiness endpoints.
- [ ] Migrations, PostgreSQL integration checks, CI, deployment configuration.
- [ ] Rotate all historically exposed database/JWT/provider credentials (owner action).
- [ ] Review dependency vulnerabilities, secret scanning, backup restoration, log redaction.
- [ ] Verify mobile storage, device behavior, WebSocket revocation, and multi-worker delivery.

Checked entries describe tested scope only. Production approval requires the release checklist as well.
