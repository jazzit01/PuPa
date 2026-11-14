# Feed refinement — 14 November 2026

Scope: Home composer entry, For You / Following selection, shared post headers and metadata, nested reposts, media presentation, engagement rows, inter-post spacing and bottom navigation. Main application header, artwork/logo, college/Hotspot pill and header actions were excluded; their implementation and styles are unchanged.

## Corrections

- Composer entry uses a regular body hierarchy rather than an extra-bold heading; 40-point symbol frame and 64-point minimum row remain comfortably tappable. Dedicated composer body now uses the same 16/24 body typography as published posts.
- Feed selectors use 16/24 semibold text, minimum 48-point targets and a teal underline so selection is communicated by shape as well as color. Labels wrap naturally at larger text settings.
- Post author identity gets the available width. Timestamp moves beside the secondary name instead of squeezing the primary username beside the options control. Empty metadata no longer reserves a margin. College/location text wraps within the row; avatars top-align consistently.
- Repost identity uses consistent gaps and wrapping, independent category icons, 16/24 content type and a single inset border. Removed obsolete fixed media height. Original contain/aspect-ratio loading and protected media handling remain unchanged; no image editing/cropping added.
- Engagement glyphs stay 24 points with a common top baseline and centered tabular counters. Feed-only geometry removes excessive vertical padding while preserving 48-point minimum targets. Actions without a count no longer render a dummy counter. Large text can increase row height and existing responsive columns remain intact.
- Post top/bottom spacing is 12/4 rather than symmetrical 16/16 in addition to the action row, reducing stacked whitespace without shrinking avatars or text.
- Reaction summaries now align with the 16-point content gutter. Bottom tabs retain Home / Hotspot / Create / Search / Profile, fixed 24-point glyphs, a consistent caption line-height and minimum 48-point items; React Navigation continues handling bottom safe insets. Labels stay below icons on wider screens.

All callbacks, accessibility values, reactions, long-press, saving, reposting, sharing, deletion/options, image double-tap, navigation routes and API contracts are retained. Teal branding and light/dark palette are unchanged. No backend, schema, hosting, secrets, dependencies or signing changes.

## Verification

TypeScript, 31 client tests and Android Hermes/assets export passed. Expanded isolated Expo/API browser regression validates 48-point actions, shared icon baselines and centered counters, all original interactions, and real nested reposts at 320/360/412/680-point widths. Portrait image contain behavior remains checked. No lint script exists in this package; TypeScript and diff whitespace checks were used.

Before/after feed-only preview crops exclude the main header. The before image is the prior committed browser fixture, not the user's physical Android screenshot; account data/order/timestamps can differ. Browser screenshots and layout checks are not physical Android acceptance. Native large-font settings, TalkBack, keyboard, display cutouts, real image/video and standalone APK installation still require phone verification.

[Before](ui-previews/feed-before-320.png) · [After](ui-previews/feed-after-320.png)
