/**
 * Pure request policy shared by the API client and its tests (no React Native imports).
 *
 * Retries are deliberately limited to idempotent reads. A login, post, message, payment or any other
 * mutation is never replayed automatically: the server may already have applied it.
 */

export type ErrorLike = {
  code?: string;
  message?: string;
  response?: { status?: number; data?: any } | undefined;
  config?: { method?: string; retry?: boolean } | undefined;
  __CANCEL__?: boolean;
  name?: string;
};

export const MAX_READ_RETRIES = 2;
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const READ_METHODS = new Set(['get', 'head']);

export function isCancelled(error: ErrorLike): boolean {
  return !!error?.__CANCEL__ || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError';
}

export function isTimeout(error: ErrorLike): boolean {
  return error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT';
}

/** True when the server could not be reached at all (as opposed to answering with an error). */
export function isNetworkFailure(error: ErrorLike): boolean {
  return !!error && !error.response && !isCancelled(error);
}

export function shouldRetryRead(error: ErrorLike, attempt: number): boolean {
  if (attempt >= MAX_READ_RETRIES || isCancelled(error)) return false;
  const method = (error?.config?.method || 'get').toLowerCase();
  if (!READ_METHODS.has(method) || error?.config?.retry === false) return false;
  if (!error.response) return true;
  return RETRYABLE_STATUS.has(error.response.status ?? 0);
}

/** Short, growing pause with jitter so many clients recovering together do not stampede. */
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const base = [600, 1500][Math.min(attempt, 1)];
  return Math.round(base + random() * 250);
}

function cleanValidationMessage(message: string): string {
  return message.replace(/^Value error,\s*/i, '').replace(/^Assertion failed,\s*/i, '').trim();
}

/** Human-readable message for any request failure. Server-provided `detail` text wins when present. */
export function apiErrorMessage(error: ErrorLike | unknown, fallback = 'Something went wrong. Please try again.'): string {
  const failure = error as ErrorLike;
  if (!failure || isCancelled(failure)) return fallback;
  if (!failure.response) {
    if (isTimeout(failure)) return 'The request timed out. Check your connection and try again.';
    // Not an HTTP error at all (for example a thrown Error from local code).
    if (!failure.config) return failure.message && failure.name !== 'AxiosError' ? failure.message : fallback;
    return "Can't reach WSON right now. Check your connection and try again.";
  }
  const { status = 0, data } = failure.response;
  const detail = data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length && typeof detail[0]?.msg === 'string') return cleanValidationMessage(detail[0].msg);
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (status === 413) return 'That file is too large to upload.';
  if (status >= 500) return 'WSON is having trouble right now. Please try again shortly.';
  return fallback;
}
