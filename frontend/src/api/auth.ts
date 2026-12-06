import axios, { AxiosError } from 'axios';

export const AUTH_TIMEOUT_MS = 25000;
// Auth attempts own their timeout and bypass the general staging wake interceptor.
export const authClient = axios.create({ timeout: AUTH_TIMEOUT_MS });

authClient.interceptors.response.use(response => {
  // A cold Render instance can return a temporary HTML page with status 200.
  if (/^text\/html\b/i.test(String(response.headers['content-type']))) {
    throw new AxiosError('Server returned a wake page', 'ERR_AUTH_WAKE_PAGE');
  }
  return response;
});

function isTransient(error: unknown) {
  if (!axios.isAxiosError(error) || axios.isCancel(error)) return false;
  if (error.response) return [408, 502, 503, 504].includes(error.response.status);
  return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'ERR_AUTH_WAKE_PAGE'].includes(error.code ?? '');
}

export async function retryAuthOnce<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (!isTransient(error)) throw error;
    return request();
  }
}

export function authErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error) && (['ECONNABORTED', 'ETIMEDOUT'].includes(error.code ?? '') ||
      [408, 504].includes(error.response?.status ?? 0))) {
    return 'The server took too long to respond. Try again.';
  }
  if (isTransient(error)) return 'Couldn’t reach the server. Try again in a moment.';
  if (!axios.isAxiosError(error)) return fallback;
  const detail = error.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg;
  return fallback;
}
