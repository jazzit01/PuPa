import Constants from 'expo-constants';
import { resolveApiOrigin } from './utils/apiOrigin';

function developmentHost() {
  return Constants.expoConfig?.hostUri?.split(':')[0] || 'localhost';
}

const resolved = resolveApiOrigin(process.env.EXPO_PUBLIC_API_URL, __DEV__,
  process.env.EXPO_PUBLIC_API_HOST || developmentHost());
export const API_URL = resolved?.origin ?? 'https://wson-api.invalid';
export const API_HOST = resolved?.host ?? 'wson-api.invalid';
export const API_CONFIGURED = !!resolved && !/\.invalid(?::\d+)?$/.test(API_HOST);
export const WS_URL = API_URL.replace(/^http/, 'ws');

export const IS_STAGING = process.env.EXPO_PUBLIC_APP_ENV === 'staging' || Constants.expoConfig?.extra?.appEnvironment === 'staging';
