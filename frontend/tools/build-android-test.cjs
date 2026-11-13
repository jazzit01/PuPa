/* Installable debug client, separate identity. Requires Metro; never a store release. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const env = { ...process.env, WSON_ANDROID_TEST: '1', EXPO_NO_TELEMETRY: '1' };
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}`);
}
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) throw new Error('Set ANDROID_HOME to an installed Android SDK (platform 36, build-tools 36.0.0, NDK 27.1.12297006).');
const packageFile = path.join(root, 'package.json');
const scripts = JSON.parse(fs.readFileSync(packageFile)).scripts;
try {
  run(process.execPath, ['node_modules/expo/bin/cli', 'prebuild', '--platform', 'android', '--no-install']);
} finally {
  // Expo changes these two scripts as a prebuild side effect; preserve user choices.
  const current = JSON.parse(fs.readFileSync(packageFile));
  for (const platform of ['android', 'ios']) {
    if (current.scripts[platform] === `expo run:${platform}` && scripts[platform]) current.scripts[platform] = scripts[platform];
  }
  fs.writeFileSync(packageFile, JSON.stringify(current, null, 2) + '\n');
}
const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
if (!gradle.includes("applicationId 'com.wson.testing'")) throw new Error('Refusing to build an unexpected application identity.');
run('bash', ['gradlew', ':app:assembleDebug', '--no-daemon', '--max-workers=2', '-PreactNativeArchitectures=arm64-v8a'], path.join(root, 'android'));
const artifacts = path.join(root, '../artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const output = path.join(artifacts, 'wson-test-arm64.apk');
fs.copyFileSync(path.join(root, 'android/app/build/outputs/apk/debug/app-debug.apk'), output);
const digest = crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex');
fs.writeFileSync(output + '.sha256', digest + '  wson-test-arm64.apk\n');
console.log(`Test APK: ${output}\nSHA-256: ${digest}\nRequires Metro on port 8081 and a reachable test API; see deployment/TESTING.md.`);
