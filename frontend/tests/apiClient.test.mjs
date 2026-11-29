import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/createClient.ts';
import { apiErrorMessage, shouldRetryRead, retryDelayMs, MAX_READ_RETRIES } from '../src/api/policy.ts';
import { isOnline, resetConnectivity, subscribeConnectivity } from '../src/api/connectivity.ts';

function axiosError(config, response, code) {
  const error = new Error(response ? `Request failed with status code ${response.status}` : 'Network Error');
  error.name = 'AxiosError'; error.isAxiosError = true; error.config = config; error.code = code;
  if (response) error.response = { ...response, config, headers: {} };
  return error;
}

/** Scripted adapter: each entry is a status number, or 'network' / 'timeout'. */
function scripted(steps) {
  const calls = [];
  const adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, auth: config.headers.get('Authorization') ?? null });
    const step = steps.length > 1 ? steps.shift() : steps[0];
    if (step === 'network') throw axiosError(config);
    if (step === 'timeout') throw axiosError(config, undefined, 'ECONNABORTED');
    const response = { status: step, data: step >= 400 ? { detail: `status ${step}` } : { ok: true }, statusText: '', headers: {}, config };
    if (step >= 400) throw axiosError(config, response);
    return response;
  };
  return { adapter, calls };
}

const noPause = async () => {};

test('active token is attached, but an explicit Authorization header wins', async () => {
  const { adapter, calls } = scripted([200]);
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
  api.configureSession({ getToken: () => 'active', onUnauthorized: () => {} });
  await api.get('/users/me');
  await api.get('/users/me', { headers: { Authorization: 'Bearer candidate' } });
  assert.deepEqual(calls.map((c) => c.auth), ['Bearer active', 'Bearer candidate']);
});

test('signed-out requests carry no token and sign-out skips the wake gate', async () => {
  const { adapter, calls } = scripted([200]);
  const gated = [];
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause, ensureReady: async () => { gated.push(true); } });
  await api.post('/auth/logout', {});
  await api.get('/health');
  assert.equal(calls[0].auth, null);
  assert.equal(gated.length, 1, 'only the non-logout request waited for the API');
});

test('transient read failures are retried, then succeed', async () => {
  resetConnectivity();
  const { adapter, calls } = scripted(['network', 503, 200]);
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
  const response = await api.get('/posts/feed');
  assert.equal(response.status, 200);
  assert.equal(calls.length, 3);
});

test('reads give up after the retry budget', async () => {
  const { adapter, calls } = scripted([502]);
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
  await assert.rejects(api.get('/posts/feed'));
  assert.equal(calls.length, 1 + MAX_READ_RETRIES);
});

test('mutations are never replayed, even on a network failure', async () => {
  for (const method of ['post', 'put', 'patch', 'delete']) {
    const { adapter, calls } = scripted(['network']);
    const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
    await assert.rejects(method === 'delete' ? api.delete('/posts/1') : api[method]('/posts/1', {}));
    assert.equal(calls.length, 1, `${method} must not be retried`);
  }
});

test('polling can opt out of retries, and client errors are not retried', async () => {
  for (const [step, config] of [['network', { retry: false }], [404, {}], [401, {}], [429, {}]]) {
    const { adapter, calls } = scripted([step]);
    const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
    await assert.rejects(api.get('/chat/unread_count', config));
    assert.equal(calls.length, 1, `step ${step}`);
  }
});

test('401 clears the session only when it was for the active token', async () => {
  let cleared = 0;
  const { adapter } = scripted([401]);
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
  api.configureSession({ getToken: () => 'active', onUnauthorized: () => { cleared++; } });
  await assert.rejects(api.get('/users/me', { headers: { Authorization: 'Bearer stale-candidate' } }));
  assert.equal(cleared, 0);
  await assert.rejects(api.get('/users/me'));
  assert.equal(cleared, 1);
});

test('releasing a replaced session does not detach the new one', async () => {
  const { adapter, calls } = scripted([200]);
  const api = createApiClient({ baseURL: 'https://api.test', adapter, pause: noPause });
  const releaseOld = api.configureSession({ getToken: () => 'old', onUnauthorized: () => {} });
  api.configureSession({ getToken: () => 'new', onUnauthorized: () => {} });
  releaseOld();
  await api.get('/users/me');
  assert.equal(calls[0].auth, 'Bearer new');
});

test('connectivity goes offline after repeated unreachable requests and recovers on any response', async () => {
  resetConnectivity();
  const seen = [];
  const stop = subscribeConnectivity((value) => seen.push(value));
  const offline = scripted(['network']);
  const api = createApiClient({ baseURL: 'https://api.test', adapter: offline.adapter, pause: noPause });
  await assert.rejects(api.post('/posts/', {}));
  assert.equal(isOnline(), true, 'one dropped request stays silent');
  await assert.rejects(api.post('/posts/', {}));
  assert.equal(isOnline(), false);
  const back = scripted([404]);
  const api2 = createApiClient({ baseURL: 'https://api.test', adapter: back.adapter, pause: noPause });
  await assert.rejects(api2.get('/missing'));
  assert.equal(isOnline(), true, 'an HTTP error still proves the server is reachable');
  assert.deepEqual(seen, [false, true]);
  stop();
});

test('retry policy and backoff are bounded', () => {
  assert.equal(shouldRetryRead({ config: { method: 'get' } }, 0), true);
  assert.equal(shouldRetryRead({ config: { method: 'get' } }, MAX_READ_RETRIES), false);
  assert.equal(shouldRetryRead({ config: { method: 'get' }, code: 'ERR_CANCELED' }, 0), false);
  assert.equal(shouldRetryRead({ config: { method: 'post' } }, 0), false);
  assert.equal(retryDelayMs(0, () => 0), 600);
  assert.equal(retryDelayMs(5, () => 1), 1750);
});

test('error messages prefer server detail and stay human for transport failures', () => {
  const config = { method: 'get' };
  assert.equal(apiErrorMessage({ config, response: { status: 400, data: { detail: 'Username already taken' } } }), 'Username already taken');
  assert.equal(apiErrorMessage({ config, response: { status: 422, data: { detail: [{ msg: 'Value error, Choose a date with timezone' }] } } }), 'Choose a date with timezone');
  assert.match(apiErrorMessage({ config, response: { status: 429, data: {} } }), /Too many attempts/);
  assert.match(apiErrorMessage({ config, response: { status: 503, data: '<html>' } }), /having trouble/);
  assert.match(apiErrorMessage({ config, code: 'ECONNABORTED' }), /timed out/);
  assert.match(apiErrorMessage({ config }), /Can't reach WSON/);
  assert.equal(apiErrorMessage({ config, response: { status: 404, data: {} } }, 'Post not found.'), 'Post not found.');
  assert.equal(apiErrorMessage({ code: 'ERR_CANCELED', config }, 'fallback'), 'fallback');
  assert.equal(apiErrorMessage(new Error('Pick a photo first.')), 'Pick a photo first.');
});
