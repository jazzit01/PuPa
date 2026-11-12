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
