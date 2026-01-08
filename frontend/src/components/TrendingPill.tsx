import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { API_URL } from '../config';

// --- THE HYPE DICTIONARY ---
const HYPE_PHRASES = {
  college: [
    "{name} is killing it! 🚀",
    "{name} students woke up 😳",
    "Big W for {name} today 🏆",
    "{name} is taking over 😤",
    "Anyone from {name}? 👀"
  ],
  location: [
    "Everyone's at {name} ✨",
    "{name} is the main character 📍",
    "Meet up at {name}? 🤝",
    "{name} is popping off 🔥",
    "Vibes at {name} are immaculate 🌊"
  ],
  topic: [
    "{name} is trending everywhere 📈",
    "Spilling tea on {name} ☕",
    "We need to talk about {name} 🗣️",
    "{name} got everyone talking 🤯",
    "Living for {name} rn 💅"
  ]
};

export default function TrendingPill() {
  const [trends, setTrends] = useState<any[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current; 
  
  // 1. Fetch Real Data
  useEffect(() => {
    const fetchTrends = async () => {
      try {
        const res = await axios.get(`${API_URL}/posts/trending`);
        if (res.data.length > 0) {
            setTrends(res.data);
        }
      } catch (e) {
        // Silent fail
      }
    };
    fetchTrends();
  }, []);

  // 2. Animation Loop (Cycle every 5 seconds)
  useEffect(() => {
    if (trends.length <= 1) return; 

    const interval = setInterval(() => {
        // Fade Out
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.ease
        }).start(() => {
            // Switch item
            setCurrentIndex(prev => (prev + 1) % trends.length);
            
            // Fade In
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
                easing: Easing.ease
            }).start();
        });
    }, 5000); 

    return () => clearInterval(interval);
  }, [trends]);

  // 3. Helper to generate the text
  const getDisplayContent = (item: any) => {
    if (!item) return { text: "Loading...", icon: "pulse" };

    // Pick a random phrase template based on type
    // We use the item.id (or index) to pick so it stays consistent for that item
    // (Prevents text from changing every time it loops back)
    const type = item.type as keyof typeof HYPE_PHRASES;
    const templates = HYPE_PHRASES[type] || HYPE_PHRASES['topic'];
    
    // Simple hash to pick a consistent template for this item name
    const hash = item.name.length + item.count; 
    const template = templates[hash % templates.length];
    
    const text = template.replace("{name}", item.name);
    
    let icon = "flame";
    if (type === 'college') icon = "school";
    if (type === 'location') icon = "location";
    if (type === 'topic') icon = "pricetag";

    return { text, icon };
  };

  if (trends.length === 0) return null;

  const currentItem = trends[currentIndex];
  const { text, icon } = getDisplayContent(currentItem);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.pill, { opacity: fadeAnim }]}>
        <Ionicons 
          name={icon as any} 
          size={16} 
          color="#008080" 
          style={{marginRight: 8}}
        />
        <Text style={styles.text}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginTop: 15,
    marginBottom: 5,
    zIndex: 10
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 30,
    // Soft Shadow for "Floating" effect
    shadowColor: "#008080",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#E0F2F1'
  },
  text: {
    color: '#333',
    fontSize: 13,
    fontWeight: '600', // Semi-bold for punchiness
    letterSpacing: 0.3
  }
});