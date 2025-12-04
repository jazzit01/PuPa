import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function TrendingPill() {
  const [showHotspot, setShowHotspot] = useState(false);
  const fadeAnim = useState(new Animated.Value(1))[0]; // For smooth transition

  // ROTATION LOGIC: Switch every 5 seconds (fast for demo, 60s in real life)
  useEffect(() => {
    const interval = setInterval(() => {
      // 1. Fade Out
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(() => {
        // 2. Switch Text
        setShowHotspot(prev => !prev);
        // 3. Fade In
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }).start();
      });
    }, 5000); // 5 seconds

    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.pill, { opacity: fadeAnim, backgroundColor: showHotspot ? '#e0f2f1' : '#fff3e0' }]}>
        <Ionicons 
          name={showHotspot ? "location" : "flame"} 
          size={16} 
          color={showHotspot ? "#008080" : "#ff6f00"} 
        />
        <Text style={[styles.text, { color: showHotspot ? "#008080" : "#ff6f00" }]}>
          {showHotspot ? "Hotspot: Phoenix Mall" : "Trending: MIT Pune"}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    // Slight shadow for depth
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  text: {
    marginLeft: 5,
    fontWeight: 'bold',
    fontSize: 12,
  }
});