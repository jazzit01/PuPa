import Constants from 'expo-constants';

const FALLBACK_API_HOST = '10.158.107.68';

function extractExpoHost() {
  const candidateHosts = [
    Constants.expoConfig?.hostUri,
    (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost,
    (Constants as any)?.manifest?.debuggerHost,
  ].filter(Boolean) as string[];

  for (const candidate of candidateHosts) {
    const host = candidate.split(':')[0]?.trim();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return host;
    }
  }

  return null;
}

const resolvedHost = process.env.EXPO_PUBLIC_API_HOST || extractExpoHost() || FALLBACK_API_HOST;

export const API_URL = `http://${resolvedHost}:8000`;
export const WS_URL = `ws://${resolvedHost}:8000`;
