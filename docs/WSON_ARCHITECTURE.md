# WSON architecture

Expo / React Native TypeScript mobile client → authenticated FastAPI REST API and chat WebSocket → SQLAlchemy / PostgreSQL. The inherited app uses local uploaded image files and polling with optional socket events. Keep database migrations explicit, separate application startup from schema changes, and keep secrets outside Git.

Security rules belong in shared backend policy helpers and server authorization, never only in screen visibility. Administrative roles are separate from account type and commercial plan. Account suspension, password changes, and recovery must invalidate bearer sessions. Recovery tokens must be random, short lived, stored only as a digest, single use, and delivered over a verified email channel.

The web admin client is served from the API origin with restrictive security headers. It must use authenticated, role-checked endpoints and auditable mutation transactions. It must not store tokens persistently in browser storage or render user content as HTML.

Future work: durable multi-worker event delivery, private object storage, measured feed pagination/index tuning, eight-second video processing, community/campus domain models, secure mobile storage and background notifications. Changes are tracked in `WSON_IMPLEMENTATION_TRACKER.md`.

Current schema revisions: `0001` legacy baseline, `0002` security/admin foundation, `0003` idempotent messaging. New private follows enter `follow_requests`; acceptance creates a `follows` edge. Symmetric blocks remove follow edges and pending requests and deny cross-user reads/writes. Post visibility checks include the original Shoutout owner, suspension and moderation state. Mobile event handling merges incremental updates and uses bounded REST snapshots to heal missed process-local events. Native bearer storage uses SecureStore; startup validates the stored token before restoring navigation.

Community domain (`0005`): `catalog_items` supplies canonical college/category/place IDs; `community_entries` represents typed discussions, reviews, projects, collaborations, events, services, opportunities and offers; `community_replies` supplies discussion threads. Entries inherit account privacy, blocks, suspension and moderation policy. College review uniqueness uses a partial unique index for nonremoved reviews. User removal is distinct from moderator hiding, so moderators cannot restore a user-deleted entry. Admin catalog edits are soft archives to preserve references. `platform_config` contains only a banner and community-publishing switch. `subscription_plans` has draft/archived states only; neither commercial plans nor configuration can activate billing or verification.


Reactions/removal (`0006`) keep the existing praise graph for engagement and legacy compatibility, with one optional typed reaction per actor/post. Post/comment removal uses explicit tombstones so saved posts, replies, notifications and Shoutouts keep valid references while private/deleted content is excluded by shared policy. `0007` separates a follow edge from an owner-approved private-access grant. Legacy edges are retained, not silently trusted as consent; private owners receive review requests. Public-to-private changes do the same. Only owner acceptance grants private access. Private grants participate consistently in content access, profile/follow-list access, counts, discovery and messaging-circle checks.

Mobile cold screens use React Navigation's `getComponent` to defer module initialization; the timeline uses bounded pages and a virtualized list, video decoding is explicit-play, and unread/socket refreshes are stable and foreground-aware. These are implementation changes, not a measured startup/scroll performance certification.

## Daily engagement and saved campus records

Migrations `0008`–`0011` add private community bookmarks, daily activity/known registration cohorts, explicitly published business contact text and campus notification targets. Bookmarks are never a permission grant. Lists, highlights and notifications reapply the same current content policy. Highlight records are real open records; expired listings and past events are excluded.

`activity_days` stores `(user_id, UTC day, kind)` once, with no payload, device ID, session ID, location, email or content. Foreground clients send at most a daily heartbeat per session; actual API operations record allowlisted useful actions. Consequently DAU measures observed foreground use, not background badge polling. Ninety-day pruning runs on ingestion; disconnected/inactive installations are not tracked. Admin aggregates exclude inactive accounts for activity/retention and suppress retention cohorts below five. Exact-day cohorts include only known post-instrumentation registration dates that have matured through that day; legacy dates are not backfilled. This is not anonymous source data, so access, retention and erasure remain operator responsibilities.

## Free cloud staging and standalone APKs

`render.staging.yaml` defines only a Render Free web service; no Render database/disk/paid plan. The owner supplies a direct, separate Neon `wson_staging` connection through secrets. Neon hostname verification uses system CA trust, migrations use direct-session advisory locks, and a small recycled connection pool accommodates free compute sleeping. No paid shell is required: explicit GitHub initialization plus audited Neon SQL Editor role grants provide browser-only operations.

Migration `0012` adds private BYTEA `media_blobs` linked to `media_assets`. Validated images/transcoded videos commit transactionally before temporary Render files are removed. A PostgreSQL advisory transaction lock serializes aggregate quota checks; shared media is capped at 100 MiB (configurable downward), with 507 on exhaustion and no automatic deletion. Existing authorization precedes reads; video ranges and audited staff review work from the same private bytes. DB data outlives Render container recreation. This bounded prototype tradeoff consumes Neon database storage/transfer and is not production object storage. Legacy local media remains readable only where its original files still exist; it is not silently migrated.

The `com.wson.staging` release variant retains the approved artwork and stable encrypted signer. It bundles Hermes/JS and only the public HTTPS API origin. Free-host wake-up uses bounded GET-only probes in app/admin/CI, with transient-credential preservation and user retry. It never replays a mutation or adds an external keep-alive job. Free quotas/sleep preclude an always-on/SLA claim. See `deployment/STAGING.md`.

## Frontend API layer and feedback

`frontend/src/api` is the only HTTP surface. `createClient.ts` (React Native free, unit tested) builds the axios instance: relative paths, timeout, active-token injection (an explicit Authorization header wins, used while validating a token before it becomes the session), the staging wake gate, bounded read retries and a single 401 session clear. `policy.ts` holds the pure retry and error-message rules; `connectivity.ts` is a reachability store fed by real traffic. Screens never import axios directly.

`frontend/src/feedback` provides toasts, the offline notice and the root error boundary in one bottom stack placed above the measured tab bar (`bottomInset.ts`). `hooks/usePostActions.ts` is the single implementation of praise/save/react/delete/repost/share/report for all feeds; pure list updates live in `src/posts`.
