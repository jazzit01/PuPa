import { API_URL } from '../config';
import { ensureApiReady } from '../utils/apiAvailability';
import { createApiClient } from './createClient';
import type { ApiSession } from './createClient';

export { apiErrorMessage } from './policy';

/** Uploads (photos, video transcoding on a free host) legitimately take longer than normal requests. */
export const UPLOAD_TIMEOUT_MS = 120000;

/** The app's only HTTP client for the WSON API. See createClient.ts for its behaviour. */
export const api = createApiClient({ baseURL: API_URL, timeoutMs: 15000, ensureReady: ensureApiReady });

export function configureApiSession(getToken: ApiSession['getToken'], onUnauthorized: ApiSession['onUnauthorized']) {
  return api.configureSession({ getToken, onUnauthorized });
}

/** Absolute URL for an API path, for components that need a raw URI (images, video, sockets). */
export function apiUrl(path: string) {
  return `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
