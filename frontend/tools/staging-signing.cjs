// Browser-only enrollment: only the encrypted keystore is uploaded to GitHub artifacts/Git.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const AAD = Buffer.from('WSON-STAGING-ANDROID-SIGNING-V1');
function password(value) {
  if (!value || Buffer.byteLength(value) < 32 || /[\r\n]/.test(value)) throw new Error('Set a stable random WSON_ANDROID_SIGNING_PASSWORD of at least 32 bytes in the GitHub staging environment.');
  return value;
}
function encrypt(bytes, secret) {
  password(secret);
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(secret, salt, 600000, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return { version: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
}
function decrypt(record, secret) {
  password(secret);
  if (record.version !== 1 || typeof record.ciphertext !== 'string' || record.ciphertext.length > 100000) throw new Error('Invalid encrypted staging signing identity.');
  const salt = Buffer.from(record.salt, 'base64'), iv = Buffer.from(record.iv, 'base64'), tag = Buffer.from(record.tag, 'base64');
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) throw new Error('Invalid encrypted signing metadata.');
  const key = crypto.pbkdf2Sync(secret, salt, 600000, 32, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv); decipher.setAAD(AAD); decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(record.ciphertext, 'base64')), decipher.final()]);
}
function keytool(args, secret) {
  const result = spawnSync('keytool', args, { env: { ...process.env, WSON_ANDROID_SIGNING_PASSWORD: secret }, encoding: null, maxBuffer: 1024 * 1024 });
  if (result.status !== 0) throw new Error('Signing keystore operation failed; no credentials are printed.');
  return result.stdout;
}
function enroll(output, secret) {
  password(secret);
  if (fs.existsSync(output)) throw new Error('Refusing to replace the existing staging signing identity.');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wson-signing-'));
  try {
    const file = path.join(directory, 'staging.p12');
    keytool(['-genkeypair', '-keystore', file, '-storetype', 'PKCS12', '-alias', 'wson-staging', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '3650', '-dname', 'CN=WSON Staging, O=WSON Testing', '-storepass:env', 'WSON_ANDROID_SIGNING_PASSWORD', '-keypass:env', 'WSON_ANDROID_SIGNING_PASSWORD'], secret);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(encrypt(fs.readFileSync(file), secret), null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    console.log('Encrypted staging signing identity generated. Only the encrypted JSON may be committed.');
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}
module.exports = { encrypt, decrypt, enroll, keytool, password };
if (require.main === module) {
  try { enroll(process.argv[2], process.env.WSON_ANDROID_SIGNING_PASSWORD); }
  catch { console.error('Signing initialization failed. Supply the staging signing password and a new output file; existing identities are never overwritten.'); process.exitCode = 1; }
}
