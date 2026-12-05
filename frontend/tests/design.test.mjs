import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brand, palettes, layout, mediaRatio, loadedMediaRatio } from '../src/design/tokens.ts';
const luminance = hex => {
  const c = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
};
test('both palettes provide AA contrast for text, secondary labels and action buttons', () => {
  for (const colors of Object.values(palettes)) {
    for (const [fg, bg] of [['text','background'], ['text','surface'], ['control','surface'], ['muted','background'], ['muted','surface'], ['onAccent','accent'], ['link','surface'], ['danger','surface'], ['success','surface']]) {
      const a = luminance(colors[fg]), b = luminance(colors[bg]);
      assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05) >= 4.5, `${fg}/${bg} contrast`);
    }
  }
});
test('controls target Android 48dp and media preserves portrait/landscape ratios', () => {
  assert.ok(layout.touch >= 48);
  assert.equal(mediaRatio(1200, 600), 2);
  assert.equal(mediaRatio(600, 1200), .5);
  assert.equal(mediaRatio(undefined, 0), 1);
  assert.equal(mediaRatio(Infinity, 100), 1);
});

test('image load dimensions work on Android and React Native Web', () => {
  assert.equal(loadedMediaRatio({source: {width: 300, height: 600}}), .5);
  assert.equal(loadedMediaRatio({target: {naturalWidth: 1200, naturalHeight: 600}}), 2);
  assert.equal(loadedMediaRatio({}), 1);
});

test('WSON approved brand colors are immutable and shared by both themes', () => {
  assert.deepEqual(brand, {primary:'#0D9488',action:'#007367',deep:'#006D68',tint:'#E0F2F1',soft:'#EAF7F6',liked:'#E91E63',unread:'#FF3B30'});
  assert.ok(Object.isFrozen(brand));
  for (const colors of Object.values(palettes)) {
    assert.equal(colors.accent,brand.primary);assert.equal(colors.reaction,brand.liked);assert.equal(colors.badge,brand.unread);
    const a=luminance(colors.accent),b=luminance(colors.surface);
    assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=3,'brand icons / large text');
  }
});
