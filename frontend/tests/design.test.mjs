import { test } from 'node:test';
import assert from 'node:assert/strict';
import { palettes, layout, mediaRatio, loadedMediaRatio } from '../src/design/tokens.ts';
const luminance = hex => {
  const c = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
};
test('both palettes provide AA contrast for text, secondary labels and action buttons', () => {
  for (const colors of Object.values(palettes)) {
    for (const [fg, bg] of [['text','background'], ['text','surface'], ['control','surface'], ['muted','background'], ['muted','surface'], ['onAccent','accent'], ['accent','surface'], ['danger','surface'], ['success','surface']]) {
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
