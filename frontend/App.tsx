import React, { useState } from 'react';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';

export default function App() {
  // Simple State Navigation
  const [currentScreen, setCurrentScreen] = useState<'login' | 'signup'>('login');

  if (currentScreen === 'login') {
    // Pass a function to LoginScreen so it can switch to Signup
    return <LoginScreen onNavigate={setCurrentScreen} />;
  } else {
    return <SignupScreen onNavigate={setCurrentScreen} />;
  }
}