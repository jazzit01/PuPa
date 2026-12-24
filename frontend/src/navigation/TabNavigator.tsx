import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { BottomTabBar } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { setBottomBarHeight } from '../feedback/bottomInset';
import { showNavigationLabels } from '../design/tokens';
import { sizes, space, typography } from '../design/tokens';
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Icon as Ionicons } from '../design/Icon';
import { useTheme } from '../design/Theme';
import HomeScreen from '../screens/HomeScreen';
const Tab = createBottomTabNavigator();
/** Reports the tab bar's real height so toasts and the offline notice float above it. */
function MeasuredTabBar(props: BottomTabBarProps) {
  useEffect(() => () => setBottomBarHeight(0), []);
  return <View onLayout={(event) => setBottomBarHeight(event.nativeEvent.layout.height)}><BottomTabBar {...props} /></View>;
}
const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { Home: 'home-outline', Explore: 'search-outline', Create: 'add-circle-outline', Hotspot: 'location-outline', Profile: 'person-outline' };
export default function TabNavigator() {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return <Tab.Navigator tabBar={(props) => <MeasuredTabBar {...props} />} screenOptions={({ route }) => ({ headerShown: false, tabBarHideOnKeyboard: true, tabBarShowLabel: showNavigationLabels(fontScale),
    tabBarAccessibilityLabel: route.name === 'Explore' ? 'Search' : route.name, tabBarActiveTintColor: colors.link, tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { ...typography.caption, fontWeight: '600' },
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, elevation: 0, paddingTop: space.xs, minHeight: sizes.navigation },
    tabBarLabelPosition: 'below-icon',
    tabBarItemStyle: { minHeight: sizes.control },
    tabBarIcon: ({ color }) => <Ionicons name={icons[route.name]} color={color} size={sizes.icon} />,
  })}>
    <Tab.Screen name="Home" component={HomeScreen} />
    <Tab.Screen name="Hotspot" getComponent={() => require('../screens/HotspotScreen').default} />
    <Tab.Screen name="Create" getComponent={() => require('../screens/CreatePostScreen').default} />
    <Tab.Screen name="Explore" options={{ tabBarLabel: 'Search' }} getComponent={() => require('../screens/ExploreScreen').default} />
    <Tab.Screen name="Profile" getComponent={() => require('../screens/ProfileScreen').default} />
  </Tab.Navigator>;
}
