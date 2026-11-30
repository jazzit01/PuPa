import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { House, Radar, Plus, Sparkles, MessagesSquare } from 'lucide-react-native';
import { useTheme } from '../design/Theme';
import { layout, sizes, space } from '../design/tokens';
import { useUnread } from '../context/UnreadContext';
import HomeScreen from '../screens/HomeScreen';
import InboxScreen from '../screens/InboxScreen';

const Tab = createBottomTabNavigator();
const destinations = {
  Home: { label: 'Home', icon: House },
  Hotspot: { label: 'Hotspot', icon: Radar },
  Create: { label: 'Composer', icon: Plus },
  Explore: { label: 'Collab & Deals', icon: Sparkles },
  InboxTab: { label: 'Inbox & Profile', icon: MessagesSquare },
};

export default function TabNavigator() {
  const { colors } = useTheme();
  const { unreadChat, unreadNotif } = useUnread();
  return <Tab.Navigator screenOptions={({ route }) => {
    const destination = destinations[route.name as keyof typeof destinations];
    const Glyph = destination.icon;
    const unread = route.name === 'InboxTab' && (unreadChat > 0 || unreadNotif > 0);
    return {
      headerShown: false, tabBarHideOnKeyboard: true, tabBarShowLabel: false,
      tabBarAccessibilityLabel: unread ? `${destination.label}, unread activity` : destination.label,
      tabBarButtonTestID: `tab-${route.name}`,
      tabBarActiveTintColor: colors.link, tabBarInactiveTintColor: colors.text,
      tabBarStyle: {
        width: '94%', marginBottom: space.sm, maxWidth: layout.contentWidth - 32, alignSelf: 'center',
        backgroundColor: colors.surface, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 28, elevation: 0, minHeight: sizes.navigation, paddingTop: space.xs,
      },
      tabBarIcon: ({ color, focused }) => route.name === 'Create' ? (
        <View style={[styles.composer, { backgroundColor: colors.accent, shadowColor: colors.accent }]}><Plus color={colors.onAccent} size={26} strokeWidth={2.5} /></View>
      ) : (
        <View style={[styles.destination, focused && { backgroundColor: colors.raised, shadowColor: colors.accent, shadowOpacity: .22, shadowRadius: 9, shadowOffset: { width: 0, height: 0 } }]}>
          {focused && <View style={[styles.indicator, { backgroundColor: colors.link }]} />}
          <Glyph color={color} size={sizes.icon} strokeWidth={focused ? 2.6 : 1.9} />
          {unread && <View style={[styles.dot, { backgroundColor: colors.badge, borderColor: colors.surface }]} />}
        </View>
      ),
    };
  }}>
    <Tab.Screen name="Home" component={HomeScreen} />
    <Tab.Screen name="Hotspot" getComponent={() => require('../screens/HotspotScreen').default} />
    <Tab.Screen name="Create" component={HomeScreen} listeners={({ navigation }) => ({
      tabPress: event => { event.preventDefault(); navigation.navigate('CreatePost'); },
    })} />
    <Tab.Screen name="Explore" getComponent={() => require('../screens/ExploreScreen').default} />
    <Tab.Screen name="InboxTab" component={InboxScreen} />
  </Tab.Navigator>;
}

const styles = StyleSheet.create({
  composer: { width: 54, height: 48, borderRadius: 20, shadowOpacity: .3, shadowOffset: { width: 0, height: 4 }, shadowRadius: 9, elevation: 3, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -9 }] },
  destination: { width: 44, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', bottom: -4, width: 12, height: 2, borderRadius: 1 },
  dot: { position: 'absolute', top: 4, right: 8, width: 9, height: 9, borderRadius: 5, borderWidth: 1 },
});
