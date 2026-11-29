# Deferred to launch (owner decision, 27 November 2026)

These items need owner accounts, keys or spending decisions. They are intentionally **not** part of current development; code paths stay safely disabled until configured.

| Item | Current behaviour | What launch needs |
| --- | --- | --- |
| Recovery email provider | SMTP adapter implemented and tested with a captured transport; `/auth/forgot-password` returns 503 when unconfigured | Choose a provider, set `SMTP_*`/`MAIL_FROM` as secrets, prove end-to-end delivery |
| Production database | Staging uses Neon Free `wson_staging`; media stored in PostgreSQL with a 100 MiB cap | Production PostgreSQL, backups and restore rehearsal, object storage for media |
| Push notifications | In-app polling and foreground WebSocket only | Expo/Firebase project credentials, device token registration, background delivery |
| Android Maps key | Native Android shows an honest map fallback without a key | Restricted `GOOGLE_MAPS_ANDROID_API_KEY` in build secrets |
| Credential rotation | Historical credentials remain in Git history | Owner rotates every exposed database/JWT/provider credential at its provider |
| Trusted proxy hops | `TRUSTED_PROXY_HOPS=0`: rate limits key on the TCP peer | Verify the host's proxy chain, then set the exact hop count |
