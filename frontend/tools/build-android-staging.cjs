/* Standalone staging APK: release-mode JavaScript/Hermes, persistent staging signing. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { apiOrigin, ready } = require('./staging-config.cjs');
const signing = require('./staging-signing.cjs');
const root = path.resolve(__dirname, '..');
function run(command, args, env, cwd = root, capture = false) {
  const result = spawnSync(command, args, { cwd, env, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${command} failed; inspect the build step without exposing signing credentials.`);
  return result.stdout;
}
async function main() {
  if (process.env.WSON_STAGING_ENABLED !== 'true') throw new Error('Staging is not activated. Complete the free hosting/HTTPS configuration first.');
  const origin = apiOrigin(process.env.WSON_STAGING_API_URL);
  await ready(origin);
  const secret = signing.password(process.env.WSON_ANDROID_SIGNING_PASSWORD);
  const encryptedFile = path.resolve(root, '../deployment/android/wson-staging-signing.json');
  if (!fs.existsSync(encryptedFile)) throw new Error('Initialize and preserve the encrypted staging signing identity before building.');
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!sdk) throw new Error('Set ANDROID_HOME to the Android SDK.');
  const versionCode = Number(process.env.WSON_ANDROID_VERSION_CODE);
  if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000) throw new Error('Set a valid monotonic staging version code.');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wson-staging-build-'));
  try {
    const keystore = path.join(directory, 'staging.p12');
    fs.writeFileSync(keystore, signing.decrypt(JSON.parse(fs.readFileSync(encryptedFile, 'utf8')), secret), { mode: 0o600 });
    const certificate = signing.keytool(['-exportcert', '-keystore', keystore, '-alias', 'wson-staging', '-storepass:env', 'WSON_ANDROID_SIGNING_PASSWORD'], secret);
    const fingerprint = crypto.createHash('sha256').update(certificate).digest('hex');
    const env = { ...process.env, WSON_ANDROID_TEST: '0', WSON_ANDROID_STAGING: '1', WSON_ANDROID_KEYSTORE_PATH: keystore,
      EXPO_PUBLIC_API_URL: origin, EXPO_PUBLIC_APP_ENV: 'staging', EXPO_NO_TELEMETRY: '1' };
    const packageFile = path.join(root, 'package.json');
    const scripts = JSON.parse(fs.readFileSync(packageFile)).scripts;
    try { run(process.execPath, ['node_modules/expo/bin/cli', 'prebuild', '--platform', 'android', '--no-install'], env); }
    finally {
      const current = JSON.parse(fs.readFileSync(packageFile));
      for (const platform of ['android', 'ios']) if (current.scripts[platform] === `expo run:${platform}` && scripts[platform]) current.scripts[platform] = scripts[platform];
      fs.writeFileSync(packageFile, JSON.stringify(current, null, 2) + '\n');
    }
    const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
    if (!gradle.includes("applicationId 'com.wson.staging'") || !gradle.includes('signingConfig signingConfigs.wsonStaging')) throw new Error('Staging identity/signing plugin was not applied.');
    // Release variant bundles JS/Hermes automatically; do not assembleDebug or mark release debuggable.
    run('bash', ['gradlew', ':app:assembleRelease', '--no-daemon', '--max-workers=2', '-PreactNativeArchitectures=arm64-v8a'], env, path.join(root, 'android'));
    const apk = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
    const tools = path.join(sdk, 'build-tools/36.0.0');
    const signed = run(path.join(tools, 'apksigner'), ['verify', '--verbose', '--print-certs', apk], env, root, true);
    if (!signed.toLowerCase().includes(`certificate sha-256 digest: ${fingerprint}`)) throw new Error('APK is not signed by the persistent staging certificate.');
    const badging = run(path.join(tools, 'aapt'), ['dump', 'badging', apk], env, root, true);
    if (!badging.includes("name='com.wson.staging'") || !badging.includes(`versionCode='${versionCode}'`) || badging.includes('application-debuggable')) throw new Error('APK manifest is not the expected non-debuggable staging variant.');
    run('python3', [path.join(root, 'tools/verify-staging-apk.py'), apk], env);
    const outputDir = path.join(root, '../artifacts'); fs.mkdirSync(outputDir, { recursive: true });
    const output = path.join(outputDir, 'wson-staging-arm64.apk'); fs.copyFileSync(apk, output);
    const digest = crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex');
    fs.writeFileSync(output + '.sha256', digest + '  wson-staging-arm64.apk\n');
    fs.writeFileSync(path.join(outputDir, 'wson-staging-build.json'), JSON.stringify({ environment: 'staging', applicationId: 'com.wson.staging', versionCode, apiOrigin: origin, javascriptBundled: true, certificateSha256: fingerprint, apkSha256: digest, commit: process.env.GITHUB_SHA || null }, null, 2) + '\n');
    console.log('Verified standalone WSON Staging APK: bundled JavaScript, stable signing, no Metro/USB.');
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
