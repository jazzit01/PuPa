import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, Alert, RefreshControl, ActivityIndicator, Share
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import PostCard from '../components/PostCard';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import TrendingPill from '../components/TrendingPill';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function HomeScreen() {
  const { userData, userToken } = useAuth();
  const navigation = useNavigation();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = async () => {
    try {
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

  useEffect(() => { fetchPosts(); }, []);
  useFocusEffect(useCallback(() => { fetchPosts(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  // --- ACTIONS ---
  const handlePraise = async (postId: number) => {
    try {
      setPosts(currentPosts => 
        currentPosts.map(p => 
          p.id === postId ? { ...p, is_liked: !p.is_liked, likes_count: p.is_liked ? p.likes_count - 1 : p.likes_count + 1 } : p
        )
      );
      await axios.post(`${API_URL}/posts/${postId}/praise`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) { console.log(e); }
  };

  const handleShoutout = async (postId: number) => {
    Alert.alert("Shoutout 📢", "Repost this to your profile?", [
      { text: "Cancel", style: "cancel" },
      { 
        text: "Yes, Shoutout!", 
        onPress: async () => {
          try {
            await axios.post(`${API_URL}/posts/${postId}/shoutout`, {}, {
              headers: { Authorization: `Bearer ${userToken}` }
            });
            onRefresh();
          } catch (e) { Alert.alert("Error", "Failed to shoutout"); }
        } 
      }
    ]);
  };

  const handleShare = async (content: string) => {
    try { await Share.share({ message: `Check out this vibe on PuPa: ${content}` }); } 
    catch (e) { console.log(e); }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning,";
    if (hour < 16) return "Good Afternoon,";
    return "Good Evening,";
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{getGreeting()}</Text>
          <Text style={styles.username}>@{userData?.username || "Guest"}</Text>
        </View>
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconBtn}><Ionicons name="heart-outline" size={26} color="#333" /></TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}><Ionicons name="chatbubble-ellipses-outline" size={26} color="#333" /></TouchableOpacity>
        </View>
      </View>

      {/* 2. TRENDING PILL (New) */}
      <TrendingPill />

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <ScrollView contentContainerStyle={styles.feed} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {posts.map((post) => {
            
            // --- DATA PREP FOR ORIGINAL POST (SHOUTOUT) ---
            let formattedOriginal = null;
            if (post.original_post) {
                formattedOriginal = {
                    ...post.original_post,
                    // If the original has an image, attach the full URL so <Image> can read it
                    full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null
                };
            }

            return (
              <PostCard 
                key={post.id}
                id={post.id}
                username={post.owner.username}
                time={timeAgo(post.created_at)}
                content={post.content}
                
                // Pass prepared original post
                originalPost={formattedOriginal}
                
                likes={post.likes_count}
                comments={post.comments_count}
                shoutouts={post.shoutouts_count}
                isLiked={post.is_liked}
                
                hasImage={!!post.image_url}
                imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                
                hasLocation={!!post.location_lat} 
                locationName={post.location_name}
                
                onPraise={() => handlePraise(post.id)}
                // @ts-ignore
                onComment={() => navigation.navigate('PostDetails', { post })}
                onShoutout={() => handleShoutout(post.id)}
                onShare={() => handleShare(post.content || "Check this out!")}
              />
            );
          })}
          <View style={{height: 100}} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  greeting: { fontSize: 14, color: '#666' },
  username: { fontSize: 20, fontWeight: 'bold', color: '#008080' },
  headerIcons: { flexDirection: 'row' },
  iconBtn: { marginLeft: 20 },
  feed: { flexGrow: 1, backgroundColor: '#f8f8f8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});