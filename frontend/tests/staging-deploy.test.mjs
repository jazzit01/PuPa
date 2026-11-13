import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { main } = require('../../deployment/deploy-staging.cjs');
const env = { WSON_STAGING_ENABLED: 'true', WSON_STAGING_API_URL: 'https://stage.onrender.com', WSON_STAGING_RENDER_SERVICE_ID: 'srv-staging', RENDER_STAGING_DEPLOY_HOOK: 'https://api.render.com/deploy/srv-staging?key=synthetic-test-hook', GITHUB_SHA: 'a'.repeat(40) };
const response = data => ({ ok: true, json: async () => data });

test('deployment refuses disabled staging or a hook for a different service before making changes', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; throw new Error('Must not call'); };
  await assert.rejects(main({ ...env, WSON_STAGING_ENABLED: 'false' }, fetcher));
  await assert.rejects(main({ ...env, WSON_STAGING_RENDER_SERVICE_ID: 'srv-production' }, fetcher));
  assert.equal(calls, 0);
});

test('production or mismatched service proof cannot trigger a deploy hook', async () => {
  for (const proof of [{ environment: 'production', service_id: 'srv-staging' }, { environment: 'staging', service_id: 'srv-other' }]) {
    const calls = [];
    await assert.rejects(main(env, async url => {
      url=String(url); calls.push(url);
      if(url.endsWith('/health/ready')) return response({status:'ready',environment:'staging'});
      if(url.endsWith('/community/config')) return response({billing_enabled:false,introductory_registration_free:true});
      return response(proof);
    }));
    assert.equal(calls.length, 3);
    assert.ok(calls.every(url => !url.includes('api.render.com')));
  }
});

test('accepted hook alone is insufficient: deployment waits for the expected ready revision', async () => {
  const calls = [];
  let readyChecks = 0;
  const fetcher = async url => {
    url = String(url); calls.push(url);
    if (url.endsWith('/health/live')) return response({ environment: 'staging', service_id: 'srv-staging' });
    if (url.includes('api.render.com')) { assert.ok(url.includes('ref=' + env.GITHUB_SHA)); return response({ deploy: { id: 'dep-synthetic' } }); }
    if (url.endsWith('/community/config')) return response({ billing_enabled: false, introductory_registration_free: true });
    readyChecks++;
    return response({ status: 'ready', environment: 'staging', revision: readyChecks < 4 ? 'b'.repeat(40) : env.GITHUB_SHA });
  };
  await main(env, fetcher, async () => {});
  assert.ok(readyChecks >= 4);
  assert.equal(calls.filter(url => url.includes('api.render.com')).length, 1);
});
