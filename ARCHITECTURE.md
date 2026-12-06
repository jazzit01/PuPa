# WSON / PuPa Architecture

This document describes the repository with Phase 4 Flash Deals, QR redemption and PayU Hosted Checkout applied. Versions below are repository declarations. npm ranges are shown verbatim where the manifest declares a range. Lockfiles, dependencies, generated outputs, and binary assets were excluded.

## 1. System Overview & Tech Stack

WSON is a student social and campus discovery app initially focused on Pune. Students browse a social feed, topics, campus discussions, and local hotspots. Business and college accounts can publish offers. Verified partner accounts can launch geo-fenced Flash Deals and purchase Pro or a deal boost. Students claim deals and show single-use QR passes from their wallets. Users can follow, save, react, comment, and exchange direct messages. Staff use a separate administration panel on the API origin. Introductory registration is free and plans are stored as planning records. Sources include [README.md](README.md), [signup validation](backend/schemas/auth_schema.py), [community routes](backend/routers/community.py), and [admin routes](backend/routers/admin.py).

| Layer | Technology | Exact version or declared constraint |
| --- | --- | --- |
| Frontend | React, React DOM, React Native, React Native Web | `19.1.0`, `19.1.0`, `0.81.5`, `^0.21.0` |
| Frontend | React Navigation native, stack, native stack, bottom tabs | `^7.1.22`, `^7.6.12`, `^7.8.2`, `^7.8.8` |
| Frontend | TypeScript, Axios | `~5.9.2`, `^1.13.2` |
| Admin UI | HTML, CSS, vanilla browser JavaScript | Browser platform APIs |
| Mobile wrapper | Expo, Metro, Expo Metro Runtime, SecureStore, AsyncStorage, Expo Video | `54.0.38`, `0.83.3` enforced by postinstall, `~6.1.2`, `~15.0.8`, `2.2.0`, `~3.0.15` |
| Mobile commerce | Expo Camera, react-native-qrcode-svg | `~17.0.10`, `^6.3.56` |
| Payments | PayU India Hosted Checkout and Verify Payment API | Hosted API, unversioned checkout endpoint |
| Backend | Python, FastAPI, Starlette, Uvicorn, Pydantic | `3.12` runtime line, `0.135.2`, `1.3.1`, `0.42.0`, `2.12.5` |
| Database | PostgreSQL, SQLite, SQLAlchemy, psycopg2-binary, Alembic | `16-alpine` in CI/Compose, SQLite via Python, `2.0.48`, `2.9.11`, `1.18.4` |
| Auth | OAuth2 password form, PyJWT, bcrypt | PyJWT `2.15.0`, bcrypt `5.0.0` |
| Media | Pillow, FFmpeg/ffprobe, boto3 for R2 | boto3 `1.42.59`, Pillow `13.0.0`, FFmpeg package selected by base-image apt |
| Chat broker | Redis Pub/Sub via redis-py, optional | `7.2.1` client, server version unpinned |
| External APIs | SMTP STARTTLS, Neon PostgreSQL, Render deploy hook, native Google Maps through react-native-maps, Expo device location | Service versions unspecified. Maps wrapper `1.20.1`, Expo Location `~19.0.8` |
| Build/deploy | Node, npm, Docker, GitHub Actions, Android JDK/SDK | Node `22` in CI, npm and Docker engine unpinned, `python:3.12-slim` image, Java `17`, Android platform `36`, build-tools `36.0.0`, NDK `27.1.12297006` |
| Validation | pytest and Playwright | `9.2.0`, `1.58.0` |

Sources for versions and build choices are the [frontend manifest](frontend/package.json), [runtime pins](backend/requirements.txt), [development pins](backend/requirements-dev.txt), [API image](backend/Dockerfile), [CI](.github/workflows/wson-ci.yml), and [Android workflow](.github/workflows/wson-android-staging.yml).

## 2. High-Level Architecture & Directory Map

```text
Expo Android/iOS/web
  |-- SecureStore on native: bearer token
  |-- AsyncStorage: appearance preference
  |-- Native maps / device location and image picker
  |
  +-- HTTP(S) JSON, multipart, authenticated media GET/HEAD
  +-- WS(S) /chat/ws: first-frame auth, server events, heartbeat
  +-- Optional direct PUT to a signed R2 pending object
  +-- Browser -> signed API handoff -> PayU Hosted Checkout
  +-- Native camera reads wallet QR -> authenticated redemption API
  |
  v
FastAPI / Uvicorn <--- same-origin HTTP ---> Browser admin HTML/CSS/JS
  |-- HTTP middleware -> router -> Pydantic -> domain helpers -> SQLAlchemy
  |-- PostgreSQL: records, relations, session version, rate limits
  |      +-- historical media blobs remain read-only
  |-- R2 private object storage or local file fallback
  |-- Optional Redis Pub/Sub for cross-worker chat delivery
  |-- Pillow and local FFmpeg/ffprobe subprocesses
  |-- BackgroundTasks -> SMTP STARTTLS for recovery email
  +-- PayU payment callback -> reverse hash + live capture check -> SQL entitlement

GitHub Actions -> tests / container or Android builds
  +-- gated deploy script -> Render hook -> staging API -> Neon
```

| Path | Responsibility |
| --- | --- |
| [backend/](backend/) | FastAPI app and configuration, database sessions, ORM, operator commands and API image |
| [backend/routers/](backend/routers/) | Auth, member profiles/discovery, posts, community, chat, notifications, safety, admin, authenticated uploads |
| [backend/services/](backend/services/) | Shared visibility, throttling, engagement, mail, body limits, upload validation, media storage and transcoding |
| [backend/schemas/](backend/schemas/) | Pydantic auth, post and chat contracts. Several other routers define request/response models inline |
| [backend/migrations/](backend/migrations/) | Alembic environment and ordered schema revisions |
| [backend/admin/](backend/admin/) | Same-origin admin shell and client-side fetch/render code |
| [backend/tests/](backend/tests/) | Pytest integration, migration and operator checks plus executable browser/container smoke scripts |
| [backend/uploads/](backend/uploads/) | Default local upload location and checked-in legacy images |
| [frontend/](frontend/) | Expo manifest/config, app registration/root component, TypeScript config |
| [frontend/src/screens/](frontend/src/screens/) | Auth/onboarding, feed/composer, discovery/maps, profiles, activity, community, inbox/chat, settings/safety |
| [frontend/src/components/](frontend/src/components/) | Reusable posts, authenticated images/video, native/browser map adapters and community UI |
| [frontend/src/navigation/](frontend/src/navigation/) | Signed-in bottom tabs |
| [frontend/src/context/](frontend/src/context/) | Auth/session restoration and unread counters |
| [frontend/src/design/](frontend/src/design/) | Theme, appearance, brand tokens, primitives and responsive/accessibility conventions |
| [frontend/src/identity/](frontend/src/identity/) | Account category labels/icons and account metadata provider |
| [frontend/src/hooks/](frontend/src/hooks/), [frontend/src/types/](frontend/src/types/), [frontend/src/utils/](frontend/src/utils/) | Catalog/reaction hooks, community types, API wake, chat reconciliation and time formatting |
| [frontend/tools/](frontend/tools/), [frontend/plugins/](frontend/plugins/), [frontend/tests/](frontend/tests/) | Build/signing/native config, Metro compatibility and Node regression checks |
| [deployment/](deployment/), [render.staging.yaml](render.staging.yaml), [.github/workflows/](.github/workflows/) | Compose dev stack, private test tooling, staging deployment/credentials contracts and CI |
| [docs/](docs/) | Product, security, recovery, design and release records. Code and manifests govern current behavior |
| [.codex/environments/](.codex/environments/) | Checked-in Codex actions with local Windows paths |

**Runtime entry points.** `frontend/index.ts` registers `App.tsx`. The root mounts safe area, theme, auth, account metadata and unread providers. Native startup hides the splash when React mounts. Saved-session validation has a five-second deadline and falls back to Login when it fails. Routing selects Login/Signup/ForgotPassword/SelectPlan, Onboarding, or the signed-in stack. `TabNavigator.tsx` registers Home, Explore, Create, Hotspot, and Profile. The shared WSON header opens Activity and the Direct & Squad Chats inbox. The signed-in stack adds detail, profile/edit, chat/inbox, activity, settings/safety, community, commerce and checkout routes. Native payment returns link to the checkout status screen. The UserProfile route resolves to `ProfileScreen.tsx`. [App](frontend/App.tsx) · [Tabs](frontend/src/navigation/TabNavigator.tsx)

**API entry points.** `backend/main.py` includes the following router families. It also provides `/`, `/health/live`, and `/health/ready`. Readiness compares the database Alembic revision to the current migration head. The app creates its upload directory and attempts to create a missing default avatar at import. [API assembly](backend/main.py) · [Database sessions](backend/database.py)

| Prefix | Boundary |
| --- | --- |
| `/auth` | Signup, username check, token issuance, recovery, logout |
| `/users` | Own profile/settings/password/activity, onboarding/topics, other users/follows and discovery |
| `/posts` | Signed media grants and local PUT, compatibility uploads, feed/popular/saved/trends/hotspots/topics, post/comment mutations |
| `/community` | Public catalog/config, authenticated entries, replies, saves and highlights |
| `/chat` | Inbox, unread, history/send, explicit read receipts, message mutations, WebSocket |
| `/notifications` | Visible activity list, unread badge and read mutations |
| `/safety` | Block list, blocks, follow requests, reports |
| `/pulse` | Active 24-hour status stories, publication, view receipts and owner deletion |
| `/hotspots` | Radar including active nearby Flash Deals |
| `/deals` | Nearby browse, merchant publishing and counts, student wallet and claims, merchant redemption |
| `/payments/payu` | Plans, checkout handoff, merchant payment history/status, signed provider callbacks |
| `/admin` | Shell and assets, staff/admin-gated `/api/*` |
| `/uploads/{filename}` | Bearer-authenticated GET/HEAD with media-specific access checks |

## 3. Database Schema & State Shape

The following maps all ORM tables from [models.py](backend/models.py). Composite keys are given in parentheses. The migration chain is `0001`–`0020`. It adds security/privacy, message idempotency, short video, community/catalog, reactions and soft-delete flags, private follow consent, community saves, daily engagement, contact details, community notifications, historical database media, geo and upload metadata, project squads, student verification, Flash Deals, claims and payments. [Migration revisions](backend/migrations/versions/) · [Alembic environment](backend/migrations/env.py)

| Table(s) | Principal fields and relationships |
| --- | --- |
| `cities` | String ID, name, active flag, and center coordinates. Seeded with Pune in migration `0013` |
| `users`, `user_settings` | Users have `id`, unique `email` and `username`, `password_hash`, identity/profile fields, `user_type`, `role`, `session_version`, `onboarding_complete`, `registered_on`, active/verification flags. Settings PK/FK `user_id` gives optional 1:1 privacy, college visibility and message request settings |
| `follows`, `follow_requests`, `blocks` | Directed User N:M self-relations keyed by `(follower_id, followed_id)`, `(requester_id, target_id)`, `(blocker_id, blocked_id)`. `follows.private_access_granted` tracks consent |
| `topic_follows` | User 1:N topic selections keyed by `(user_id, topic_name)`. Topic names are strings |
| `posts` | `id`, `user_id`, text, image/video URL, coordinates/location name, timestamps, hide/delete flags. User 1:N posts, optional self-FK `repost_of_id` for shoutouts |
| `comments`, `comment_likes` | Comment has `id`, `post_id`, `user_id`, optional `parent_id`, content and delete flag. Post/User 1:N comments, parent 1:N replies. Comment likes join user and comment N:M |
| `likes`, `post_reactions`, `saved_posts` | User/Post N:M through `(user_id, post_id)` in each table. Reactions add type, saves add timestamp |
| `messages`, `message_reactions` | Message `id`, sender/receiver FKs, content, timestamp, read/delete flags, self-FK `reply_to_id`, optional `client_id` unique per sender. One optional shared reaction row per message with `user_id` and `reaction` |
| `notifications` | `id`, type, time, read flag, sender and receiver FKs, optional post or community entry FK |
| `community_entries`, `community_replies`, `community_saves` | Entry `id`, author FK, kind, title/body, catalog FKs, rating, start/expiry, URL, status, hide/delete flags. Entry 1:N replies (`id`, `entry_id`, author, body), User/Entry N:M saves keyed by `(user_id, entry_id)` |
| `catalog_items` | `id`, kind, name, description, active flag, unique `(kind, name)`. Each type can be reused by many entries via college/category/place FKs |
| `platform_config`, `subscription_plans` | Config uses row `id=1` for banner/publishing. Plans have `id`, unique name, description, amount in minor units, currency, interval and status |
| `password_resets`, `rate_limit_buckets` | Reset digest PK, user FK (1:N), expiry/consumed timestamps and session version. Rate buckets use `(key, window)` plus count |
| `reports`, `audit_logs` | Reports have reporter FK, target type/ID, reason/status. Audits have actor ID, action, target type/ID, details and time. Polymorphic target IDs and audit actor ID have no ORM FK |
| `student_verifications` | One verification request per user. Campus, delivery digest and expiry or a private proof reference, plus review state |
| `project_squads`, `squad_members`, `squad_messages` | One thread per collab post, composite user membership, ordered messages with retry IDs unique within each sender/thread |
| `deals` | Verified partner 1:N deals, city 1:N and optional campus FK. Venue coordinates, radius, UTC expiry, capacity and claim count, boost flags and status |
| `deal_claims` | Deal/User N:M with one row per deal and student. Unique signed QR token, claim time and optional redemption time |
| `payments` | Merchant 1:N payment attempts and optional Deal 1:N for boosts. Unique transaction and PayU references, plan, INR amount, environment, status, checkout snapshot and creation timestamp |
| `activity_days` | User 1:N UTC day/kind facts keyed by `(user_id, day, kind)` |
| `media_assets`, `media_blobs` | Asset filename/key PK, owner FK, MIME type, byte count, storage backend, optional duration, and unique upload ID for one-time use. Historical blob rows share the filename PK/FK and remain readable |

**Application rules.**

- Active account, block, privacy, hidden/deleted, and original-post visibility are evaluated by queries. On switching to private, public follows lacking consent generate pending requests. Accepting grants private access. Blocks remove follow and request links in both directions. Account deletion deactivates the row and increments the session version. Post/comment/entry removal retains flagged rows, chat deletion is per participant, and community reply removal deletes the row. [Policy](backend/services/policy.py) · [Users](backend/routers/users.py) · [Safety](backend/routers/safety.py) · [Community](backend/routers/community.py) · [Chat](backend/routers/chat.py)
- New reactions maintain legacy `likes` alongside `post_reactions`. Shoutouts point to an original post. A post needs text, media, or an original reference and can carry an image or a video. [Posts](backend/routers/posts.py) · [Post schemas](backend/schemas/post_schema.py)
- Community entry kinds are discussion, review, project, collaboration, event, service, opportunity and offer. Offers require `partner`; reviews require a 1–5 rating and college, with one undeleted review per user/college enforced by a partial unique index. Kind and college are immutable after creation. Expiry is computed at read time. Closed/expired entries reject replies. Catalog references used on writes must have matching kinds and be active. [Community](backend/routers/community.py) · [Review index](backend/models.py)
- PostgreSQL is the hosted store. Tests also use SQLite and can use per-test PostgreSQL schemas. New media bytes live in the private R2 bucket or under `UPLOAD_DIR`. The API applies the existing visibility checks before reading either backend. Older database blobs remain readable and new writes leave that table untouched. [Config](backend/config.py) · [Storage](backend/services/media_storage.py) · [Test fixtures](backend/tests/conftest.py)
- `users`, `posts`, and `community_entries` have indexed nullable city, campus, latitude, and longitude fields. The database defaults city to Pune and enforces the city foreign key. Explicit city assignments require an active row. New posts and community entries inherit the author's city when omitted. The migration indexes existing user coordinates and copies legacy post coordinates. Feed and community list queries accept city, campus, or a complete latitude/longitude/radius triplet. The radius predicate uses an indexed latitude bound and spherical distance on both databases. [Migration](backend/migrations/versions/0013_dynamic_geo_and_cities.py) · [Geo helper](backend/services/geo.py)
- Hotspots are derived from the last 60 minutes of visible public posts with coordinates. The server groups them by location name, requires three distinct authors per group, rounds average coordinates to two decimal places, and returns up to 20 groups ranked by activity. [Hotspot query](backend/routers/posts.py)
- React Context holds identity/token/onboarding, unread counts, theme and account metadata. Screens own most fetched lists and drafts. The token persists only on native under `wson.accessToken`; legacy plaintext `userToken` and `userData` AsyncStorage keys are removed. Appearance persists as `wson.appearance`. Chat optimistic messages live in screen state. [Auth context](frontend/src/context/AuthContext.tsx) · [Unread context](frontend/src/context/UnreadContext.tsx) · [Theme](frontend/src/design/Theme.tsx) · [Chat screen](frontend/src/screens/ChatScreen.tsx)

## 4. Authentication, Authorization & Security

- `POST /auth/token` accepts the OAuth2 password form. It normalizes username/email, checks account activity and bcrypt credentials, and issues a HMAC JWT with `sub`, `ver`, `iat`, `exp` and access type. Passwords are bounded to 8–72 UTF-8 bytes before hashing. `get_user_from_token` verifies signature/claims, loads the current user, and compares `ver` with `session_version`. The access lifetime defaults to 60 minutes. The exposed flows issue access tokens at login and require signing in again after expiry. Native startup validates the persisted token against `/users/me`; browser and admin tokens are in memory. [Auth](backend/routers/auth.py) · [Client auth](frontend/src/context/AuthContext.tsx) · [Admin UI](backend/admin/app.js)
- Logout increments the session version globally. Password change/recovery, account deactivation and operator role/status changes invalidate existing sessions through the same version. On-device logout clears local state even if the network call fails. Recovery stores the SHA-256 digest of a random code, uses a 15-minute expiry and version-bound conditional updates, and queues email through FastAPI BackgroundTasks. [Auth](backend/routers/auth.py) · [Users](backend/routers/users.py) · [Role tool](backend/manage_admin.py) · [Mail](backend/services/mail.py)
- Roles are `user`, `moderator`, and `admin`. The admin shell can load publicly, while its API uses `staff` or `administrator` dependencies. Staff review content, moderate visibility, resolve reports and read analytics. Administrators control status, verification, audit access, catalog writes, site configuration and plan records. Role grants use the trusted CLI with a reason. Account category and verification are separate from staff roles. [Admin API](backend/routers/admin.py) · [Role tool](backend/manage_admin.py)
- Authenticated object access applies ownership, visibility, or conversation membership. Private post access uses an explicit follow grant and also validates the original of a shoutout. Media access covers owner, visible post, visible-user avatar or the default image. The admin review-media endpoint uses staff authorization. Chat authenticates in the first WebSocket frame and rechecks token validity on inbound traffic and outbound events. [Policy](backend/services/policy.py) · [Media](backend/routers/media.py) · [Admin API](backend/routers/admin.py) · [Chat](backend/routers/chat.py)
- CORS uses explicit origins in hosted settings with credentials disabled. HTTP middleware sets no-store, nosniff, no-referrer, frame denial, admin CSP and staging HSTS. The body-limit middleware bounds received HTTP bodies to 24 MiB. Auth and selected mutations use SQL rate-limit buckets. Staging Uvicorn disables access logs and proxy headers. [API assembly](backend/main.py) · [Body limit](backend/services/body_limit.py) · [Security helpers](backend/services/security.py) · [Staging launcher](backend/staging_start.py)

## 5. Core Workflows (End-to-End Traces)

### 5.1 Registration, login and onboarding

1. Signup checks username availability through `GET /auth/check/{username}` and submits to `POST /auth/signup` (also available as `POST /auth/register`). The server validates the Pydantic payload, reserves test identities on staging, throttles by client IP, checks username/email collisions, hashes the password and inserts `users`. Partner registrations use `free_tier`.
2. Login sends a form to `POST /auth/token`. The client fetches `/users/me`, records session state and switches to Onboarding if completion is false.
3. Onboarding reads and writes `/users/me/onboarding`. The server normalizes and validates topics against its list, replaces that user's `topic_follows`, optionally updates college text and commits the completion flag. The client refreshes completion and switches to the signed-in stack.

[Signup screen](frontend/src/screens/SignupScreen.tsx) · [Login screen](frontend/src/screens/LoginScreen.tsx) · [Auth schema](backend/schemas/auth_schema.py) · [Auth routes](backend/routers/auth.py) · [Onboarding screen](frontend/src/screens/OnboardingScreen.tsx) · [Users routes](backend/routers/users.py)

### 5.2 Compose, publish, read and interact with a post

1. The composer requests `POST /posts/media/presign` with the MIME type, exact byte count, and clip duration if known. It sends bytes in a raw PUT to the short-lived R2 URL or the authenticated local endpoint. The signed grant is tied to the account and session, and the PUT has no database attachment.
2. `POST /posts` accepts the opaque `media_key`. The API reads the bounded upload, validates and re-encodes JPEG or video, and measures actual video duration against the strict 15-second cap. It writes the verified object under a server-only key. A single SQL transaction registers metadata, creates the post, and writes any shoutout notification. A unique upload ID prevents reattachment of the same grant. On a failed transaction, the API attempts to remove the final object. Compatibility multipart routes and avatar uploads stage verified files with expiring owner receipts. The post or profile mutation registers their metadata in its own transaction.
3. Home fetches For You, Following and Campus from `GET /posts/feed?tab=...`. Verified campus membership drives the Campus tab. Explore searches visible posts, people, tags and campuses. Hotspot handles proximity separately. Feed paging uses the existing `before_id` cursor. The query applies visibility and decorates results. Media is read through the authenticated API for both local and R2 bytes. View activity is sent separately to `POST /users/me/activity`.
4. Reactions, saves and comments call their post routes. A first positive reaction can create a like notification. Comment and notification rows commit together. Activity applies visibility when listing or counting notifications and supports marking one or all as read.

[Composer](frontend/src/screens/CreatePostScreen.tsx) · [Home](frontend/src/screens/HomeScreen.tsx) · [Posts](backend/routers/posts.py) · [Media validation](backend/services/media.py) · [Video](backend/services/video.py) · [Notifications](backend/routers/notifications.py)

### 5.3 Private profiles, follows and blocks

1. Profile calls `POST /users/{user_id}/follow`. The API rejects self-follow and checks target activity/block state. Public targets get a follow row and notification. Private targets get a pending request and a follow-request notification, or the pending request is canceled on a repeat action.
2. The owner can accept or reject through `/safety/follow-requests/{requester_id}`. Acceptance writes or upgrades the follow grant and removes the request. Lists, profile access, content and media enforce the resulting viewer-specific permissions.
3. Blocking through `PUT /safety/blocks/{target_id}` removes follow and request edges in both directions. Later reads apply the symmetric block check. The notification query also verifies the sender and the associated resource's visibility.

[Profile screen](frontend/src/screens/ProfileScreen.tsx) · [Safety screen](frontend/src/screens/SafetyScreen.tsx) · [User routes](backend/routers/users.py) · [Safety routes](backend/routers/safety.py) · [Policy](backend/services/policy.py) · [Notifications](backend/routers/notifications.py)

### 5.4 Direct messages and reconnect

1. Inbox opens a conversation. Chat loads `GET /chat/{other_user_id}`, then listens on `/chat/ws`. Its first frame carries the access token. The server registers the socket in a worker-local map and sends `chat.ready`.
2. Sending inserts an optimistic item and POSTs text, optional parent ID and stable client ID. The API validates recipient, message request settings and reply membership. It commits a message, or returns the existing compatible row after an idempotent retry. It emits `message.new` to both participants after commit.
3. The screen coalesces HTTP results, optimistic items and socket events. Retry reuses the client ID. Reconnect and foreground handling fetch history to reconcile with the database. Paging uses `before_id`. History GET is read-only. The client sends visible incoming IDs to `POST /chat/conversations/{conversation_id}/read`. The update is scoped to those IDs, the recipient and sender, and returns only changed rows before emitting `conversation.read`. Reaction and per-user deletion events update open screens.

[Inbox](frontend/src/screens/InboxScreen.tsx) · [Chat screen](frontend/src/screens/ChatScreen.tsx) · [Client merge helpers](frontend/src/utils/chatSync.ts) · [Chat API](backend/routers/chat.py) · [Chat schemas](backend/schemas/chat_schema.py)

### 5.5 Community publishing, discussion and moderation

1. Community loads catalog/config and filtered entries. Create/edit sends `POST /community/entries` or `PUT /community/entries/{entry_id}`. Pydantic checks kind-specific fields, HTTPS links and timezones. The router enforces the publishing switch, role category for offers, active catalog references, expiry, ownership and review identity. It commits `community_entries` and returns decorated entry data.
2. Detail loads entry/replies, handles owner close/reopen and removal, and adds replies or toggles a save. Reply writes enforce state and visibility and commit the reply, activity fact and non-self notification together. Saves use the composite key and record a save activity fact.
3. Members can submit reports through Safety. Staff review through the admin API, can hide content and resolve/dismiss reports, and record audited actions. Administrators manage the external-facing catalog, banner, and publishing switch.

[Community screen](frontend/src/screens/CommunityScreen.tsx) · [Detail screen](frontend/src/screens/CommunityDetailScreen.tsx) · [Community routes](backend/routers/community.py) · [Safety routes](backend/routers/safety.py) · [Admin API](backend/routers/admin.py)

### 5.6 Squads, verified campuses and nearby radar

- Collab posts store a category and optional role tags. Joining creates one squad per post and adds the author and joining user in one transaction. Group inbox, history and send routes check both membership and current post visibility. Squad messages deduplicate retries by sender and client ID. The squad screen refreshes through HTTP when focused. [Squads](backend/services/squads.py) · [Chat routes](backend/routers/chat.py)
- Administrators can assign an exact academic email domain to each campus in the college catalog. Eligible students receive a rate-limited six-digit code through existing SMTP settings. The server stores a keyed digest and expires codes after ten minutes. Alternatively, students submit an ID image for administrator review. Evidence uses a private R2 prefix or a private local directory, and the API attempts to remove it after review. Keep any bucket-level expiration rule compatible with the review window. [Verification routes](backend/routers/users.py) · [Proof storage](backend/services/student_verification.py) · [Admin routes](backend/routers/admin.py)
- Verified students can restrict a post to students verified at the same campus. The shared post policy enforces the lock on originals and reposts, and feeds, media, notifications and squad access inherit the restriction. Public-only discovery excludes campus posts. [Visibility policy](backend/services/policy.py)
- Radar uses the request location or the configured city center. Counts are unique public post authors in the last hour. Map clusters show approximate cell centers and require at least two distinct authors per cell. Nearby posts and currently open offers are distance-sorted. Offer publishers can attach a rounded device location from the offer editor. Unknown or inactive service areas get recent public activity and active offers without distance labels. [Radar](backend/routers/radar.py) · [Hotspot screen](frontend/src/screens/HotspotScreen.tsx)

### 5.7 Flash Deals, QR wallet and payment settlement

1. A verified partner opens Business Deals from their profile. The app requests device location and submits `POST /deals` with coordinates, discount, radius, UTC expiry and claim capacity. The API checks the nearest configured launch city and rejects inactive areas. Expiries are capped at seven days and venue radii at 10 km.
2. Nearby discovery still uses location. A WhatsApp share opens the deal by ID via `GET /deals/{deal_id}`. An authenticated user taps Claim Deal, and `POST /deals/{deal_id}/claim` issues their wallet QR pass in the same transaction as the stock decrement and merchant notification. Repeating a claim returns the existing pass.
3. The wallet displays a QR from the signed random claim token. The owning business scans it and calls `POST /deals/redeem`. The API verifies the signature and ownership, then conditionally stamps `redeemed_at` once. The business and student views refresh on focus and every ten seconds while focused. Claim and redemption transactions also write Activity notifications for the business and pass holder, respectively. Staff can refresh commerce totals for succeeded live PayU payments, active deals and completed redemptions.
4. Checkout reads server prices, sends the selected plan and phone to `POST /payments/payu/initiate`, then opens an expiring signed browser handoff. The server posts a SHA-512 signed request to PayU Hosted Checkout. `/webhook` and the browser `/return` validate the reverse hash and persisted transaction fields. Live success additionally requires confirmed capture from the PayU Verify Payment API. A transaction updates the payment and extends Pro by 30 days or applies the boost. Test entitlements are separate from live entitlements and revenue. The app verifies status with the API after browser return.
5. Admin-only queues handle Student ID and business decisions. Launch-city toggles are audited. Staff can read commerce totals.

[Deals API](backend/routers/deals.py) · [PayU API](backend/routers/payments.py) · [PayU protocol](backend/services/payu.py) · [Wallet](frontend/src/screens/DealsScreen.tsx) · [Scanner](frontend/src/screens/DealScanScreen.tsx) · [Checkout](frontend/src/screens/PayUCheckoutScreen.tsx) · [Admin API](backend/routers/admin.py)

**Asynchronous and event-driven behavior.** Recovery mail runs as a FastAPI background task inside the API process. Video is offloaded to a thread pool within an upload request. Chat uses ping/pong and client HTTP resync. The broker delivers local events in-process and, with Redis configured, relays them to other workers through a deployment-scoped Pub/Sub channel. Pub/Sub is best effort and has no history. UnreadContext polls every 15 seconds while active and refreshes on foregrounding. Inbox polls every 6 seconds and TrendingPill every 60 seconds. Staging startup applies migrations under a PostgreSQL advisory lock. Engagement and rate bucket pruning are request-driven. The source has no registered cron or external queue worker. PayU delivers signed form webhooks. The deploy script makes an outbound Render hook call and polls readiness. [Mail task](backend/routers/auth.py) · [Upload](backend/routers/posts.py) · [Unread context](frontend/src/context/UnreadContext.tsx) · [Inbox](frontend/src/screens/InboxScreen.tsx) · [Trending](frontend/src/components/TrendingPill.tsx) · [Engagement](backend/services/engagement.py) · [Throttling](backend/services/security.py) · [Deployment hook](deployment/deploy-staging.cjs)

### 5.8 Pulse and polls

- Pulse attaches verified media through the existing upload grant flow. Private-account visibility, blocks and expiration apply to both the strip and media access. View receipts do not extend the expiration.
- Free-form posts accept up to four signed photo grants or one short video. Quotes keep the original visibility checks. Polls store one vote per account and notify the author at voter milestones.
- Native push registration requires an Expo project ID via `EXPO_PUBLIC_EAS_PROJECT_ID` or EAS config, and configured FCM/APNs credentials. The API sends best-effort generic alerts after a notification commits when `EXPO_PUSH_ACCESS_TOKEN` is set. The HTTPS post and deal links require hosting at `wson.app` and valid app association files for native routing.

### 5.9 Campus Buzz and Hotspot

- `GET /campus/buzz` scores public activity by verified actor campus. It counts three points per distinct actor, two per take and one per current vibe in the trailing two hours. Rank changes compare the previous two-hour window. Historical reactions with unknown timestamps are excluded. The Home pill polls while focused and overlays the feed only when the leading campus changes. [Ranking](backend/services/campus_buzz.py) · [Home pill](frontend/src/components/CampusBuzz.tsx)
- With `EXPO_PUSH_ACCESS_TOKEN` configured, the API checks Buzz every five minutes. It can alert users whose campus lost the lead or users at other campuses when the winner surges. It sends at most one alert per verified user per day between 9 a.m. and 9 p.m. India time. Delivery is best effort. [Push](backend/services/push.py) · [Migration](backend/migrations/versions/0018_campus_buzz.py)
- Hotspot shows approximate activity cells on the native map, uses its provider for landmark labels, and opens a solo QR pass sheet from a deal pin. Web and Android builds without a map key show the same offers and nearby content as a list. [Radar API](backend/routers/radar.py) · [Hotspot](frontend/src/screens/HotspotScreen.tsx)

### 5.10 Interactive post attachments

- A post accepts one optional Poll, Duel, Rate or Ask attachment alongside text and media. Duels reuse the two-option poll vote flow. Rate and Ask use editable per-account responses. Ratings expose aggregate scores after the viewer rates. The answer deck prioritizes the viewer and followed accounts, then recent visible answers. Mutating endpoints apply the same visibility rules as the post. [Attachment routes](backend/routers/post_prompts.py) · [Migration](backend/migrations/versions/0019_post_widgets.py)

### 5.11 Ping privacy and media

Direct Pings use a canonical participant pair. The recipient's privacy setting applies to both send routes. A new sender outside the recipient's accepted Sync circle starts a request. Accept moves it into the inbox, Delete declines it, and Block hides the pair, prevents further delivery, and broadcasts a generic revocation so an open thread clears immediately. HTTP polling revalidates access when the socket is unavailable. Ping privacy can be saved alongside other profile edits. Existing legacy threads remain readable. Campus-only requires verified membership in the same campus.

Vanish Mode applies to new Pings. Those messages become inaccessible after 24 hours, and the background sweep removes expired contents and private media while preserving message IDs for retry deduplication. View-once photos are consumed atomically by the recipient and are unavailable through the regular media URL. Voice attachments are server-validated and capped at 15 seconds. The API keeps chat media private in R2, with local storage for development. Streaks count consecutive UTC days on which both participants sent a Ping.

[Chat API](backend/routers/chat.py) · [Migration](backend/migrations/versions/0020_ping_threads.py) · [Chat screen](frontend/src/screens/ChatScreen.tsx)

## 6. External Integrations & Environment Variables

Process variables override the ignored `backend/.env`. Expo public variables are client build inputs. Keep secrets in process configuration or the appropriate CI secret store. “Y (scope)” means required only in the named workflow. [Backend example](backend/.env.example) · [Config loader](backend/config.py) · [Frontend example](frontend/.env.example) · [Expo config](frontend/app.config.js) · [Client config](frontend/src/config.ts)

| Variable Name | Purpose | Required (Y/N) | Impact if Missing |
| --- | --- | --- | --- |
| `DATABASE_URL` | SQLAlchemy URL | Y | Runtime configuration fails. Hosted modes require PostgreSQL; staging uses the direct `wson_staging` database with TLS |
| `SECRET_KEY` | HMAC JWT signing and rate-bucket hashing | Y | Runtime configuration fails. Hosted modes require a random key of at least 32 characters |
| `APP_ENV` | Runtime mode | N; Y for staging launcher | Defaults to `development`. Staging launcher refuses other modes |
| `JWT_ALGORITHM` | Approved HMAC algorithm | N | `HS256` default, also accepts HS384/HS512 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token TTL | N | 60 minutes |
| `CORS_ORIGINS` | Comma-separated browser origins | Y for production and staging without Render fallback | Development defaults to `http://localhost:8081`. Hosted mode requires HTTPS origins |
| `RENDER_EXTERNAL_URL` | Default staging CORS origin | N when CORS is explicit | Staging requires explicit alternatives when absent |
| `UPLOAD_DIR` | Upload storage or staging scratch | N | Defaults to `backend/uploads`. Render uses ephemeral `/tmp/wson/uploads` |
| `R2_BUCKET_NAME` | Private R2 bucket for new media | N | Falls back to local files |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | R2 S3 endpoint identity and scoped credentials | Y when bucket is configured | Runtime rejects partial R2 configuration |
| `R2_PUBLIC_CDN_URL` | Reserved CDN origin for public assets | N | Protected media is always served through the authenticated API |
| `PAYU_MERCHANT_KEY`, `PAYU_MERCHANT_SALT` | Hosted Checkout credentials | Y for PayU | Checkout is unavailable |
| `PAYU_ENV` | `test` or `live` endpoints and separate entitlements | N | Defaults to test. Staging only accepts test |
| `PAYU_PUBLIC_BASE_URL` | Public HTTPS API origin for browser handoff and callbacks | Y for PayU | Checkout is unavailable |
| `PAYU_PRO_AMOUNT_INR`, `PAYU_BOOST_AMOUNT_INR` | Server-defined INR prices | Y per enabled plan | Checkout for that plan is unavailable |
| `REDIS_URL` | Optional Redis broker for cross-worker chat events | N | Delivery stays in the local worker |
| `SMTP_HOST`, `MAIL_FROM` | Recovery mail host and sender | Y for recovery | Recovery endpoint returns 503 |
| `SMTP_PORT` | STARTTLS connection port | N | Port 587 |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | Optional SMTP authentication | N, provider-dependent | An empty username skips SMTP login |
| `PORT` | Container launcher and health-check port | N | Port 8000 |
| `RENDER_SERVICE_ID`, `RENDER_GIT_COMMIT` | Liveness service identity and readiness revision | Y for automated deployment proof | Fields are null without them; deployment automation cannot establish matching service/revision |
| `WEB_CONCURRENCY` | Render Blueprint declaration | N for this launcher | Launcher passes `--workers 1` explicitly |
| `EXPO_PUBLIC_API_URL` | Client HTTP origin and derived WebSocket origin | Y for signed staging preflight | Release defaults to the Render staging HTTPS origin when omitted. Development falls back to host discovery and port 8000 |
| `EXPO_PUBLIC_API_HOST` | Development API hostname fallback | N | Expo host URI or localhost |
| `EXPO_PUBLIC_APP_ENV` | Staging wake/retry behavior | N if Expo extra sets staging | Otherwise staging behavior is disabled |
| `GOOGLE_MAPS_ANDROID_API_KEY` | Native Android Google Maps setup | N | Falls back to an existing Expo config key or shows the standalone Android map fallback and disables pin selection |
| `WSON_ANDROID_TEST`, `WSON_ANDROID_STAGING` | Expo Android build mode flags | N in normal development | Build wrappers set these to select application identity, staging plugin and related settings |
| `WSON_ANDROID_VERSION_CODE` | Staging Android release version | Y for staging APK | Build fails without a valid positive version code. CI supplies run number |
| `WSON_ANDROID_KEYSTORE_PATH` | Temporary Gradle signing-store path | Y inside staging Gradle build | Release signing cannot use the identity. Wrapper supplies path |
| `WSON_ANDROID_SIGNING_PASSWORD` | Signing enrollment/decryption and Gradle password | Y for staging signing/build | Signing script or build fails |
| `ANDROID_HOME` / `ANDROID_SDK_ROOT` | Android SDK selection | Y for APK build, either variable | Build wrapper stops |
| `WSON_STAGING_ENABLED`, `WSON_STAGING_API_URL` | Opt-in gate and HTTPS staging origin | Y for staging build/deploy | Missing gate stops execution; missing origin fails staging validation |
| `WSON_STAGING_RENDER_SERVICE_ID`, `RENDER_STAGING_DEPLOY_HOOK` | Match approved Render service and authorize deploy | Y for staging deploy | Deploy script stops before requesting a mismatched or unconfigured deployment |
| `GITHUB_SHA` | Intended backend deploy ref and APK commit metadata | Y for deploy, N for APK | Deploy rejects missing SHA. APK metadata can contain null |
| `WSON_STAGING_DATABASE_URL`, `WSON_STAGING_TEST_PASSWORD` | GitHub staging-account workflow secrets | Y for noninteractive account bootstrap | Workflow cannot connect or create assigned accounts. DB secret maps to `DATABASE_URL` |
| `WSON_STAGING_MAPS_ANDROID_KEY` | GitHub secret mapped to Maps config | N | Staging APK builds without configured Android map selection |
| `WSON_DEV_DB_PASSWORD`, `WSON_DEV_SECRET_KEY` | Compose dev stack credentials | Y for Compose | Required interpolation fails |
| `WSON_TEST_DATABASE_URL` | Isolated PostgreSQL test target | N | SQLite API suite runs and PostgreSQL-specific cases skip |
| `WSON_TEST_STATE_DIR` | Private test harness state location | N | Harness uses sibling `.wson-test` directory |
| `WSON_TEST_SECRET_KEY`, `WSON_TEST_DB_PASSWORD`, `WSON_TEST_PASSWORD` | Overrides for isolated test harness credentials | N for harness | Harness generates values when creating state. Direct `seed_test_accounts.py` needs its prescribed test password |
| `WSON_CHROMIUM_PATH`, `WSON_CHROMIUM` | Executable overrides for browser scripts | N | Scripts use system or Playwright Chromium depending on the runner |
| `WSON_UI_ARTIFACT_DIR` | Browser design preview directory | N | `/tmp/wson-ui-artifacts` |
| `CI`, `EXPO_OFFLINE`, `EXPO_NO_TELEMETRY`, `EXPO_NO_DOTENV` | Expo/CI execution switches supplied by test and build commands | N | CLI defaults apply |
| `JAVA_HOME`, `GRADLE_USER_HOME` | JDK selection and optional Gradle cache location for local Android builds | N when tool defaults work | Java resolves through the host toolchain and Gradle uses its default user directory |
| `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_TLS`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH` | Docker CLI connection overrides | N | The private test harness filters these and selects its local Unix socket explicitly |
| `proxy_ca` | Optional Docker BuildKit CA secret mount for pip | N | Uses pip's standard trust configuration |

Database TLS is configured through the URL and staging configuration. Neon endpoints are upgraded to `verify-full` with a trust root. SMTP uses STARTTLS with the default verifying SSL context. Location permission and reverse geocoding run on the Expo client. The web map adapter displays a fallback and keeps the real activity list. Static Expo configuration lives in `app.json`. `app.config.js` composes Android identity and signing plugin selection, `android.config.googleMaps.apiKey`, and the `extra.nativeMapsConfigured`, `extra.appEnvironment`, and `extra.apiOrigin` fields. The API derives staging identity from runtime mode and provider metadata. PayU is opt-in. Configure the merchant webhook as `POST /payments/payu/webhook` on the public HTTPS API origin. Use PayU test keys for sandbox checkout. [Staging runtime](backend/config.py) · [Mail transport](backend/services/mail.py) · [Map adapter](frontend/src/components/NativeMap.web.tsx) · [Staging deployment](render.staging.yaml) · [Android CI](.github/workflows/wson-android-staging.yml) · [Account CI](.github/workflows/wson-staging-accounts.yml) · [Test harness](deployment/test_environment.py)

## 7. Local Development, Build & Deployment

Use Python 3.12, Node 22 as in CI, PostgreSQL 16 for the supported local database path, and FFmpeg/ffprobe for video. Run from the checkout root unless a block changes directory. Use a dedicated local PostgreSQL database and separately provision an isolated PostgreSQL test database if required. [CI](.github/workflows/wson-ci.yml) · [Development runbook](deployment/README.md)

```sh
python3.12 -m venv venv
. venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
(cd frontend && npm ci)
```

Set a valid local `DATABASE_URL` and random `SECRET_KEY` in ignored `backend/.env` using the example, or export them in the API shell. Apply migrations before serving requests. Use `upgrade head` against a fresh local database or a known Alembic-managed database. The deployment runbook calls for inspecting an unknown legacy schema before any stamping.

```sh
python -m alembic -c backend/alembic.ini upgrade head
python -m alembic -c backend/alembic.ini check
(cd backend && python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload --no-access-log)
```

In another terminal, use an API origin reachable from the browser or device. For a physical device use the reachable host, change the local API bind address as needed, and configure browser CORS separately if using a different web origin.

```sh
cd frontend
EXPO_PUBLIC_API_URL=http://localhost:8000 npm run web
# Standard Expo dev launcher:
EXPO_PUBLIC_API_URL=http://localhost:8000 npm start
```

For the Compose alternative, export random `WSON_DEV_SECRET_KEY` and URL-safe `WSON_DEV_DB_PASSWORD` first. It starts the database, runs migrations, then exposes the API on host loopback.

```sh
docker compose -f deployment/compose.dev.yml up --build
curl -fsS http://localhost:8000/health/ready
```

Use the trusted role CLI from `backend/` after normal signup, with the API's database configuration and an actual operator reason.

```sh
(cd backend && python manage_admin.py --username NAME --role admin --reason 'Initial operator bootstrap')
```

**Tests and build checks.** Run the backend suite without `WSON_TEST_DATABASE_URL` for SQLite and repeat with that variable set to the isolated test URL for PostgreSQL. Browser tests need Chromium and the notification smoke test also needs installed frontend packages.

```sh
python -m pytest backend/tests -q
python -m playwright install --with-deps chromium
python backend/tests/admin_browser_smoke.py
python backend/tests/notifications_browser_smoke.py
python -m pip_audit -r backend/requirements.txt --progress-spinner off --vulnerability-service pypi
(cd frontend && npx tsc --noEmit && npm test && npm audit --omit=dev --audit-level=high)

docker build -f backend/Dockerfile -t wson-api:local .
python backend/tests/container_smoke.py --image wson-api:local
python backend/tests/staging_container_smoke.py --image wson-api:local

(cd frontend && EXPO_PUBLIC_API_URL=https://api.example.invalid CI=1 EXPO_NO_TELEMETRY=1 \
  npx expo export --platform android --output-dir /tmp/wson-android --max-workers 2)
```

The example export verifies JS/asset bundling. A usable release bundle needs the actual HTTPS API. The API image's default command is staging-specific. Compose overrides it for development. Android workflows install Java 17, platform 36, build-tools 36.0.0 and NDK 27.1.12297006. From `frontend/` the two documented artifact paths are:

```sh
npm ci
npm run android:apk
# When the staging origin, activation, signing identity and version code are configured:
npm run staging:preflight
npm run android:staging
```

The test builder generates a standalone, non-debuggable `com.wson.testing` APK at `artifacts/wson-test-arm64.apk` using the bundled test signing key. It embeds JavaScript and assets and uses the supplied HTTPS API. The staging builder requires a usable staging API and the encrypted signing identity. It runs Expo prebuild, assembles a non-debuggable `com.wson.staging` ARM64 release, verifies signature/manifest and bundled JS, then writes `artifacts/wson-staging-arm64.apk`, a SHA-256 file, and build metadata. Android projects are generated and ignored. The private device runbook also lists CMake 3.22.1 and the ADB reverse workflow. [Test APK build](frontend/tools/build-android-test.cjs) · [Staging build](frontend/tools/build-android-staging.cjs) · [Signing](deployment/android/README.md)

**Hosted staging.** The checked-in Render Blueprint targets `feature/wson-foundation`, runs one Free Docker service with automatic deploy off, and uses the direct Neon database. Configure a private R2 bucket for persistence across replacements. Local files on Render are ephemeral. The staged backend workflow runs validation before the gated deployment script. That script validates the target origin and service identity, requests a specific commit and waits for the revision to appear in readiness. Startup applies migrations before exposing a single API worker. The repo documents staging and production safeguards separately. [Render Blueprint](render.staging.yaml) · [Staging launcher](backend/staging_start.py) · [Deploy workflow](.github/workflows/wson-staging-backend.yml) · [Staging runbook](deployment/STAGING.md)

## 8. Known Gotchas, Tech Debt & "Do Not Touch" Zones

**Observed gotchas.**

- A tracked-source marker search for `TODO`, `FIXME`, and `HACK` in Python, JS/TS and workflow sources found no matches. Workarounds are documented inline, especially Metro patching, compatibility routes, and legacy media handling. [.github/workflows/](.github/workflows/) · [Metro adapter](frontend/tools/metro-image-size-compat.cjs) · [Notifications compatibility route](backend/routers/notifications.py) · [Media serving](backend/routers/media.py)
- The Metro postinstall checks for Metro `0.83.3`, then patches its asset loader to pass bytes to `image-size` `2.0.3`. It fails if either the version or expected upstream source shape changes. Review the adapter and run asset regression tests when updating Expo/Metro. The native build scripts also preserve npm scripts around Expo prebuild's rewrite. [Metro adapter](frontend/tools/metro-image-size-compat.cjs) · [Asset tests](frontend/tests/metroAssets.test.mjs) · [Staging build](frontend/tools/build-android-staging.cjs)
- Object storage and SQL have separate durability boundaries. Publication rolls back SQL and attempts compensating removal of uncommitted final objects. Abandoned direct uploads can remain under `pending/`; give that prefix an R2 expiration lifecycle and clean expired local pending files operationally. Configure bucket CORS for the Expo web origin and Content-Type on signed PUTs. Keep the bucket private and scope credentials to it. The R2 client uses explicit R2 credentials independently of the host AWS profile. Legacy multipart uploads use expiring receipts and retain staged files until attachment or operational cleanup. [Post media service](backend/services/post_media.py) · [Post router](backend/routers/posts.py)
- The legacy `likes` table and the active `post_reactions` table are coupled by the reaction and praise routes. Notifications and decorated response counts depend on those paths. Both `/notifications` and `/notifications/` are registered for APK compatibility. [Post router](backend/routers/posts.py) · [Notifications router](backend/routers/notifications.py)
- The checked-in Codex environment actions reference a Windows checkout. Local shell setup should use this checkout's actual root. Legacy `fix_db.py` and `reset_db.py` exit with Alembic guidance. [Codex actions](.codex/environments/environment.toml) · [Legacy schema tool](backend/fix_db.py) · [Legacy reset tool](backend/reset_db.py)

**Change-sensitive zones.**

- Preserve the same visibility contract across list, detail, aggregates, comment/repost access, notifications and authenticated media. Treat `services/policy.py`, `routers/posts.py`, `routers/users.py`, `routers/community.py`, `routers/notifications.py` and `routers/media.py` as a change set when editing that contract. [Policy](backend/services/policy.py) · [Privacy/security tests](backend/tests/test_security_foundation.py) · [Notification tests](backend/tests/test_notifications.py)
- Preserve native secure-token storage, web in-memory sessions, and the session-version checks shared by HTTP and WebSocket. Keep signing identity, package IDs, version codes, HTTPS origin checks, direct database access and startup locking aligned across staging config, scripts and workflows. Changes to the staging signing identity affect app update compatibility. [Auth context](frontend/src/context/AuthContext.tsx) · [Chat router](backend/routers/chat.py) · [Build config](frontend/app.config.js) · [Signing](deployment/android/README.md) · [Staging startup](backend/staging_start.py)
- Follow the frontend instructions for immutable teal brand tokens, semantic theme colors, account category icons and server-controlled verification. Home intentionally omits the removed “Campus & local +” panel. [Frontend instructions](frontend/AGENTS.md) · [Design tokens](frontend/src/design/tokens.ts)

**Top three refactoring priorities before major feature growth.**

1. Extract post/media and community mutations into transaction-scoped use cases. Specify when content, notifications, and engagement commit together. Give upload attachment and orphan cleanup explicit lifecycle rules. This would unify signed uploads and compatibility receipts and add automated orphan reconciliation.
2. Make visibility and permission decisions reusable at each resource boundary, with parity tests for list/detail/count/media and original-versus-shoutout access. The shared post helpers already exist, while notification, profile, and admin flows have resource-specific rules that need to stay aligned.
3. Keep HTTP chat persistence/idempotency and reconnect behavior as the contract, and add durable event delivery only if required by product guarantees. The current Redis broker enables cross-worker delivery, while history reconciliation covers subscriber gaps.
