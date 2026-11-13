import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { apiOrigin, ready } = require('../tools/staging-config.cjs');
const { encrypt, decrypt } = require('../tools/staging-signing.cjs');

test('standalone configuration rejects HTTP, local targets, credentials and placeholders', () => {
  for (const url of [undefined, 'http://staging.onrender.com', 'https://localhost', 'https://127.0.0.1', 'https://api.example.invalid', 'https://u:p@stage.onrender.com', 'https://stage.onrender.com/path', 'https://stage.onrender.com?token=x']) assert.throws(() => apiOrigin(url));
  assert.equal(apiOrigin('https://wson-staging-api.onrender.com/'), 'https://wson-staging-api.onrender.com');
});

test('preflight rejects unavailable/production APIs and payment activation', async () => {
  const fetcher = (status, environment, billing) => async url => ({ ok: status, json: async () => url.endsWith('/health/ready') ? { status: 'ready', environment } : { billing_enabled: billing, introductory_registration_free: true } });
  await assert.rejects(ready('https://stage.onrender.com', fetcher(false, 'staging', false)));
  await assert.rejects(ready('https://stage.onrender.com', fetcher(true, 'production', false)));
  await assert.rejects(ready('https://stage.onrender.com', fetcher(true, 'staging', true)));
  await ready('https://stage.onrender.com', fetcher(true, 'staging', false));
});

test('persistent signing identity encryption rejects wrong passwords and tampering', () => {
  const secret = 'test-only-signing-password-with-48-characters-12345';
  const original = Buffer.from('disposable test keystore bytes');
  const encrypted = encrypt(original, secret);
  assert.deepEqual(decrypt(encrypted, secret), original);
  assert.throws(() => decrypt(encrypted, 'different-test-only-signing-password-long-enough'));
  const corrupted = { ...encrypted, ciphertext: Buffer.from('tampered content').toString('base64') };
  assert.throws(() => decrypt(corrupted, secret));
  assert.throws(() => encrypt(original, 'weak'));
});
