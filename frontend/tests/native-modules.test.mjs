import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const bundled = require('expo/bundledNativeModules.json');
const semver = require('semver');

test('Android autolinking uses SDK-compatible native modules and complete publications', () => {
  const resolved = JSON.parse(execFileSync(process.execPath, ['node_modules/expo-modules-autolinking/bin/expo-modules-autolinking', 'resolve', '--platform', 'android', '--json'], { cwd: root, encoding: 'utf8' }));
  assert.ok(resolved.modules.length > 5);
  for (const module of resolved.modules) {
    if (bundled[module.packageName]) assert.ok(semver.satisfies(module.packageVersion, bundled[module.packageName]), `${module.packageName} ${module.packageVersion} is incompatible with ${bundled[module.packageName]}`);
    for (const project of module.projects || []) {
      if (project.publication) assert.equal(typeof project.publication.version, 'string', `${module.packageName} publication lacks a version`);
    }
  }
});
