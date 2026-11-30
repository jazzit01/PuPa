import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionColumns, compactCount, controlMinimums, screenEdges, sizes, space, typography, textLineHeight, stackProfileStats, profileStatColumns, composerColumns } from '../src/design/tokens.ts';

test('post actions fit one baseline at normal mobile widths and adapt to large type', () => {
  for (const width of [320,360,412,680]) assert.equal(actionColumns(width,1),4);
  assert.equal(actionColumns(320,2),3);
  assert.equal(actionColumns(320,3),2);
  assert.equal(actionColumns(240,1),4);
  assert.equal(actionColumns(320,1,5),5);
  for (const width of [240,320,360,412,680]) for (const scale of [1,1.3,1.6,2,3]) {
    const columns=actionColumns(width,scale);
    assert.ok(columns * 48 <= width-space.gutter);
  }
});
test('profile stats stack before avatar and labels collide, including 200% type', () => {
  assert.equal(stackProfileStats(320,1),true);
  assert.equal(stackProfileStats(412,1),false);
  assert.equal(stackProfileStats(412,1.6),true);
  assert.equal(profileStatColumns(320,1),3);
  assert.equal(profileStatColumns(320,2),1);
  assert.equal(composerColumns(1),4);assert.equal(composerColumns(2),2);
});
test('explicit component styles cannot shrink Android touch targets or inputs below 48dp', () => {
  assert.deepEqual(controlMinimums({minHeight:20,minWidth:40}),{minHeight:48,minWidth:48});
  assert.deepEqual(controlMinimums({minHeight:120,minWidth:200}),{minHeight:120,minWidth:200});
  assert.deepEqual(controlMinimums({minHeight:NaN,minWidth:Infinity}),{minHeight:48,minWidth:48});
  assert.equal(sizes.icon,24);assert.equal(sizes.avatar.feed,40);assert.equal(sizes.avatar.profile,88);
});
test('stacked screens include the bottom safe area without duplicating tab-bar insets', () => {
  assert.ok(screenEdges(false).includes('bottom'));
  assert.ok(!screenEdges(true).includes('bottom'));
});
test('counter presentation compacts large values without changing underlying counts', () => {
  assert.equal(compactCount(0),'0');assert.equal(compactCount(1234),'1K');assert.equal(compactCount(999999),'1M');
  assert.equal(textLineHeight(typography.caption.fontSize),typography.caption.lineHeight);
  assert.equal(textLineHeight(typography.body.fontSize),typography.body.lineHeight);
  assert.equal(textLineHeight(typography.title.fontSize),typography.title.lineHeight);
});

test('editorial actions never exceed four visible controls per row', () => {
  for (const width of [240, 320, 680]) for (const scale of [1, 2, 3]) {
    assert.ok(actionColumns(width, scale) <= 4);
  }
});
