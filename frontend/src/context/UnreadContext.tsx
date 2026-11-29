import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { api } from '../api/client';
import { useAuth } from './AuthContext';
interface UnreadContextData { unreadChat: number; unreadNotif: number; refreshUnread: () => void; }
const UnreadContext = createContext<UnreadContextData>({} as UnreadContextData);
export const UnreadProvider = ({ children }: { children: React.ReactNode }) => {
  const { userToken } = useAuth();
  const [unreadChat, setUnreadChat] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const activityDay = useRef('');
  const pending = useRef(false);
  const currentToken = useRef(userToken); currentToken.current = userToken;
  const fetchCounts = useCallback(async () => {
    if (!userToken || pending.current || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
    pending.current = true;
    try {
      // Background badge polling: short timeout, no automatic retries (the next poll is the retry).
      const options = { headers: { Authorization: `Bearer ${userToken}` }, timeout: 10000, retry: false };
      const day = new Date().toISOString().slice(0, 10);
      if (activityDay.current !== day) {
        try {
          await api.post('/users/me/activity', {}, options);
          if (currentToken.current === userToken) activityDay.current = day;
        } catch { /* Metrics must never prevent notification or message badge refresh. */ }
      }
      const [chat, notifications] = await Promise.all([api.get('/chat/unread_count', options), api.get('/notifications/unread_count', options)]);
      if (currentToken.current === userToken) { setUnreadChat(chat.data.count); setUnreadNotif(notifications.data.count); }
    } catch { /* A badge refresh must not interrupt the active screen. */ }
    finally { pending.current = false; }
  }, [userToken]);
  useEffect(() => {
    activityDay.current = '';
    setUnreadChat(0); setUnreadNotif(0);
    if (!userToken) return;
    fetchCounts(); const interval = setInterval(fetchCounts, 15000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') fetchCounts(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, [userToken, fetchCounts]);
  return <UnreadContext.Provider value={{ unreadChat, unreadNotif, refreshUnread: fetchCounts }}>{children}</UnreadContext.Provider>;
};
export const useUnread = () => useContext(UnreadContext);
