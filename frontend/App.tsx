import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

// Contexts
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { UnreadProvider, useUnread } from './src/context/UnreadContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import HomeScreen from './src/screens/HomeScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import HotspotScreen from './src/screens/HotspotScreen';
import CreatePostScreen from './src/screens/CreatePostScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import EditProfileScreen from './src/screens/EditProfileScreen';
import InboxScreen from './src/screens/InboxScreen';
import ChatScreen from './src/screens/ChatScreen';
import PostDetailsScreen from './src/screens/PostDetailsScreen';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

// --- 1. The Bottom Tabs ---
function AppTabs() {
  const { unreadChat, unreadNotif } = useUnread();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: '#008080',
        tabBarInactiveTintColor: '#999',
        tabBarIcon: ({ color, size, focused }) => {
          let iconName: any;
          if (route.name === 'Feed') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Explore') iconName = focused ? 'search' : 'search-outline';
          else if (route.name === 'Hotspot') iconName = focused ? 'map' : 'map-outline';
          else if (route.name === 'Activity') iconName = focused ? 'heart' : 'heart-outline';
          else if (route.name === 'Inbox') iconName = focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline';

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        // Red Badges
        tabBarBadge: 
            (route.name === 'Inbox' && unreadChat > 0) ? unreadChat : 
            (route.name === 'Activity' && unreadNotif > 0) ? unreadNotif : undefined,
      })}
    >
      <Tab.Screen name="Feed" component={HomeScreen} />
      <Tab.Screen name="Explore" component={ExploreScreen} />
      <Tab.Screen name="Hotspot" component={HotspotScreen} />
      <Tab.Screen name="Activity" component={NotificationsScreen} />
      <Tab.Screen name="Inbox" component={InboxScreen} />
    </Tab.Navigator>
  );
}

// --- 2. The Main Stack Logic ---
function AppNavigator() {
  const { userToken } = useAuth();

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken == null ? (
          // AUTH STACK
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
          </>
        ) : (
          // APP STACK
          <>
            <Stack.Screen name="HomeTabs" component={AppTabs} />
            
            <Stack.Screen name="CreatePost" component={CreatePostScreen} />
            <Stack.Screen name="PostDetails" component={PostDetailsScreen} />
            <Stack.Screen name="UserProfile" component={ProfileScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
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