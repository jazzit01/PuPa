import React from 'react';
import { View, Platform, ActivityIndicator, SafeAreaView, Text, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Search, Plus, MapPin, User } from 'lucide-react-native'; // <--- NEW ICONS

// Contexts
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { UnreadProvider } from './src/context/UnreadContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import SelectPlanScreen from './src/screens/SelectPlanScreen';
import HomeScreen from './src/screens/HomeScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import FollowListScreen from './src/screens/FollowListScreen';
import HotspotScreen from './src/screens/HotspotScreen';
import CreatePostScreen from './src/screens/CreatePostScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import EditProfileScreen from './src/screens/EditProfileScreen';
import InboxScreen from './src/screens/InboxScreen';
import ChatScreen from './src/screens/ChatScreen';
import PostDetailsScreen from './src/screens/PostDetailsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

// --- 1. The Tab Navigator (Home - Explore - Create - Hotspot - Profile) ---
function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false, // Clean look (Icons only)
        tabBarActiveTintColor: '#008080', // Teal
        tabBarInactiveTintColor: '#999',  // Grey
        tabBarStyle: {
          height: Platform.OS === 'ios' ? 85 : 65, // Taller for modern look
          paddingTop: 10,
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderTopColor: '#f0f0f0',
          elevation: 10, // Android shadow
          shadowColor: '#000', // iOS shadow
          shadowOpacity: 0.1,
          shadowRadius: 10,
        },
      }}
    >
      {/* Tab 1: Home */}
      <Tab.Screen 
        name="Home" 
        component={HomeScreen} 
        options={{
          tabBarIcon: ({ color }) => <Home color={color} size={28} />,
        }}
      />

      {/* Tab 2: Explore */}
      <Tab.Screen 
        name="Explore" 
        component={ExploreScreen} 
        options={{
          tabBarIcon: ({ color }) => <Search color={color} size={28} />,
        }}
      />

      {/* Tab 3: Create (Floating Button) */}
      <Tab.Screen 
        name="Create" 
        component={CreatePostScreen} 
        options={{
          tabBarIcon: () => (
            <View style={{
              top: -20, // Float upwards
              width: 55, height: 55,
              borderRadius: 30,
              backgroundColor: '#008080', // PuPa Teal
              justifyContent: 'center', alignItems: 'center',
              shadowColor: '#008080', shadowOpacity: 0.4, shadowRadius: 8, elevation: 6
            }}>
              <Plus color="#fff" size={32} strokeWidth={3} />
            </View>
          ),
        }}
      />

      {/* Tab 4: Hotspot */}
      <Tab.Screen 
        name="Hotspot" 
        component={HotspotScreen} 
        options={{
          tabBarIcon: ({ color }) => <MapPin color={color} size={28} />,
        }}
      />

      {/* Tab 5: Profile */}
      <Tab.Screen 
        name="Profile" 
        component={ProfileScreen} 
        options={{
          tabBarIcon: ({ color }) => <User color={color} size={28} />,
        }}
      />
    </Tab.Navigator>
  );
}

// --- 2. The Main Stack Logic ---
function AppNavigator() {
  const { userToken, isLoading } = useAuth();

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#008080" />
        <Text style={styles.loadingBrand}>PuPa</Text>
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
        ) : (
          // APP STACK
          <>
            {/* The Tabs are the main entry point */}
            <Stack.Screen name="HomeTabs" component={AppTabs} />
            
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
