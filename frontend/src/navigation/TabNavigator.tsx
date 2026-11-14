import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../design/Theme';
import HomeScreen from '../screens/HomeScreen';
const Tab = createBottomTabNavigator();
const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { Home: 'home-outline', Explore: 'search-outline', Create: 'add-circle-outline', Hotspot: 'location-outline', Profile: 'person-outline' };
export default function TabNavigator() {
  const { colors } = useTheme();
  return <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarHideOnKeyboard: true, tabBarShowLabel: true,
    tabBarAccessibilityLabel: route.name, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, elevation: 0, paddingTop: 6, minHeight: 64 },
    tabBarIcon: ({ color }) => <Ionicons name={icons[route.name]} color={color} size={24} />,
  })}>
    <Tab.Screen name="Home" component={HomeScreen} />
    <Tab.Screen name="Explore" getComponent={() => require('../screens/ExploreScreen').default} />
    <Tab.Screen name="Create" getComponent={() => require('../screens/CreatePostScreen').default} />
    <Tab.Screen name="Hotspot" getComponent={() => require('../screens/HotspotScreen').default} />
    <Tab.Screen name="Profile" getComponent={() => require('../screens/ProfileScreen').default} />
  </Tab.Navigator>;
}
