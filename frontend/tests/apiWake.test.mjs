import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForService } from '../src/utils/apiWake.ts';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { ready } = require('../tools/staging-config.cjs');

test('sleeping service is woken with bounded GET probes before a request is sent', async () => {
  const calls = []; let waits = 0;
  await waitForService('https://stage.onrender.com/health/ready', {
    attempts: 3, expectedEnvironment: 'staging', pause: async () => { waits++; },
    fetcher: async (url, options) => { calls.push([url, options.method]); return calls.length === 1 ? { ok: false, status: 503 } : { ok: true, json: async () => ({ status:'ready',environment:'staging' }) }; },
  });
  assert.equal(waits, 1); assert.equal(calls.length, 2);
  assert.ok(calls.every(([url, method]) => url.endsWith('/health/ready') && method === 'GET'));
});

test('bad configuration is not retried and outages provide an actionable message', async () => {
  for (const response of [{ ok:false,status:403 }, { ok:true,json:async()=>({status:'ready',environment:'production'}) }]) {
    let calls = 0;
    await assert.rejects(waitForService('https://stage.onrender.com/health/ready', { expectedEnvironment:'staging', fetcher:async()=>{calls++;return response;}, pause:async()=>{} }), /configured correctly/);
    assert.equal(calls,1);
  }
  let calls=0;
  await assert.rejects(waitForService('https://stage.onrender.com/health/ready', { attempts:2, fetcher:async()=>{calls++;throw new Error('offline');}, pause:async()=>{} }), /free testing server is still unavailable/);
  assert.equal(calls,2);
});

test('standalone CI preflight tolerates a sleeping free host but checks its real identity', async () => {
  let health=0;
  await ready('https://stage.onrender.com', async url => {
    if (url.endsWith('/community/config')) return {ok:true,json:async()=>({billing_enabled:false,introductory_registration_free:true})};
    health++;
    if (health===1) return {ok:true,json:async()=>{throw new SyntaxError('temporary HTML wake page');}};
    return health===2 ? {ok:false,status:503} : {ok:true,json:async()=>({status:'ready',environment:'staging'})};
  }, {attempts:3,pause:async()=>{}});
  assert.equal(health,3);
});
