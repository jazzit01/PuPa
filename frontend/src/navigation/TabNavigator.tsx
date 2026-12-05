import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { House, Radar, Plus, Search, UserRound } from 'lucide-react-native';
import { useTheme } from '../design/Theme';
import { layout, sizes, space } from '../design/tokens';
import HomeScreen from '../screens/HomeScreen';

const Tab = createBottomTabNavigator();
const destinations = {
  Home: { label: 'Home', icon: House },
  Hotspot: { label: 'Hotspot', icon: Radar },
  Create: { label: 'Composer', icon: Plus },
  Explore: { label: 'Explore', icon: Search },
  Profile: { label: 'Profile', icon: UserRound },
};

export default function TabNavigator() {
  const { colors } = useTheme();
  return <Tab.Navigator screenOptions={({ route }) => {
    const destination = destinations[route.name as keyof typeof destinations];
    const Glyph = destination.icon;
    return {
      headerShown: false, tabBarHideOnKeyboard: true, tabBarShowLabel: false,
      tabBarAccessibilityLabel: destination.label,
      tabBarButtonTestID: `tab-${route.name}`,
      tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.text,
      tabBarStyle: {
        width: '94%', marginBottom: space.sm, maxWidth: layout.contentWidth - 32, alignSelf: 'center',
        backgroundColor: colors.surface, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 28, elevation: 0, minHeight: sizes.navigation, paddingTop: space.xs,
      },
      tabBarIcon: ({ color, focused }) => route.name === 'Create' ? (
        <View style={[styles.composer, { backgroundColor: colors.accent, shadowColor: colors.accent }]}><Plus color={colors.onAccent} size={26} strokeWidth={2.5} /></View>
      ) : (
        <View style={[styles.destination, focused && { backgroundColor: colors.raised, shadowColor: colors.accent, shadowOpacity: .22, shadowRadius: 9, shadowOffset: { width: 0, height: 0 } }]}>
          {focused && <View style={[styles.indicator, { backgroundColor: colors.accent }]} />}
          <Glyph color={color} size={sizes.icon} strokeWidth={focused ? 2.6 : 1.9} />
        </View>
      ),
    };
  }}>
    <Tab.Screen name="Home" component={HomeScreen} />
    <Tab.Screen name="Explore" getComponent={() => require('../screens/ExploreScreen').default} />
    <Tab.Screen name="Create" component={HomeScreen} listeners={({ navigation }) => ({
      tabPress: event => { event.preventDefault(); navigation.navigate('CreatePost'); },
    })} />
    <Tab.Screen name="Hotspot" getComponent={() => require('../screens/HotspotScreen').default} />
    <Tab.Screen name="Profile" getComponent={() => require('../screens/ProfileScreen').default} />
  </Tab.Navigator>;
}

const styles = StyleSheet.create({
  composer: { width: 54, height: 48, borderRadius: 20, shadowOpacity: .3, shadowOffset: { width: 0, height: 4 }, shadowRadius: 9, elevation: 3, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -9 }] },
  destination: { width: 44, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', bottom: -4, width: 12, height: 2, borderRadius: 1 },
});
