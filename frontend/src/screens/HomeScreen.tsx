import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ScrollView, Platform, Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import PostCard from '../components/PostCard'; // <--- Import Component

export default function HomeScreen() {
  const { userData } = useAuth(); // We don't need logout here anymore

  // --- ADJUSTED GREETING LOGIC (Indian Context) ---
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning,";
    if (hour < 16) return "Good Afternoon,"; // Up to 4 PM
    return "Good Evening,"; // After 4 PM
  };

  const handleInboxPress = () => {
    Alert.alert("Inbox", "Direct Messages (DMs) coming in Sprint 4! 💬");
  };

  /* DUMMY DATA */
  const DUMMY_POSTS = [
      { 
        id: 1, 
        user: 'campus_cafe', 
        time: '2h ago', 
        text: 'Free chai for everyone who finishes their assignment! ☕ #LateNightGrind', 
        likes: 45, 
        comments: 12,
        hasImage: true // This one has a photo
      },
      { 
        id: 2, 
        user: 'rohan_dev', 
        time: '4h ago', 
        text: 'Just pushed my first code to GitHub. Feeling like a hacker. 💻😎 Does anyone know how to fix a merge conflict?', 
        likes: 120, 
        comments: 34,
        hasImage: false // This is a TEXT ONLY post
      },
      { 
        id: 3, 
        user: 'mit_confessions', 
        time: '5h ago', 
        text: 'Who else thinks the canteen samosa price hike is a conspiracy? 🤔', 
        likes: 890, 
        comments: 200,
        hasImage: false // Text Only
      },
    ];

  return (
    <SafeAreaView style={styles.container}>
      
      {/* 1. TOP HEADER */}
      <View style={styles.header}>
        {/* LEFT: Greeting */}
        <View>
          <Text style={styles.greeting}>{getGreeting()}</Text>
          <Text style={styles.username}>@{userData?.username || "Guest"}</Text>
        </View>
        
        {/* RIGHT: Actions (Notifications & Inbox) */}
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconBtn}>
            <Ionicons name="heart-outline" size={26} color="#333" />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={handleInboxPress} style={styles.iconBtn}>
            <Ionicons name="chatbubble-ellipses-outline" size={26} color="#333" />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. THE FEED */}
      <ScrollView contentContainerStyle={styles.feed}>
        {DUMMY_POSTS.map((post) => (
      <PostCard 
        key={post.id}
        username={post.user}
        time={post.time}
        content={post.text}
        likes={post.likes}
        comments={post.comments}
        hasImage={post.hasImage}/>
        ))}
      </ScrollView>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? 40 : 0, 
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  greeting: {
    fontSize: 14,
    color: '#666',
  },
  username: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#008080',
  },
  headerIcons: {
    flexDirection: 'row',
  },
  iconBtn: {
    marginLeft: 20, // More space between icons
  },
  feed: {
    flexGrow: 1,
    backgroundColor: '#f8f8f8', // Light gray background to separate cards
  },
  emptyState: {
    alignItems: 'center',
    opacity: 0.7,
  },
  emptyText: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  emptySubText: {
    marginTop: 5,
    fontSize: 14,
    color: '#888',
  },
});