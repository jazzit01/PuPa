import React from 'react';
import { View, Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Search, Plus, MapPin, User } from 'lucide-react-native'; // <--- NEW ICONS

// Import Screens
import HomeScreen from '../screens/HomeScreen';





const Tab = createBottomTabNavigator();

export default function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: true,
        tabBarAccessibilityLabel: route.name,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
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
      })}
    >
      {/* 1. HOME */}
      <Tab.Screen 
        name="Home" 
        component={HomeScreen} 
        options={{
          tabBarIcon: ({ color, size }) => <Home color={color} size={28} />,
        }}
      />

      {/* 2. EXPLORE */}
      <Tab.Screen 
        name="Explore" 
        getComponent={() => require('../screens/ExploreScreen').default}
        options={{
          tabBarIcon: ({ color, size }) => <Search color={color} size={28} />,
        }}
      />

      {/* 3. CREATE (Floating Button) */}
      <Tab.Screen 
        name="Create" 
        getComponent={() => require('../screens/CreatePostScreen').default}
        options={{
          tabBarIcon: ({ focused }) => (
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

      {/* 4. HOTSPOT */}
      <Tab.Screen 
        name="Hotspot" 
        getComponent={() => require('../screens/HotspotScreen').default}
        options={{
          tabBarIcon: ({ color, size }) => <MapPin color={color} size={28} />,
        }}
      />

      {/* 5. PROFILE */}
      <Tab.Screen 
        name="Profile" 
        getComponent={() => require('../screens/ProfileScreen').default}
        options={{
          tabBarIcon: ({ color, size }) => <User color={color} size={28} />,
        }}
      />
    </Tab.Navigator>
  );
}
