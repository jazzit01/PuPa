import React, { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';
import { API_URL } from '../config';

// Define the shape of our context data
interface UnreadContextData {
  unreadChat: number;
  unreadNotif: number;
  refreshUnread: () => void;
}

const UnreadContext = createContext<UnreadContextData>({} as UnreadContextData);

export const UnreadProvider = ({ children }: any) => {
  const { userToken } = useAuth();
  
  // State to hold the badge numbers
  const [unreadChat, setUnreadChat] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);

  // [PuPa LOGIC] Function to fetch current counts from Backend
  const fetchCounts = async () => {
    if (!userToken) return; // Don't fetch if not logged in

    try {
      // 1. Fetch Chat Count
      const chatRes = await axios.get(`${API_URL}/chat/unread_count`, { 
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setUnreadChat(chatRes.data.count);
      
      // 2. Fetch Notification Count
      const notifRes = await axios.get(`${API_URL}/notifications/unread_count`, { 
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setUnreadNotif(notifRes.data.count);

    } catch (e) {
      // Silent fail: If this fails, we just don't show badges. 
      // We don't want to crash the app over a red dot.
      console.log("Badge fetch error (silenced)");
    }
  };

  useEffect(() => {
    fetchCounts();
    
    // [PuPa LOGIC] Poll every 6 seconds to keep badges fresh without overloading the app
    const interval = setInterval(fetchCounts, 6000); 
    
    return () => clearInterval(interval);
  }, [userToken]);

  return (
    <UnreadContext.Provider value={{ unreadChat, unreadNotif, refreshUnread: fetchCounts }}>
      {children}
    </UnreadContext.Provider>
  );
};

export const useUnread = () => useContext(UnreadContext);
