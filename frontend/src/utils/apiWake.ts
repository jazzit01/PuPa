/** GET-only cold-start waiting. Never retries a login, post, payment or other mutation. */
export type WakeOptions = {
  fetcher?: typeof fetch; pause?: (ms: number) => Promise<void>; now?: () => number;
  budgetMs?: number; attemptTimeoutMs?: number; attempts?: number;
  expectedEnvironment?: string; onWaiting?: () => void;
};
export async function waitForService(url: string, options: WakeOptions = {}): Promise<void> {
  const fetcher = options.fetcher || fetch;
  const pause = options.pause || ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const now = options.now || Date.now;
  const deadline = now() + (options.budgetMs ?? 180000);
  for (let attempt = 0; attempt < (options.attempts ?? 30) && now() < deadline; attempt++) {
    options.onWaiting?.();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, Math.min(options.attemptTimeoutMs ?? 20000, deadline - now())));
    let terminal = false;
    try {
      const response = await fetcher(url, { method: 'GET', signal: controller.signal, redirect: 'error' });
      if (response.ok) {
        const data = await response.json();
        if (data.status === 'ready' && (!options.expectedEnvironment || data.environment === options.expectedEnvironment)) return;
        terminal = true;
      } else if (![408, 429, 502, 503, 504].includes(response.status)) terminal = true;
    } catch { /* Cold hosts may close or hold the connection while waking. */ }
    finally { clearTimeout(timer); }
    if (terminal) throw new Error('The staging API is not configured correctly. Please contact the tester administrator.');
    if (now() < deadline) await pause(Math.min(3000 + attempt * 1000, 8000, Math.max(0, deadline - now())));
  }
  throw new Error('The free testing server is still unavailable. It may be waking up or have reached its free quota. Please try again shortly.');
}
