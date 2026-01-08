import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, Alert, RefreshControl, ActivityIndicator, Share
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Heart, MessageCircle } from 'lucide-react-native'; // <--- NEW ICONS
import axios from 'axios';
import PostCard from '../components/PostCard';
import TrendingPill from '../components/TrendingPill';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';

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
      console.log("Error fetching feed");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchPosts(); }, []);
  useFocusEffect(useCallback(() => { fetchPosts(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  // ACTIONS
  const handlePraise = async (postId: number) => {
    try {
      // Optimistic Update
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
    Alert.alert("Shoutout", "Repost this?", [
      { text: "Cancel", style: "cancel" },
      { 
        text: "Yes", onPress: async () => {
          try {
            await axios.post(`${API_URL}/posts/${postId}/shoutout`, {}, {
              headers: { Authorization: `Bearer ${userToken}` }
            });
            onRefresh();
          } catch (e) { Alert.alert("Error", "Failed"); }
        } 
      }
    ]);
  };

  const handleDelete = async (postId: number) => {
    try {
      setPosts(prev => prev.filter(p => p.id !== postId));
      await axios.delete(`${API_URL}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) { onRefresh(); }
  };

  const handleOptions = (post: any) => {
    const isOwner = userData?.username === post.owner.username;
    if (isOwner) {
      Alert.alert("Options", "", [{ text: "Delete", style: "destructive", onPress: () => handleDelete(post.id) }, { text: "Cancel", style: "cancel" }]);
    } else {
      Alert.alert("Options", "", [{ text: "Report", onPress: () => Alert.alert("Reported") }, { text: "Cancel", style: "cancel" }]);
    }
  };

  const handleShare = async (content: string) => {
    try { await Share.share({ message: `Check this out: ${content}` }); } catch (e) {}
  };

  // --- NAVIGATION HANDLERS ---
  const handleInboxPress = () => {
    // @ts-ignore
    navigation.navigate('Inbox');
  };

  const handleNotificationPress = () => {
    // @ts-ignore
    navigation.navigate('Notifications');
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
          {/* NOTIFICATION BUTTON */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleNotificationPress}>
            <Heart size={28} color="#333" strokeWidth={2} />
          </TouchableOpacity>
          
          {/* INBOX BUTTON */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleInboxPress}>
            <MessageCircle size={28} color="#333" strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      <TrendingPill />

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <ScrollView contentContainerStyle={styles.feed} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          {posts.map((post) => {
            let formattedOriginal = null;
            if (post.original_post) {
                formattedOriginal = {
                    ...post.original_post,
                    full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null
                };
            }
            return (
              <PostCard 
                key={post.id}
                id={post.id}
                username={post.owner.username}
                time={timeAgo(post.created_at)}
                ownerImage={post.owner.profile_image_url}
                content={post.content}
                originalPost={formattedOriginal}
                likes={post.likes_count}
                comments={post.comments_count}
                shoutouts={post.shoutouts_count}
                isLiked={post.is_liked}
                hasImage={!!post.image_url}
                imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                hasLocation={!!post.location_lat} 
                locationName={post.location_name}

                onUserPress={() => {
                    // @ts-ignore
                    navigation.navigate('UserProfile', { userId: post.owner.id })
                }}
                
                onOptions={() => handleOptions(post)}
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