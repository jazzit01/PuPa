// SDK 54's Metro calls image-size with a filename. The patched image-size 2 API
// accepts bytes; keep SDK 54 and feed it bytes rather than retaining the vulnerable parser.
// This deliberately fails closed if upstream changes, so a new Metro version requires review.
const fs = require('node:fs');
const path = require('node:path');
const metroRoot = path.dirname(require.resolve('metro/package.json'));
const version = require(path.join(metroRoot, 'package.json')).version;
if (version !== '0.83.3') throw new Error(`Review the image-size adapter before using Metro ${version}`);
const filename = path.join(metroRoot, 'src/Assets.js');
const original = fs.readFileSync(filename, 'utf8');
const oldInput = `  const isImageInput = assetInfo.files[0].includes(".zip/")
    ? _fs.default.readFileSync(assetInfo.files[0])
    : assetInfo.files[0];`;
const safeInput = `  // WSON SDK54 compatibility: image-size 2 accepts bytes, not filesystem paths.
  const isImageInput = isImage ? _fs.default.readFileSync(assetInfo.files[0]) : null;`;
if (original.includes(oldInput)) fs.writeFileSync(filename, original.replace(oldInput, safeInput));
else if (!original.includes(safeInput)) throw new Error('Metro asset source changed; review the byte-input adapter');
console.log('Metro image-size byte-input compatibility verified.');
