import assert from 'node:assert/strict';
import test from 'node:test';
import { AxiosError } from 'axios';
import { AUTH_TIMEOUT_MS, authClient, authErrorMessage, requestLogin, retryAuthOnce } from '../src/api/auth.ts';
import { resolveApiOrigin } from '../src/utils/apiOrigin.ts';

test('release defaults to HTTPS Render and rejects explicit invalid origins', () => {
  for (const value of ['https://wson-api.invalid', 'http://api.wson.dev', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://api.wson.dev@localhost']) {
    assert.equal(resolveApiOrigin(value, false, 'localhost'), null);
  }
  for (const value of [undefined, ' ']) {
    assert.deepEqual(resolveApiOrigin(value, false, 'localhost'), {
      origin: 'https://wson-staging-api.onrender.com', host: 'wson-staging-api.onrender.com',
    });
  }
  assert.deepEqual(resolveApiOrigin('https://api.wson.dev/', false, 'localhost'), { origin: 'https://api.wson.dev', host: 'api.wson.dev' });
  assert.equal(resolveApiOrigin(undefined, true, 'localhost').origin, 'http://localhost:8000');
});

test('auth has a 25-second timeout and only one replay on transport failures', async () => {
  assert.equal(authClient.defaults.timeout, 25000);
  assert.equal(AUTH_TIMEOUT_MS, 25000);
  let attempts = 0;
  await assert.rejects(retryAuthOnce(async () => {
    attempts += 1;
    throw new AxiosError('Timeout', 'ECONNABORTED');
  }));
  assert.equal(attempts, 2);
});

test('auth retries gateway wake failures and passes through credential and validation errors', async () => {
  for (const [status, expected] of [[503, 2], [401, 1], [422, 1], [429, 1]]) {
    let attempts = 0;
    const error = new AxiosError('HTTP error');
    error.response = { status };
    const request = retryAuthOnce(async () => {
      if (++attempts === 1) throw error;
      return 'connected';
    });
    if (expected === 2) assert.equal(await request, 'connected');
    else await assert.rejects(request, error);
    assert.equal(attempts, expected);
  }
});

test('auth retries a successful HTTP response containing a wake page', async () => {
  let attempts = 0;
  const result = await retryAuthOnce(() => authClient.post('https://wson-api.invalid/auth/token', {}, {
    adapter: async config => ({
      config, status: 200, statusText: 'OK',
      headers: { 'content-type': ++attempts === 1 ? 'text/html; charset=utf-8' : 'application/json' },
      data: attempts === 1 ? '<html>Waking</html>' : { access_token: 'synthetic' },
    }),
  }));
  assert.equal(attempts, 2);
  assert.equal(result.data.access_token, 'synthetic');
});


test('auth errors give dedicated timeout and credential messages', () => {
  assert.match(authErrorMessage(new AxiosError('timeout', 'ECONNABORTED'), 'failed'), /too long/);
  const badCredentials = new AxiosError('Unauthorized');
  badCredentials.response = { status: 401, data: { detail: 'Incorrect username or password' } };
  assert.equal(authErrorMessage(badCredentials, 'failed'), 'Incorrect username or password');
});


test('login sends the backend form contract for a handle or email', async () => {
  const original = authClient.defaults.adapter;
  authClient.defaults.adapter = async config => ({
    config, status: 200, statusText: 'OK', headers: { 'content-type': 'application/json' },
    data: { access_token: 'test-token', user: { user_id: 1, username: 'test_student' } },
  });
  const interceptor = authClient.interceptors.request.use(config => {
    assert.equal(config.url, 'https://example.com/auth/token');
    assert.equal(config.headers.getContentType(), 'application/x-www-form-urlencoded');
    const body = new URLSearchParams(config.data);
    assert.equal(body.get('password'), ' a+b&c ');
    assert.ok(['test_student', 'Student+test@example.com'].includes(body.get('username')));
    return config;
  });
  try {
    for (const identifier of [' @test_student ', ' Student+test@example.com ']) {
      assert.equal((await requestLogin('https://example.com', identifier, ' a+b&c ')).access_token, 'test-token');
    }
  } finally {
    authClient.interceptors.request.eject(interceptor);
    authClient.defaults.adapter = original;
  }
});
