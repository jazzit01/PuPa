# WSON UI component rules

Use tokens.ts for spacing, dimensions, typography, radii and semantic palette roles. Original colors are immutable: see ../../../docs/WSON_BRAND.md. Preserve light/dark behavior and independent category/verification icons.

Use shared Text/TextInput/TouchableOpacity and IconButton. Interactive targets are at least 48 points on both platforms; visible icon artwork can be smaller. Action icons are 24, metadata 16, feed/list avatars 40 and profile avatars 88. Use Icon for Ionicons so Android font padding and user font scaling do not distort glyph geometry. Text continues to respect accessibility scaling; nested text inherits typography.

PostAction keeps action baselines and targets consistent. Responsive helpers intentionally change columns for enlarged text. Full counts belong in accessibility values even when display counters use compact notation. Never shrink type merely to fit.

Use shared SafeAreaView: tabs already account for bottom insets, stack screens need a bottom inset. Modal surfaces must explicitly respect safe insets, bound height to the viewport and permit scrolling. Avoid absolute reply banners and guessed status-bar/keyboard padding.

Preserve original media aspect ratios; do not introduce destructive cropping. Keep navigation, handlers and API contracts intact during visual changes. Validate TypeScript, client tests, Android export and isolated browser flows; native font scaling/IME/TalkBack require device acceptance.
