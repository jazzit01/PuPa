import { API_URL, IS_STAGING } from '../config';
import { waitForService } from './apiWake';
let pending: Promise<void> | null = null;
let readyAt = 0;
const listeners = new Set<(message: string | null) => void>();
export function subscribeAvailability(listener: (message: string | null) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify(message: string | null) { listeners.forEach(listener => listener(message)); }
export function ensureApiReady(): Promise<void> {
  if (!IS_STAGING || Date.now() - readyAt < 60000) return Promise.resolve();
  if (!pending) pending = waitForService(`${API_URL}/health/ready`, {
    expectedEnvironment: 'staging',
    onWaiting: () => notify('Waking the free testing server… This can take a few minutes.'),
  }).then(() => { readyAt = Date.now(); }).finally(() => { pending = null; notify(null); });
  return pending;
}
