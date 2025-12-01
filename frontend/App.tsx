import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Import Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import HomeScreen from './src/screens/HomeScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
        
        {/* The Login Screen */}
        <Stack.Screen name="Login">
          {(props) => (
            <LoginScreen 
              onNavigate={(screen) => props.navigation.navigate(screen === 'signup' ? 'Signup' : 'Login')} 
              // We pass a special prop to let Login navigate to Home on success
              navigation={props.navigation}
            />
          )}
        </Stack.Screen>

        {/* The Signup Screen */}
        <Stack.Screen name="Signup">
          {(props) => (
            <SignupScreen 
              onNavigate={(screen) => props.navigation.navigate(screen === 'login' ? 'Login' : 'Signup')} 
            />
          )}
        </Stack.Screen>

        {/* The Home Screen (The Feed) */}
        <Stack.Screen name="Home" component={HomeScreen} />

      </Stack.Navigator>
    </NavigationContainer>
  );
}