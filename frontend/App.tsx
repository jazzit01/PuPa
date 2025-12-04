import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthProvider, useAuth } from './src/context/AuthContext';

// Import all Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import PostDetailsScreen from './src/screens/PostDetailsScreen';
import TabNavigator from './src/navigation/TabNavigator'; // The 5-Tab Bar

const Stack = createNativeStackNavigator();

// Create the Navigation Controller
const AppNav = () => {
  const { isLoading, userToken } = useAuth();

  // 1. Show Loading Spinner while checking memory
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
          // Show the 5-Tab Bottom Bar
           <Stack.Screen name="MainTabs" component={TabNavigator} />
        ) : (
          // --- USER IS LOGGED OUT ---
          <>
            <Stack.Screen name="Login">
              {(props) => (
                <LoginScreen 
                  onNavigate={(screen) => props.navigation.navigate(screen === 'signup' ? 'Signup' : 'Login')} 
                  navigation={props.navigation} // <--- ✅ THE FIX: Passing the navigation tool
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
        <Stack.Screen name="PostDetails" component={PostDetailsScreen} />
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