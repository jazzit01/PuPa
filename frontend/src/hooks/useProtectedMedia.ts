import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

export function useProtectedMedia(uri: string | undefined, enabled = true) {
  const { userToken } = useAuth();
  const protectedUri = !!uri?.startsWith(`${API_URL}/uploads/`);
  const key = protectedUri && userToken && uri ? `${uri}\n${userToken}` : undefined;
  const [download, setDownload] = useState<{ key: string; url?: string; failed?: boolean }>();

  useEffect(() => {
    if (Platform.OS !== 'web' || !key || !uri || !enabled) return;
    const request = new AbortController();
    let objectUrl: string | undefined;
    setDownload(undefined);
    fetch(uri, { headers: { Authorization: `Bearer ${userToken}` }, signal: request.signal })
      .then(response => { if (!response.ok) throw new Error('Media unavailable'); return response.blob(); })
      .then(blob => {
        if (request.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setDownload({ key, url: objectUrl });
      }).catch(() => {
        if (!request.signal.aborted) setDownload({ key, failed: true });
      });
    return () => {
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [enabled, key, uri, userToken]);

  return useMemo(() => {
    if (!uri || !enabled) return {};
    if (!protectedUri) return { source: { uri } };
    if (!userToken) return { failed: true };
    if (Platform.OS !== 'web') return { source: { uri, headers: { Authorization: `Bearer ${userToken}` } } };
    if (download?.key !== key) return {};
    return download?.url ? { source: { uri: download.url } } : { failed: download?.failed };
  }, [download, enabled, key, protectedUri, uri, userToken]);
}
