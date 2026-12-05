import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import axios from 'axios';
import { useAuth } from './AuthContext';
import { API_URL, WS_URL } from '../config';
interface UnreadContextData { unreadChat: number; unreadNotif: number; pingRevision: number; refreshUnread: () => void; }
const UnreadContext = createContext<UnreadContextData>({} as UnreadContextData);
export const UnreadProvider = ({ children }: { children: React.ReactNode }) => {
  const { userToken } = useAuth();
  const [unreadChat, setUnreadChat] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [pingRevision, setPingRevision] = useState(0);
  const activityDay = useRef('');
  const pending = useRef(false);
  const currentToken = useRef(userToken); currentToken.current = userToken;
  const fetchCounts = useCallback(async () => {
    if (!userToken || pending.current || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
    pending.current = true;
    try {
      const options = { headers: { Authorization: `Bearer ${userToken}` }, timeout: 10000 };
      const day = new Date().toISOString().slice(0, 10);
      if (activityDay.current !== day) {
        try {
          await axios.post(`${API_URL}/users/me/activity`, {}, options);
          if (currentToken.current === userToken) activityDay.current = day;
        } catch { /* Metrics must never prevent notification or message badge refresh. */ }
      }
      const [chat, notifications] = await Promise.all([axios.get(`${API_URL}/chat/unread_count`, options), axios.get(`${API_URL}/notifications/unread_count`, options)]);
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
  useEffect(() => {
    if (!userToken) return;
    let disposed = false;
    let socket: WebSocket | undefined;
    let reconnect: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      if (disposed) return;
      const connection = new WebSocket(`${WS_URL}/chat/ws`);
      socket = connection;
      connection.onopen = () => connection.send(JSON.stringify({ token: userToken }));
      connection.onmessage = message => {
        if (disposed) return;
        try {
          const { event } = JSON.parse(message.data);
          if (['message.new', 'message.deleted', 'conversation.deleted', 'conversation.read',
            'conversation.settings', 'conversation.unavailable'].includes(event)) {
            setPingRevision(revision => revision + 1);
            void fetchCounts();
          }
        } catch { /* HTTP refresh remains available. */ }
      };
      connection.onclose = event => {
        if (!disposed && event.code !== 4401) reconnect = setTimeout(connect, 5000);
      };
    }

    connect();
    const timer = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
    }, 25000);
    return () => {
      disposed = true;
      clearInterval(timer);
      clearTimeout(reconnect);
      socket?.close();
    };
  }, [fetchCounts, userToken]);

  return <UnreadContext.Provider value={{ unreadChat, unreadNotif, pingRevision, refreshUnread: fetchCounts }}>{children}</UnreadContext.Provider>;
};
export const useUnread = () => useContext(UnreadContext);
