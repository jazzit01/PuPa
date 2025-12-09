import React, { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';
import { API_URL } from '../config';

interface UnreadContextData {
  unreadChat: number;
  unreadNotif: number;
  refreshUnread: () => void;
}

const UnreadContext = createContext<UnreadContextData>({} as UnreadContextData);

export const UnreadProvider = ({ children }: any) => {
  const { userToken } = useAuth();
  const [unreadChat, setUnreadChat] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);

  const fetchCounts = async () => {
    if (!userToken) return;
    try {
      const chatRes = await axios.get(`${API_URL}/chat/unread_count`, { headers: { Authorization: `Bearer ${userToken}` }});
      setUnreadChat(chatRes.data.count);
      
      // For Notifications, since we don't have is_read in DB yet, we can skip or implement later.
      // const notifRes = await axios.get(`${API_URL}/users/notifications/unread_count`, ...);
      // setUnreadNotif(notifRes.data.count);
    } catch (e) {
      // silent fail
    }
  };

  useEffect(() => {
    fetchCounts();
    const interval = setInterval(fetchCounts, 5000); // Check every 5s
    return () => clearInterval(interval);
  }, [userToken]);

  return (
    <UnreadContext.Provider value={{ unreadChat, unreadNotif, refreshUnread: fetchCounts }}>
      {children}
    </UnreadContext.Provider>
  );
};

export const useUnread = () => useContext(UnreadContext);