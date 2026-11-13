import Constants from 'expo-constants';

function developmentHost() {
  return Constants.expoConfig?.hostUri?.split(':')[0] || 'localhost';
}

const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
if (!__DEV__ && (!configuredUrl || !configuredUrl.startsWith('https://'))) {
  throw new Error('Release builds require EXPO_PUBLIC_API_URL with HTTPS');
}
export const API_URL = (configuredUrl || `http://${process.env.EXPO_PUBLIC_API_HOST || developmentHost()}:8000`).replace(/\/$/, '');
export const WS_URL = API_URL.replace(/^http/, 'ws');

export const IS_STAGING = process.env.EXPO_PUBLIC_APP_ENV === 'staging' || Constants.expoConfig?.extra?.appEnvironment === 'staging';
