# WSON architecture

Expo / React Native TypeScript mobile client → authenticated FastAPI REST API and chat WebSocket → SQLAlchemy / PostgreSQL. The inherited app uses local uploaded image files and polling with optional socket events. Keep database migrations explicit, separate application startup from schema changes, and keep secrets outside Git.

Security rules belong in shared backend policy helpers and server authorization, never only in screen visibility. Administrative roles are separate from account type and commercial plan. Account suspension, password changes, and recovery must invalidate bearer sessions. Recovery tokens must be random, short lived, stored only as a digest, single use, and delivered over a verified email channel.

The web admin client is served from the API origin with restrictive security headers. It must use authenticated, role-checked endpoints and auditable mutation transactions. It must not store tokens persistently in browser storage or render user content as HTML.

Future work: durable multi-worker event delivery, private object storage, measured feed pagination/index tuning, eight-second video processing, community/campus domain models, secure mobile storage and background notifications. Changes are tracked in `WSON_IMPLEMENTATION_TRACKER.md`.

Current schema revisions: `0001` legacy baseline, `0002` security/admin foundation, `0003` idempotent messaging. New private follows enter `follow_requests`; acceptance creates a `follows` edge. Symmetric blocks remove follow edges and pending requests and deny cross-user reads/writes. Post visibility checks include the original Shoutout owner, suspension and moderation state. Mobile event handling merges incremental updates and uses bounded REST snapshots to heal missed process-local events. Native bearer storage uses SecureStore; startup validates the stored token before restoring navigation.
