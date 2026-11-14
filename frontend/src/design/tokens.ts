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
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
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
