import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, Alert, RefreshControl, ActivityIndicator 
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import PostCard from '../components/PostCard';
import { useFocusEffect } from '@react-navigation/native'; // Refreshes when you switch tabs

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function HomeScreen() {
  const { userData, userToken } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // --- 1. FETCH POSTS FUNCTION ---
  const fetchPosts = async () => {
    try {
      // We pass the token (optional for viewing, but good practice)
      const response = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setPosts(response.data);
    } catch (error) {
      console.log("Error fetching feed:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // --- 2. LOAD ON START & TAB SWITCH ---
  useEffect(() => {
    fetchPosts();
  }, []);

  // Reloads when you switch back to this tab (e.g. after posting)
  useFocusEffect(
    useCallback(() => {
      fetchPosts();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchPosts();
  };

  // --- GREETING LOGIC ---
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning,";
    if (hour < 16) return "Good Afternoon,";
    return "Good Evening,";
  };

  const handleInboxPress = () => {
    Alert.alert("Inbox", "DMs coming soon! 💬");
  };

  return (
    <SafeAreaView style={styles.container}>
      
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{getGreeting()}</Text>
          <Text style={styles.username}>@{userData?.username || "Guest"}</Text>
        </View>
        
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconBtn}>
            <Ionicons name="heart-outline" size={26} color="#333" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleInboxPress} style={styles.iconBtn}>
            <Ionicons name="chatbubble-ellipses-outline" size={26} color="#333" />
          </TouchableOpacity>
        </View>
      </View>

      {/* FEED LIST */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#008080" />
        </View>
      ) : (
        <ScrollView 
          contentContainerStyle={styles.feed}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {posts.length > 0 ? (
            posts.map((post) => (
              <PostCard 
                key={post.id}
                username={post.owner.username} // Get username from nested owner object
                time={new Date(post.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                content={post.content}
                likes={0} // Placeholder for now
                comments={0} // Placeholder
                hasImage={!!post.image_url}
              />
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="layers-outline" size={50} color="#ccc" />
              <Text style={styles.emptyText}>It's quiet here.</Text>
              <Text style={styles.emptySubText}>Be the first to create a vibe!</Text>
            </View>
          )}
          
          <View style={{height: 100}} />
        </ScrollView>
      )}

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
  greeting: { fontSize: 14, color: '#666' },
  username: { fontSize: 20, fontWeight: 'bold', color: '#008080' },
  headerIcons: { flexDirection: 'row' },
  iconBtn: { marginLeft: 20 },
  
  feed: { flexGrow: 1, backgroundColor: '#f8f8f8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  emptyState: { alignItems: 'center', marginTop: 100, opacity: 0.7 },
  emptyText: { marginTop: 10, fontSize: 18, fontWeight: 'bold', color: '#333' },
  emptySubText: { marginTop: 5, fontSize: 14, color: '#888' },
});