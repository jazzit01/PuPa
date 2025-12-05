import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthProvider, useAuth } from './src/context/AuthContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import TabNavigator from './src/navigation/TabNavigator';
import PostDetailsScreen from './src/screens/PostDetailsScreen';
import UserProfileScreen from './src/screens/UserProfileScreen';
import InboxScreen from './src/screens/InboxScreen'; // <--- NEW
import ChatScreen from './src/screens/ChatScreen';   // <--- NEW

const Stack = createNativeStackNavigator();

const AppNav = () => {
  const { isLoading, userToken } = useAuth();
  const [forceLoad, setForceLoad] = useState(false);
  
  useEffect(() => {
    const timer = setTimeout(() => setForceLoad(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading && !forceLoad) {
    return (
      <View style={{flex:1, justifyContent:'center', alignItems:'center'}}>
        <ActivityIndicator size="large" color="#008080" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken !== null ? (
          <>
            <Stack.Screen name="MainTabs" component={TabNavigator} />
            <Stack.Screen name="PostDetails" component={PostDetailsScreen} />
            <Stack.Screen name="UserProfile" component={UserProfileScreen} />
            {/* REGISTER CHAT SCREENS */}
            <Stack.Screen name="Inbox" component={InboxScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login">
              {(props) => (
                <LoginScreen 
                  onNavigate={(screen) => props.navigation.navigate(screen === 'signup' ? 'Signup' : 'Login')} 
                  navigation={props.navigation}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Signup">
              {(props) => (
                <SignupScreen 
                  onNavigate={(screen) => props.navigation.navigate(screen === 'login' ? 'Login' : 'Signup')} 
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppNav />
    </AuthProvider>
  );
}