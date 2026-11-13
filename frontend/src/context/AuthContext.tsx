import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_URL, IS_STAGING } from '../config';
import { ensureApiReady, subscribeAvailability } from '../utils/apiAvailability';

interface UserData { user_id: string; username: string; }
interface AuthContextType {
  onboardingComplete: boolean;
  refreshOnboarding: () => Promise<void>;
  isLoading: boolean;
  connectionMessage: string | null;
  connectionError: string | null;
  retryConnection: () => void;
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
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const retryConnection = () => { setConnectionError(null); setIsLoading(true); setConnectionAttempt(value => value + 1); };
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
    let active = true;
    const restore = async () => {
      try {
        await ensureApiReady();
        // Legacy plaintext tokens are discarded rather than silently retained.
        await AsyncStorage.multiRemove(['userToken', 'userData']);
        const token = nativeStorage ? await SecureStore.getItemAsync(tokenKey) : null;
        if (token) {
          const response = await axios.get(`${API_URL}/users/me`, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 });
          if (active) {
            setOnboardingComplete(!!response.data.onboarding_complete);
            tokenRef.current = token; setUserToken(token);
            setUserData({ user_id: String(response.data.id), username: response.data.username });
          }
        }
      } catch (error: any) {
        // Remove revoked/expired tokens; transient network failures permit a later retry on restart.
        if (error.response?.status === 401 && nativeStorage) await SecureStore.deleteItemAsync(tokenKey);
        else if (IS_STAGING && active) setConnectionError('The free testing server could not be reached. Your saved login has been kept. Tap Retry to reconnect.');
      } finally { if (active) setIsLoading(false); }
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
    return () => { active = false; unsubscribe(); axios.interceptors.request.eject(requestInterceptor); axios.interceptors.response.eject(interceptor); };
  }, [connectionAttempt]);

  const login = async (token: string, data: UserData) => {
    const profile = await axios.get(`${API_URL}/users/me`, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 });
    setOnboardingComplete(!!profile.data.onboarding_complete);
    if (nativeStorage) await SecureStore.setItemAsync(tokenKey, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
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
  return <AuthContext.Provider value={{ login, logout, isLoading, connectionMessage, connectionError, retryConnection, userToken, userData, onboardingComplete, refreshOnboarding }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
