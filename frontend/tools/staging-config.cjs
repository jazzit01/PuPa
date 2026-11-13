const net = require('node:net');
function apiOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Set WSON_STAGING_API_URL to the deployed staging HTTPS origin.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port && url.port !== '443') throw new Error('Staging API must be a credential-free HTTPS origin, without a path or query.');
  if (!url.hostname.includes('.') || net.isIP(url.hostname) || /(^|\.)(localhost|local|internal|invalid|test|example\.com|example\.org|example\.net)$/.test(url.hostname)) throw new Error('Staging builds require a real hosted HTTPS domain, not a placeholder or local address.');
  return url.origin;
}
async function ready(origin, fetcher = fetch, options = {}) {
  const pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const deadline = Date.now() + (options.budgetMs ?? 180000);
  for (let attempt = 0; attempt < (options.attempts ?? 24) && Date.now() < deadline; attempt++) {
    let retry = false;
    for (const [path, valid] of [
      ['/health/ready', data => data.status === 'ready' && data.environment === 'staging'],
      ['/community/config', data => data.billing_enabled === false && data.introductory_registration_free === true],
    ]) {
      let response;
      try { response = await fetcher(origin + path, { signal: AbortSignal.timeout(Math.max(1, Math.min(20000, deadline - Date.now()))), redirect: 'error' }); }
      catch { retry = true; break; }
      if (!response.ok && [408, 429, 502, 503, 504].includes(response.status)) { retry = true; break; }
      if (!response.ok) throw new Error('Staging identity/readiness/free-registration verification failed.');
      let data;
      try { data = await response.json(); } catch { retry = true; break; } // Render's temporary HTML wake page.
      if (!valid(data)) throw new Error('Staging identity/readiness/free-registration verification failed.');
    }
    if (!retry) return;
    if (Date.now() < deadline) await pause(Math.min(3000 + attempt * 1000, 8000, deadline - Date.now()));
  }
  throw new Error('Free staging did not wake within the bounded startup window; retry later or check provider quotas.');
}
module.exports = { apiOrigin, ready };
if (require.main === module) {
  const origin = apiOrigin(process.env.WSON_STAGING_API_URL);
  ready(origin).then(() => console.log('Staging HTTPS/readiness/free-registration checks passed.')).catch(() => { console.error('Staging preflight failed. Check its HTTPS URL, readiness and environment; no APK was produced.'); process.exitCode = 1; });
}
