import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreWithinDeadline } from '../src/utils/sessionRestore.ts';

test('startup accepts a session validated within the deadline', async () => {
  const startup = new AbortController();
  assert.equal(await restoreWithinDeadline(async () => 'session', startup.signal), 'session');
});

test('startup returns at the deadline even if the operation never responds', async () => {
  const startup = new AbortController();
  let request;
  const session = await restoreWithinDeadline(signal => {
    request = signal;
    return new Promise(() => {});
  }, startup.signal, 5);
  assert.equal(session, undefined);
  assert.equal(request.aborted, true);
});

test('startup ignores the result of an operation that outlives unmount', async () => {
  const startup = new AbortController();
  let finish;
  const session = restoreWithinDeadline(() => new Promise(resolve => { finish = resolve; }), startup.signal);
  startup.abort();
  finish('late session');
  assert.equal(await session, undefined);
});
