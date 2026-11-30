/* Standalone ARM64 test APK with Expo’s bundled test signing key. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const { apiOrigin } = require('./staging-config.cjs');
const root = path.resolve(__dirname, '..');
const configuredOrigin = process.env.EXPO_PUBLIC_API_URL?.trim() || process.env.WSON_STAGING_API_URL?.trim();
const origin = configuredOrigin ? apiOrigin(configuredOrigin) : 'https://wson-api.invalid';
const env = { ...process.env, WSON_ANDROID_TEST: '1', WSON_ANDROID_STAGING: '0',
  EXPO_PUBLIC_API_URL: origin, EXPO_NO_TELEMETRY: '1' };
if (!configuredOrigin) console.warn('No test API configured. The APK will open, but sign-in requires a build with an HTTPS API origin.');
function run(command, args, cwd = root, capture = false) {
  const result = spawnSync(command, args, { cwd, env, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}${capture ? `\n${result.stderr}` : ''}`);
  return result.stdout;
}
const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
if (!sdk) throw new Error('Set ANDROID_HOME to an installed Android SDK (platform 36, build-tools 36.0.0, NDK 27.1.12297006).');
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
run('bash', ['gradlew', ':app:assembleRelease', '--no-daemon', '--max-workers=2', '-PreactNativeArchitectures=arm64-v8a'], path.join(root, 'android'));
const apk = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
const buildTools = path.join(sdk, 'build-tools/36.0.0');
run(path.join(buildTools, 'apksigner'), ['verify', apk]);
const badging = run(path.join(buildTools, 'aapt'), ['dump', 'badging', apk], root, true);
if (!badging.includes("name='com.wson.testing'") || badging.includes('application-debuggable')) {
  throw new Error('Expected a non-debuggable com.wson.testing APK.');
}
run('python3', [path.join(root, 'tools/verify-staging-apk.py'), apk]);
const artifacts = path.join(root, '../artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const output = path.join(artifacts, 'wson-test-arm64.apk');
fs.copyFileSync(apk, output);
const digest = crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex');
fs.writeFileSync(output + '.sha256', digest + '  wson-test-arm64.apk\n');
console.log(`Test APK: ${output}\nSHA-256: ${digest}\nJavaScript and assets are embedded. Sign-in uses the configured HTTPS API; see deployment/TESTING.md.`);
