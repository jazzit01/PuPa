# Android UX audit and staged redesign

Starting point: feature/wson-foundation, 58ce761. No backend/API/schema, Render, secret, signing or icon change is required.

## Inventory and structure

Five tabs remain Home (For You / Following), Explore (people, businesses, colleges, places, topics, opportunities), Create (text/photo/video/place), Hotspot (aggregated activity) and Profile (posts, media, saved and business details).

Supporting screens: PostDetails/comments, UserProfile (reuses Profile; UserProfileScreen is an alias), FollowList, EditProfile, Activity/Notifications, Inbox, Chat, Login, Signup, ForgotPassword, Onboarding, Settings, Safety, SelectPlan (free introduction), Community, CommunityDetail, TopicFeed and HotspotArea. This covers all 22 screen implementations and the profile alias; existing route names and feature contracts remain intact.

## Findings

Expo 54 / React 19 / RN 0.81, React Navigation stack + five bottom tabs. Shared PostCard, protected MediaImage, PostVideo, CampusHighlights, TrendingPill, community fields and native/web map adapters already exist. Reuse React Navigation, safe-area context, Ionicons/Lucide and AsyncStorage; no new dependency.

Nearly 10,000 UI lines use screen-local StyleSheets and inline color literals. Promotional hero cards and statistics compete with content on Explore, Activity, Inbox and the composer. Large radii, decorative shadows, inconsistent typography and teal/green/pink shades fragment the visual language. Feed items are boxed; action rows and long identities can overflow 320px. Several icon targets lack names or 48dp targets. Android top spacing is hardcoded; module-level Dimensions do not follow rotation. The composer is neither scrollable nor keyboard-safe, forces a 4:3 picker crop, and renders fixed-height image previews. Other screens need consistent safe areas, keyboard dismissal and scroll feedback. No coherent dark palette exists.

Existing checks: 18 Node client/build tests, TypeScript, Android Hermes export, backend SQLite/PostgreSQL tests, API/container tests, and real Expo Activity browser smoke with isolated data. Extend tokens/contrast/media tests and narrow light/dark browser checks. Web checks approximate Android layout; no physical-device acceptance is implied.

## Stages

1. Semantic light/dark tokens, persisted appearance, reusable accessible controls/states, safe areas and navigation integration.
2. Flat text-first feed/post layout, compact discovery/profile hierarchy, keyboard-safe composer and nondestructive aspect-aware previews.
3. Compact message/activity lists and account forms, shared theme migration and read/error behavior preservation.
4. Community, business, safety, maps/topic/detail flows; consistent typography, spacing, touch targets and appearance controls.
5. Interaction/viewport/contrast/media regressions, existing backend/client checks and Android export; document limits and commits.

Brand: WSON's approved violet artwork informs a restrained violet accent; no external product logos or exact layouts are used. Preserve all actions and data; remove decorative presentation, not capabilities.

Notification diagnosis is already fixed in 1c6aa75: slashless list requests redirected to HTTP behind Render, blocked by Android, while the count endpoint worked. Both authenticated list routes, canonical client URL, recipient/self/read tests and actual Activity regression are retained and rerun.

## Stage 2 implementation

Home, shared PostCard/CampusHighlights/TrendingPill, composer, Explore, own/other profiles and profile editing now consume the shared theme. Feed posts use separators instead of raised cards, readable body text and wrapping action rows. Campus highlights collapse without removing their links/listings. Explore's promotional statistics panel is removed. Profiles start with text posts; the media grid remains available and uses responsive thirds. Bottom navigation has uniform icon sizing, no floating/shadowed action, theme colors and keyboard hiding.

Composer content scrolls inside keyboard avoidance, text is primary, empty/video-only publish states are corrected, and the media picker no longer forces a 4:3 edit. ContentImage reads loaded media dimensions and contains the original, including portrait/landscape previews; protected media authorization is retained. Avatar editing remains an explicit separate choice.

Validation: TypeScript and the real Expo/API Activity browser regression passed after migration; token contrast/media tests passed in stage 1. No physical-device claim. Narrow viewport and broader flow assertions follow in stage 5.

## Stage 3 implementation

Activity and Inbox now begin with compact filters/search, not promotional statistics. Activity's error/Retry state and confirmed read writes remain intact; Inbox adds persistent retry feedback rather than presenting failures as an empty mailbox. Chat uses themed readable bubbles, a named send action and truthful connection feedback. Login is scrollable/keyboard-safe, with autofill hints; signup and recovery use shared safe areas/inputs. Settings has local-only System/Light/Dark appearance controls and no marketing hero.

Changed Notifications, Inbox, Chat, Login, Signup, ForgotPassword, Settings and the shared AppearanceControl. TypeScript, all 20 client/build tests and the actual Expo/API Activity browser regression passed. Notification endpoints and message reconciliation/sending contracts are unchanged.

## Stage 4 implementation

Community listings/details, events/reviews/offers fields, onboarding, safety/follow requests, follow lists, post/comments, free business registration, topics, hotspot/area screens and video/map fallbacks now share the palette and controls. Form/list flows have one safe-area/keyboard frame. Hotspot carousel sizing follows viewport changes; the profile grid no longer freezes a startup width. Map presentation describes recent aggregated posts, not live tracking. Business registration remains explicitly free and verification independent.

Removed unused promotional styles, normalized round avatars and icon-only navigation labels, and used shared avatar/skeleton/header primitives in core flows. No new dependency, API contract, schema, hosted configuration, artwork or signing change.

Validation: TypeScript, all 20 client/build tests and the real Expo Activity browser regression passed. Native map tiles, Android IME behavior and hardware media selection still require device acceptance; web fallbacks are explicit.
