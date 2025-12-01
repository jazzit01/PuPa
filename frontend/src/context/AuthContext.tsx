import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, View } from 'react-native';

// Define what the Context looks like
interface AuthContextType {
  isLoading: boolean;
  userToken: string | null;
  login: (token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState<string | null>(null);

  // 1. Check for stored token when App starts
  const isLoggedIn = async () => {
    try {
      setIsLoading(true);
      let foundToken = await AsyncStorage.getItem('userToken');
      setUserToken(foundToken);
    } catch (e) {
      console.log(`isLoggedIn Error: ${e}`);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    isLoggedIn();
  }, []);

  // 2. Login Function (Saves Token)
  const login = async (token: string) => {
    setIsLoading(true);
    setUserToken(token);
    await AsyncStorage.setItem('userToken', token);
    setIsLoading(false);
  };

  // 3. Logout Function (Removes Token)
  const logout = async () => {
    setIsLoading(true);
    setUserToken(null);
    await AsyncStorage.removeItem('userToken');
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider value={{ login, logout, isLoading, userToken }}>
      {children}
    </AuthContext.Provider>
  );
};

// Helper hook to use the context easily
export const useAuth = () => useContext(AuthContext);