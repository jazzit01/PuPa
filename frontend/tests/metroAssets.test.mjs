import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
test('patched Metro reads image files using the fixed byte-input parser', async () => {
  const root = dirname(require.resolve('metro/package.json'));
  const { getAssetData } = require(join(root, 'src/Assets.js'));
  const asset = await getAssetData(resolve('assets/icon.png'), 'assets/icon.png', [], 'android', '/assets');
  assert.ok(asset.width > 0 && asset.height > 0);
  assert.equal(asset.type, 'png');
});
test('Metro image compatibility setup is repeatable', () => {
  for (let index = 0; index < 2; index++) execFileSync(process.execPath, ['tools/metro-image-size-compat.cjs']);
});
