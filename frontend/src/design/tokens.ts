/** BRAND LOCK: recovered from 58ce761, before the 33a02e0 redesign.
 * UX changes MUST NOT substitute another hue. See docs/WSON_BRAND.md.
 */
export const brand = Object.freeze({ primary: '#008080', action: '#007367', deep: '#006D68', tint: '#E0F2F1', soft: '#EAF7F6', liked: '#E91E63', unread: '#FF3B30' } as const);
export const palettes = {
  light: { background: '#FAFAFC', surface: '#FFFFFF', raised: '#F5F5F5', text: '#202027', muted: '#62616E', line: '#DEDEE6', control: '#76717F', accent: brand.primary, link: brand.primary, reaction: brand.liked, badge: brand.unread, onAccent: '#FFFFFF', danger: '#B52C4D', success: '#246C4D', overlay: 'rgba(0,0,0,0.55)' },
  dark: { background: '#111114', surface: '#19191F', raised: '#25252D', text: '#F4F3F7', muted: '#B2B0BE', line: '#3D3B47', control: '#9791A3', accent: brand.primary, link: brand.tint, reaction: brand.liked, badge: brand.unread, onAccent: '#FFFFFF', danger: '#FF94AF', success: '#7DD6AD', overlay: 'rgba(0,0,0,0.7)' },
} as const;
export type Palette = { [K in keyof typeof palettes.light]: string };
export const space = { xs: 4, sm: 8, md: 12, gutter: 16, lg: 24, xl: 32 } as const;
export const radius = { small: 8, control: 12, media: 16, round: 999 } as const;
export const typography = {
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  section: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  brand: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  initials: { fontSize: 28, lineHeight: 36 },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  caption: { fontSize: 13, lineHeight: 18 },
};
export const layout = { touch: 48, contentWidth: 680 } as const;
/** Contain arbitrary media without cropping or distorting it. */
export function mediaRatio(width?: number, height?: number) {
  return width && height && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? width / height : 1;
}
/** Native and RN-web emit different image load payloads. */
export function loadedMediaRatio(event: { source?: { width?: number; height?: number }; target?: unknown }) {
  if (event.source) return mediaRatio(event.source.width, event.source.height);
  const target = event.target as { naturalWidth?: number; naturalHeight?: number } | null;
  return mediaRatio(target?.naturalWidth, target?.naturalHeight);
}

/** Dimensions are role-based: category/verification glyphs are intentionally smaller than actions. */
export const sizes = {
  icon: 24, iconSmall: 20, metadata: 16, illustration: 32,
  avatar: { feed: 40, list: 40, header: 32, discovery: 48, profile: 88 },
  control: 48, submit: 56, header: 56, navigation: 64, postAction: 56,
  mediaMaxHeight: 480, formWidth: 400, discoveryCard: 176, businessCard: 208,
  profileStat: 80, menuWidth: 240, videoHeight: 300,
} as const;
export function actionColumns(width: number, fontScale: number, actions = 6) {
  const fit = Math.floor(Math.max(0, width - space.gutter) / Math.max(layout.touch, layout.touch * fontScale));
  return [actions, 3, 2, 1].find(columns => columns <= fit) || 1;
}
export function stackProfileStats(width: number, fontScale: number) { return width < 400 || fontScale > 1.2; }
export function profileStatColumns(width: number, fontScale: number) {
  return width - space.gutter * 2 >= 3 * Math.max(sizes.profileStat, layout.touch * fontScale) + space.sm * 2 ? 3 : 1;
}
export function compactCount(count: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 0 }).format(Math.max(0, count));
}
/** Tab bars already account for the bottom inset; stacked screens need it themselves. */
export function screenEdges(hasTabBar: boolean): ('top' | 'left' | 'right' | 'bottom')[] {
  return hasTabBar ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom'];
}
export function controlMinimums(style: { minHeight?: unknown; minWidth?: unknown } = {}) {
  return { minHeight: Math.max(layout.touch, typeof style.minHeight === 'number' && Number.isFinite(style.minHeight) ? style.minHeight : 0), minWidth: Math.max(layout.touch, typeof style.minWidth === 'number' && Number.isFinite(style.minWidth) ? style.minWidth : 0) };
}
export function textLineHeight(fontSize: number) {
  return fontSize <= 12 ? 16 : fontSize <= 13 ? 18 : fontSize <= 14 ? 20 : fontSize <= 18 ? 24 : fontSize <= 22 ? 28 : fontSize <= 24 ? 32 : fontSize <= 28 ? 36 : Math.ceil(fontSize * 1.3 / 4) * 4;
}

export function showNavigationLabels(fontScale: number) { return fontScale <= 1.4; }

export function composerColumns(fontScale: number) { return fontScale > 1.4 ? 2 : 4; }

/** Feed-only geometry; do not reuse for the application header. */
export const feedLayout = { actionInset: 2, actionGap: 2, actionHeight: 48, selectionLine: 2, stroke: 2, composerMinHeight: 64 } as const;
