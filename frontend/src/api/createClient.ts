import axios from 'axios';
import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { reportReachable, reportUnreachable } from './connectivity.ts';
import { isNetworkFailure, retryDelayMs, shouldRetryRead } from './policy.ts';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Set to false to disable automatic retry of a read (for example background polling). */
    retry?: boolean;
    /** Internal attempt counter. */
    retryAttempt?: number;
  }
}

export type ApiSession = { getToken: () => string | null; onUnauthorized: () => void | Promise<void> };

export type ClientOptions = {
  baseURL: string;
  timeoutMs?: number;
  /** Awaited before each request except sign-out (free staging hosts may be asleep). */
  ensureReady?: () => Promise<void>;
  pause?: (ms: number) => Promise<void>;
  adapter?: any;
};

export type ApiClient = AxiosInstance & { configureSession: (session: ApiSession) => () => void };

/**
 * Builds the single WSON HTTP client (React Native free, so it is unit tested under Node).
 *
 * - Paths are relative to baseURL (`api.get('/posts/feed')`).
 * - The signed-in bearer token is attached automatically; an explicit Authorization header wins
 *   (used while validating a token before it becomes the active session).
 * - Every request has a timeout, so a hung connection always ends in a visible error.
 * - Reads that fail transiently are retried twice with backoff; mutations never are.
 * - A 401 for the active token clears the session once, wherever the request came from.
 */
export function createApiClient(options: ClientOptions): ApiClient {
  const instance = axios.create({ baseURL: options.baseURL, timeout: options.timeoutMs ?? 15000, adapter: options.adapter }) as ApiClient;
  const pause = options.pause ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let session: ApiSession | null = null;

  instance.configureSession = (next: ApiSession) => {
    session = next;
    return () => { if (session === next) session = null; };
  };

  instance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    if (config.url !== '/auth/logout') await options.ensureReady?.();
    const token = session?.getToken() ?? null;
    if (token && !config.headers.has('Authorization')) config.headers.set('Authorization', `Bearer ${token}`);
    return config;
  });

  instance.interceptors.response.use(
    (response) => { reportReachable(); return response; },
    async (error: AxiosError) => {
      const config = error.config;
      if (isNetworkFailure(error as any)) reportUnreachable(); else if (error.response) reportReachable();
      const attempt = config?.retryAttempt ?? 0;
      if (config && shouldRetryRead(error as any, attempt)) {
        config.retryAttempt = attempt + 1;
        await pause(retryDelayMs(attempt));
        return instance.request(config);
      }
      const token = session?.getToken() ?? null;
      const sent = config?.headers?.get?.('Authorization') ?? config?.headers?.Authorization;
      if (error.response?.status === 401 && token && sent === `Bearer ${token}`) await session?.onUnauthorized();
      return Promise.reject(error);
    },
  );
  return instance;
}
