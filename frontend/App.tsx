import React from 'react';
import { ActivityIndicator, SafeAreaView, Text, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

// Contexts
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { UnreadProvider } from './src/context/UnreadContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import SelectPlanScreen from './src/screens/SelectPlanScreen';
import FollowListScreen from './src/screens/FollowListScreen';
import CreatePostScreen from './src/screens/CreatePostScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import EditProfileScreen from './src/screens/EditProfileScreen';
import InboxScreen from './src/screens/InboxScreen';
import ChatScreen from './src/screens/ChatScreen';
import PostDetailsScreen from './src/screens/PostDetailsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SafetyScreen from './src/screens/SafetyScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import CommunityScreen from './src/screens/CommunityScreen';
import CommunityDetailScreen from './src/screens/CommunityDetailScreen';
import TopicFeedScreen from './src/screens/TopicFeedScreen';
import HotspotAreaScreen from './src/screens/HotspotAreaScreen';
import TabNavigator from './src/navigation/TabNavigator';

const Stack = createStackNavigator();

// --- 2. The Main Stack Logic ---
function AppNavigator() {
  const { userToken, isLoading, onboardingComplete } = useAuth();

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#008080" />
        <Text style={styles.loadingBrand}>WSON</Text>
        <Text style={styles.loadingText}>Restoring your session...</Text>
      </SafeAreaView>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken == null ? (
          // AUTH STACK
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="SelectPlan" component={SelectPlanScreen} />
          </>
        ) : !onboardingComplete ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : (
          // APP STACK
          <>
            {/* The Tabs are the main entry point */}
            <Stack.Screen name="HomeTabs" component={TabNavigator} />
            
            {/* Other Screens pushed on top */}
            <Stack.Screen name="CreatePost" component={CreatePostScreen} />
            <Stack.Screen name="FollowList" component={FollowListScreen} options={{ headerShown: false }} />
            <Stack.Screen name="PostDetails" component={PostDetailsScreen} />
            <Stack.Screen name="UserProfile" component={ProfileScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="Inbox" component={InboxScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="Safety" component={SafetyScreen} />
            <Stack.Screen name="Community" component={CommunityScreen} />
            <Stack.Screen name="CommunityDetail" component={CommunityDetailScreen} />
            <Stack.Screen name="TopicFeed" component={TopicFeedScreen} />
            <Stack.Screen name="HotspotArea" component={HotspotAreaScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// --- 3. Root App Component ---
export default function App() {
  return (
    <AuthProvider>
      <UnreadProvider>
        <AppNavigator />
      </UnreadProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingBrand: {
    marginTop: 18,
    fontSize: 28,
    fontWeight: '900',
    color: '#008080',
    letterSpacing: -0.8,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 14,
    color: '#667085',
  },
});
