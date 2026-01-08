import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { Flame, GraduationCap, Hash, Zap } from 'lucide-react-native'; 
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

// --- THE HYPE DICTIONARY ---
const HYPE_PHRASES = {
  college: [
    "{name} is 🚀",
    "{name} woke up 😳",
    "Big W for {name} 🏆",
    "{name} taking over 😤",
    "Rep {name}? 👀"
  ],
  location: [
    "All at {name} ✨",
    "{name} is the MC 📍",
    "Meet at {name}? 🤝",
    "{name} popping 🔥",
    "Vibes at {name} 🌊"
  ],
  topic: [
    "{name} trending 📈",
    "Tea on {name} ☕",
    "Talk about {name} 🗣️",
    "{name} is wild 🤯",
    "Living for {name} 💅"
  ]
};

// New Prop: compact
export default function TrendingPill({ compact = false }: { compact?: boolean }) {
  const { userToken } = useAuth();
  const [trends, setTrends] = useState<any[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current; 
  
  // 1. Fetch & Transform Data
  useEffect(() => {
    const fetchTrends = async () => {
      try {
        const res = await axios.get(`${API_URL}/posts/trending`, {
            headers: { Authorization: `Bearer ${userToken}` }
        });

        const raw = res.data;
        const formattedData = [];

        if (raw.hotspot) formattedData.push({ type: 'location', name: raw.hotspot, count: 100 });
        if (raw.college) formattedData.push({ type: 'college', name: raw.college, count: 100 });
        if (raw.topics && Array.isArray(raw.topics)) {
            raw.topics.forEach((t: any) => formattedData.push({ type: 'topic', name: t.name, count: t.count }));
        }

        if (formattedData.length > 0) setTrends(formattedData);
      } catch (e) {
        console.log("Trending Error", e);
      }
    };
    fetchTrends();
  }, []);

  // 2. Animation Loop
  useEffect(() => {
    if (trends.length <= 1) return; 

    const interval = setInterval(() => {
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.ease
        }).start(() => {
            setCurrentIndex(prev => (prev + 1) % trends.length);
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
                easing: Easing.ease
            }).start();
        });
    }, 4000); 

    return () => clearInterval(interval);
  }, [trends]);

  const getDisplayContent = (item: any) => {
    if (!item) return { text: "Loading...", IconComponent: Zap };

    const type = item.type as keyof typeof HYPE_PHRASES;
    const templates = HYPE_PHRASES[type] || HYPE_PHRASES['topic'];
    const hash = item.name.length + (item.count || 0); 
    const template = templates[hash % templates.length];
    
    // Shorten text for header
    const text = template.replace("{name}", item.name.replace('#', ''));
    
    let IconComponent: any = Flame;
    if (type === 'college') IconComponent = GraduationCap;
    if (type === 'location') IconComponent = Flame;
    if (type === 'topic') IconComponent = Hash;

    return { text, IconComponent };
  };

  if (trends.length === 0) return null;

  const currentItem = trends[currentIndex];
  const { text, IconComponent } = getDisplayContent(currentItem);

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <Animated.View style={[styles.pill, compact && styles.compactPill, { opacity: fadeAnim }]}>
        <IconComponent 
          size={compact ? 20 : 16} 
          color="#008080" 
          style={{marginRight: 6}}
          strokeWidth={2.5}
        />
        <Text style={[styles.text, compact && styles.compactText]} numberOfLines={1}>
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
  compactContainer: {
    marginTop: 0,
    marginBottom: 0,
    flex: 1, // Take available space
    marginHorizontal: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 30,
    shadowColor: "#008080",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#E0F2F1'
  },
  compactPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    elevation: 0, // Flat look for header
    backgroundColor: '#F0FDFD', // Very light teal
    borderColor: '#B2DFDB',
  },
  text: {
    color: '#004D40',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  compactText: {
    fontSize: 13,
  }
});