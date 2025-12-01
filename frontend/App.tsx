import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthProvider, useAuth } from './src/context/AuthContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import HomeScreen from './src/screens/HomeScreen';

const Stack = createNativeStackNavigator();

// Create a component that handles the Navigation Logic
const AppNav = () => {
  const { isLoading, userToken } = useAuth();

  // 1. Show Loading Spinner while checking AsyncStorage
  if (isLoading) {
    return (
      <View style={{flex:1, justifyContent:'center', alignItems:'center'}}>
        <ActivityIndicator size="large" color="#008080" />
      </View>
    );
  }

  // 2. The Logic Switch
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken !== null ? (
          // --- USER IS LOGGED IN ---
          <Stack.Screen name="Home" component={HomeScreen} />
        ) : (
          // --- USER IS LOGGED OUT ---
          <>
            <Stack.Screen name="Login">
              {(props) => <LoginScreen onNavigate={(screen) => props.navigation.navigate(screen === 'signup' ? 'Signup' : 'Login')} />}
            </Stack.Screen>
            <Stack.Screen name="Signup">
              {(props) => <SignupScreen onNavigate={(screen) => props.navigation.navigate(screen === 'login' ? 'Login' : 'Signup')} />}
            </Stack.Screen>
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