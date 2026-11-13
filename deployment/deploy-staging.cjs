// Never prints the credential-bearing Render deploy-hook URL or remote error bodies.
const { apiOrigin, ready } = require('../frontend/tools/staging-config.cjs');
async function main(env = process.env, fetcher = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  if (env.WSON_STAGING_ENABLED !== 'true') throw new Error('Staging is not approved/activated; no deployment requested.');
  const origin = apiOrigin(env.WSON_STAGING_API_URL);
  const hook = new URL(env.RENDER_STAGING_DEPLOY_HOOK);
  if (hook.protocol !== 'https:' || hook.hostname !== 'api.render.com' || !/^\/deploy\/srv-[a-zA-Z0-9]+$/.test(hook.pathname) || !hook.searchParams.get('key') || hook.username || hook.password) throw new Error('Configure the staging service Render deploy hook securely.');
  const revision = env.GITHUB_SHA;
  const serviceId = env.WSON_STAGING_RENDER_SERVICE_ID;
  if (!revision || !/^[0-9a-f]{40}$/.test(revision) || !serviceId || hook.pathname !== '/deploy/' + serviceId) throw new Error('Deploy hook must match the explicitly approved staging service and commit.');
  await ready(origin, fetcher); // Wake sleeping free Render/Neon using bounded GET probes only.
  const proofResponse = await fetcher(origin + '/health/live', { redirect: 'error', signal: AbortSignal.timeout(15000) });
  const proof = proofResponse.ok ? await proofResponse.json() : {};
  if (proof.environment !== 'staging' || proof.service_id !== serviceId) throw new Error('The HTTPS API does not belong to the approved staging service. No deploy hook called.');
  hook.searchParams.set('ref', revision);
  const response = await fetcher(hook, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('Render staging deploy request failed. Inspect the Render dashboard.');
  // A request alone is not a successful deployment. Poll its deploy ID on the provider.
  const result = await response.json();
  const id = result.deploy?.id;
  if (!id || !/^dep-[a-zA-Z0-9]+$/.test(id)) throw new Error('Render did not return a deployment ID; verify its dashboard.');
  // Deploy-hook API has no authenticated status read. Require a deploy-specific readiness identity.

  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      await ready(origin, fetcher);
      const status = await fetcher(origin + '/health/ready', { redirect: 'error', signal: AbortSignal.timeout(15000) }).then(r => r.json());
      if (status.revision === revision) { console.log('Staging deployment ready at the expected commit.'); return; }
    } catch { /* Startup/migrations may still be running. */ }
    await pause(10000);
  }
  throw new Error('Staging did not become ready at this commit; inspect Render deployment logs.');
}
module.exports = { main };
if (require.main === module) main().catch(() => { console.error('Staging deployment did not complete. Check activation, secrets and Render status. No production deployment requested.'); process.exitCode = 1; });
