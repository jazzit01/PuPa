import Constants from 'expo-constants';
import { RENDER_API_ORIGIN, resolveApiOrigin } from './utils/apiOrigin';

function developmentHost() {
  return Constants.expoConfig?.hostUri?.split(':')[0] || 'localhost';
}

const resolved = resolveApiOrigin(process.env.EXPO_PUBLIC_API_URL, __DEV__,
  process.env.EXPO_PUBLIC_API_HOST || developmentHost());
export const API_URL = resolved?.origin ?? RENDER_API_ORIGIN;
export const WS_URL = API_URL.replace(/^http/, 'ws');

export const IS_STAGING = process.env.EXPO_PUBLIC_APP_ENV === 'staging' || Constants.expoConfig?.extra?.appEnvironment === 'staging';
