# WSON (What's On) product specification

Source: user-provided specification, 12 November 2026. WSON is a working brand until launch. The verified baseline is PuPa `develop` at `daecb4c`; no work from the unavailable workspace is assumed recovered.

## Product and stack

A fast, polished, secure, text-first student social and local discovery app, initially for Pune. Preserve the React Native / Expo / TypeScript mobile application, FastAPI API, and PostgreSQL storage.

## Required capabilities

- Secure student signup, login, verified password recovery, and onboarding.
- Personalized For You and following feeds; text, images, and videos limited to eight seconds.
- Reactions, comments, Shoutouts/reposts, saves, shares, hashtags, and topics.
- Profiles, follows, private accounts, blocking, and reporting.
- Search/discovery for people, colleges, businesses, topics, places, and opportunities.
- Hotspot map based on aggregated recent posts, never live device tracking; trending college pill.
- College discussions, reviews, projects, collaborations, events, and student services.
- Reliable direct messages and notifications.
- Free student accounts; free business and college accounts throughout the introductory period. Business profiles, posts, offers, and verification.
- Future configurable subscriptions with no live billing or automatic charges.
- Secure web admin panel: user management, business verification, moderation, analytics, colleges, categories, configuration, and future subscription management. Server-enforced roles and audit logs.

## Engineering and release constraints

Preserve working features. Use a dedicated feature branch from `develop`; implement complete database/API/frontend integrations in tested phases. Add migrations, CI, security controls, and deployment configuration. Improve startup, scrolling, and network efficiency. Commit and push completed milestones. Never deploy publicly or activate payments without explicit approval. Never mark an untested feature complete.

## Critical defects to address

Unverified password reset, inconsistent privacy enforcement, anonymous media upload, credentials previously present in Git history, chat synchronization, missing tests/deployment configuration, and payment selection granting verification.

Prior compromised credentials must be rotated by their owner. Removing them from current files does not revoke copies or remove Git history. Do not rewrite shared history without a separate approved plan.

## First-day usefulness and measurement (13 November continuation)

Real campus highlights, saved opportunities, useful discovery shortcuts and targeted reply/follow-request alerts must work without invented campus activity. Business contact details are optional and explicitly published under account privacy. Verification identifies reviewed organizations; account type, plan or verification must not buy feed prominence. Metrics use coarse, bounded daily observations and honest mature cohorts; no pre-instrumentation retention is invented. Fresh testing uses clearly synthetic personas in a separate database. The owner will choose their administrator email later; never invent a default admin identity.

## Cloud-only test distribution

The primary test experience must be download APK → install → log in → test anywhere, without a PC, Expo Go, Metro, USB or manually running an API. Staging is a separate persistent HTTPS environment, with a distinct app identity, stable signing certificate, database and media storage. Accounts/content survive APK/server updates. GitHub Actions automates standalone builds after owner-approved hosting/secret setup. Operator/admin setup is browser-based through the hosting provider and GitHub. No staging approval implies a production launch, store release or payment activation.

The owner requires **Render Free + Neon Free** testing and explicitly rejects paid staging. Free-host sleeping/startup delays must be communicated and handled with bounded readiness checks and user retry. Photo/video testing must fit a declared small free budget; do not promise always-on availability, unlimited storage, automatic upgrades or production readiness. App identity, approved artwork and signer remain stable.
