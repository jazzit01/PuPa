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
  userData: UserData | null; 
  login: (token: string, data: UserData) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isLoading, setIsLoading] = useState(true); // Default to loading to check storage
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);

  const isLoggedIn = async () => {
    try {
      // Check storage for existing session
      let foundToken = await AsyncStorage.getItem('userToken');
      let foundData = await AsyncStorage.getItem('userData'); 
      
      if (foundToken && foundData) {
        setUserToken(foundToken);
        setUserData(JSON.parse(foundData));
      }
    } catch (e) {
      console.log(`isLoggedIn Error: ${e}`);
    }
    // Always stop loading, even if no token found
    setIsLoading(false);
  };

  useEffect(() => {
    isLoggedIn();
  }, []);

  const login = async (token: string, data: UserData) => {
    // 1. Save to Storage
    await AsyncStorage.setItem('userToken', token);
    await AsyncStorage.setItem('userData', JSON.stringify(data));

    // 2. Update State (Triggers App Navigation)
    setUserToken(token);
    setUserData(data);
  };

  const logout = async () => {
    setIsLoading(true);
    try {
        // 1. Clear Storage
        await AsyncStorage.removeItem('userToken');
        await AsyncStorage.removeItem('userData');
        
        // 2. Clear State
        setUserToken(null);
        setUserData(null);
    } catch(e) {
        console.log("Logout Error", e);
    }
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider value={{ login, logout, isLoading, userToken, userData }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);