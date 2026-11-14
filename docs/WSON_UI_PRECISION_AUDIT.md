# WSON mobile UI precision audit — 14 November 2026

## Scope and inventory

Existing Expo / React Native / TypeScript application, React Navigation tabs and stacks, semantic light/dark theme, Ionicons and Lucide. Existing dependencies and navigation retained. Reviewed shared controls and all 22 screen implementations: Home; composer; Explore; Hotspot/map and area detail; community list/detail; topic feed; own/other profile; edit profile; followers/following; Activity; inbox/conversation; post/comments; login/signup/recovery/onboarding; settings/safety; free introductory business plan selection. Profile alias uses the same implementation.

## Findings and corrections

- Post actions mixed counter/glyph geometry and could wrap Save onto an orphaned row. Shared PostAction fixes icon baselines, compact display counts with full accessible counts, minimum targets and deliberate responsive columns.
- Arbitrary gaps, headings, control dimensions and avatar sizes varied between screens. Central tokens now define role sizes, typography, spacing and radii. Feed/list avatars are 40, profile avatars 88, ordinary action icons 24, identity metadata 16, controls at least 48, prominent submit controls 56. Existing brand colors are unchanged and remain locked by WSON_BRAND.md.
- Shared input and touchable minimums now survive undersized caller styles. Nested text inherits its parent's typography; body text scales while icon glyph geometry remains fixed.
- Profile header had double gutters, mismatched fallback/image avatars and compressed statistics. One 16-point gutter, matched avatars, responsive statistics, square grid tiles and bounded text previews replace these inconsistencies. Long identity text can shrink/wrap. Profile menus are bounded, scrollable and respect insets.
- Reply banners were absolutely positioned over the comment area. They now participate in layout with a named cancellation action. Removed artificial list footer space.
- Composer attachments now share icon frames/labels; large text uses two columns. Original image aspect ratios and non-destructive previews remain intact.
- Header/control spacing, empty-state gaps and form sizing are standardized. Message menus scroll within available height. Removed guessed top/footer offsets and duplicate tab-screen bottom safe-area padding. Stack screens retain bottom safe areas.
- Video close text now uses the visible theme link color. Community date/review controls can wrap; radio choices report checked state. Large text navigation retains accessible names while hiding crowded visible tab labels.

Purely visual work requires no API or database migration. No feature handlers were removed. Existing notification creation, recipient filtering, retry/read-state behavior and all original colors/category icons remain intact. No dependencies, hosting, secrets, signing, billing or production settings changed.

## Verification

- TypeScript and 31 client/build/layout/brand tests passed.
- Backend: 86 passed, two PostgreSQL-only tests skipped in the isolated SQLite run. No hosted database accessed.
- Actual Expo/API Chromium flows passed: 320-point light/dark Home, composer publication, reactions/save/comments, reply cancellation, search/profile/follow, persisted messaging, community/map fallback, settings/logout/recovery/business flows and Activity filtering/error retry/read state. Home checked at 360, 412 and 680 points too.
- Added bounding-box assertions for 48-point action targets, shared action baseline, square aligned profile tiles and non-overlapping reply/input. Small-height popup scrolling checked. Browser 200% text stress checks root overflow; native responsive decisions have unit coverage. CSS enlargement is not native Android fontScale verification.
- Android Hermes JavaScript/assets export passed. This is not a signed APK installation or physical-device acceptance.

## Manual acceptance still required

Install the existing standalone APK build on Android. Check native 100/130/200% font settings, TalkBack focus/readout, gesture/navigation safe areas and display cutouts, keyboard/IME and rotation, gallery/video/native map behavior, long names/translations and real media. Browser checks cannot certify those behaviors. No physical Android/iOS test or iOS build was performed. Existing GitHub Actions standalone APK process is preserved.

Preview fixtures in ui-previews are generated from isolated test accounts, not production users. Browser fixtures are review aids, not screenshots from a phone.
