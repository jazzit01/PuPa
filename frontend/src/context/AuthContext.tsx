import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Define the shape of User Data
interface UserData {
  user_id: string;
  username: string;
}

interface AuthContextType {
  isLoading: boolean;
  userToken: string | null;
  userData: UserData | null; // <--- NEW: Holds the user details
  login: (token: string, data: UserData) => void; // <--- UPDATED: Accepts data
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null); // <--- NEW

  const isLoggedIn = async () => {
    try {
      setIsLoading(true);
      let foundToken = await AsyncStorage.getItem('userToken');
      let foundData = await AsyncStorage.getItem('userData'); // <--- CHECK STORAGE
      
      setUserToken(foundToken);
      if (foundData) {
        setUserData(JSON.parse(foundData));
      }
    } catch (e) {
      console.log(`isLoggedIn Error: ${e}`);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    isLoggedIn();
  }, []);

  // UPDATED LOGIN: Saves both Token and Data
  const login = async (token: string, data: UserData) => {
    setIsLoading(true);
    
    // 1. Set State
    setUserToken(token);
    setUserData(data);
    
    // 2. Save to Storage
    await AsyncStorage.setItem('userToken', token);
    await AsyncStorage.setItem('userData', JSON.stringify(data));
    
    setIsLoading(false);
  };

  const logout = async () => {
    setIsLoading(true);
    setUserToken(null);
    setUserData(null);
    await AsyncStorage.removeItem('userToken');
    await AsyncStorage.removeItem('userData');
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider value={{ login, logout, isLoading, userToken, userData }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);