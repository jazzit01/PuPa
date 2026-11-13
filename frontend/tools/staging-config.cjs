const net = require('node:net');
function apiOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Set WSON_STAGING_API_URL to the deployed staging HTTPS origin.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port && url.port !== '443') throw new Error('Staging API must be a credential-free HTTPS origin, without a path or query.');
  if (!url.hostname.includes('.') || net.isIP(url.hostname) || /(^|\.)(localhost|local|internal|invalid|test|example\.com|example\.org|example\.net)$/.test(url.hostname)) throw new Error('Staging builds require a real hosted HTTPS domain, not a placeholder or local address.');
  return url.origin;
}
async function ready(origin, fetcher = fetch) {
  const response = await fetcher(origin + '/health/ready', { signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok) throw new Error('Staging readiness failed; no APK will be built against an unavailable API.');
  const status = await response.json();
  if (status.status !== 'ready' || status.environment !== 'staging') throw new Error('The API must identify itself as a ready staging environment.');
  const config = await fetcher(origin + '/community/config', { signal: AbortSignal.timeout(20000), redirect: 'error' });
  const flags = config.ok ? await config.json() : {};
  if (flags.billing_enabled !== false || flags.introductory_registration_free !== true) throw new Error('Staging must keep introductory registration free and billing disabled.');
}
module.exports = { apiOrigin, ready };
if (require.main === module) {
  const origin = apiOrigin(process.env.WSON_STAGING_API_URL);
  ready(origin).then(() => console.log('Staging HTTPS/readiness/free-registration checks passed.')).catch(() => { console.error('Staging preflight failed. Check its HTTPS URL, readiness and environment; no APK was produced.'); process.exitCode = 1; });
}
