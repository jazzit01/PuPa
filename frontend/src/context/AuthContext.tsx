import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_URL } from '../config';
import { authClient, retryAuthOnce } from '../api/auth';
import { restoreWithinDeadline } from '../utils/sessionRestore';
import { ensureApiReady, subscribeAvailability } from '../utils/apiAvailability';

interface UserData { user_id: string; username: string; }
interface AuthContextType {
  onboardingComplete: boolean;
  refreshOnboarding: () => Promise<void>;
  isLoading: boolean;
  connectionMessage: string | null;
  userToken: string | null;
  userData: UserData | null;
  login: (token: string, data: UserData) => Promise<void>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthContextType>({} as AuthContextType);
const tokenKey = 'wson.accessToken';
const nativeStorage = Platform.OS !== 'web';

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const tokenRef = useRef<string | null>(null);

  const clearSession = async () => {
    tokenRef.current = null; setUserToken(null); setUserData(null); setOnboardingComplete(false);
    if (nativeStorage) await SecureStore.deleteItemAsync(tokenKey);
    await AsyncStorage.multiRemove(['userToken', 'userData']);
  };

  useEffect(() => {
    const startup = new AbortController();
    // Keep the wake-up interceptor for interactive requests. Startup has its own deadline.
    const sessionApi = axios.create();
    const restore = async () => {
      void AsyncStorage.multiRemove(['userToken', 'userData']).catch(() => {});
      try {
        const session = await restoreWithinDeadline(async signal => {
          const token = nativeStorage ? await SecureStore.getItemAsync(tokenKey) : null;
          if (!token || signal.aborted) return;
          const { data } = await sessionApi.get(`${API_URL}/users/me`, {
            headers: { Authorization: `Bearer ${token}` }, signal,
          });
          if (typeof data?.id !== 'number' || typeof data?.username !== 'string' ||
              typeof data?.onboarding_complete !== 'boolean') return;
          return { token, data };
        }, startup.signal);
        if (session && !startup.signal.aborted) {
          setOnboardingComplete(!!session.data.onboarding_complete);
          tokenRef.current = session.token;
          setUserToken(session.token);
          setUserData({ user_id: String(session.data.id), username: session.data.username });
        }
      } catch (error) {
        // Keep the saved token on transient errors. Only an explicit 401 invalidates it.
        if (!startup.signal.aborted && nativeStorage && axios.isAxiosError(error) && error.response?.status === 401) {
          void SecureStore.deleteItemAsync(tokenKey).catch(() => {});
        }
      } finally {
        if (!startup.signal.aborted) setIsLoading(false);
      }
    };
    const unsubscribe = subscribeAvailability(setConnectionMessage);
    const requestInterceptor = axios.interceptors.request.use(async request => {
      if (request.url?.startsWith(`${API_URL}/`) && request.url !== `${API_URL}/auth/logout`) await ensureApiReady();
      return request;
    });
    const interceptor = axios.interceptors.response.use((response) => response, async (error) => {
      const requestUrl = error.config?.url || '';
      const auth = error.config?.headers?.Authorization;
      if (error.response?.status === 401 && requestUrl.startsWith(`${API_URL}/`) && tokenRef.current && auth === `Bearer ${tokenRef.current}`) {
        await clearSession();
      }
      return Promise.reject(error);
    });
    restore();
    return () => { startup.abort(); unsubscribe(); axios.interceptors.request.eject(requestInterceptor); axios.interceptors.response.eject(interceptor); };
  }, []);

  const login = async (token: string, data: UserData) => {
    const { data: onboarding } = await retryAuthOnce(() => authClient.get<{ complete: boolean }>(`${API_URL}/users/me/onboarding`, {
      headers: { Authorization: `Bearer ${token}` },
    }));
    if (typeof onboarding?.complete !== 'boolean') {
      throw new Error('Signed in, but the API returned an unexpected onboarding response.');
    }
    if (nativeStorage) {
      try {
        await SecureStore.setItemAsync(tokenKey, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      } catch {
        throw new Error('Signed in, but this device could not save the session securely.');
      }
    }
    setOnboardingComplete(onboarding.complete);
    tokenRef.current = token; setUserToken(token); setUserData({ ...data, user_id: String(data.user_id) });
  };
  const refreshOnboarding = async () => {
    const result = await axios.get(`${API_URL}/users/me/onboarding`, { headers: { Authorization: `Bearer ${tokenRef.current}` } });
    setOnboardingComplete(!!result.data.complete);
  };
  const logout = async () => {
    try {
      if (tokenRef.current) await axios.post(`${API_URL}/auth/logout`, {}, { headers: { Authorization: `Bearer ${tokenRef.current}` }, timeout: 5000 });
    } catch { /* Local signout remains available offline. */ }
    finally { await clearSession(); }
  };
  return <AuthContext.Provider value={{ login, logout, isLoading, connectionMessage, userToken, userData, onboardingComplete, refreshOnboarding }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
