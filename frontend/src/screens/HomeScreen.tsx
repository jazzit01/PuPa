import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, Alert, RefreshControl, ActivityIndicator, Share
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Heart, MessageCircle } from 'lucide-react-native'; 
import axios from 'axios';
import PostCard from '../components/PostCard';
import TrendingPill from '../components/TrendingPill'; 
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';
import { useUnread } from '../context/UnreadContext';

export default function HomeScreen() {
  const { userData, userToken } = useAuth();
  const navigation = useNavigation();
  
  // Get Badge Counts
  const { unreadChat, unreadNotif } = useUnread();

  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = useCallback(async () => {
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
  }, [userToken]);

  useFocusEffect(useCallback(() => { fetchPosts(); }, [fetchPosts]));

  const onRefresh = () => { setRefreshing(true); fetchPosts(); };

  // --- HANDLERS ---
  const handlePraise = async (postId: number) => {
    const targetPost = posts.find(p => p.id === postId);
    if (!targetPost) return;

    const wasLiked = !!targetPost.is_liked;
    const previousLikesCount = targetPost.likes_count;

    try {
      setPosts(currentPosts => 
        currentPosts.map(p => 
          p.id === postId ? { ...p, is_liked: !wasLiked, likes_count: wasLiked ? previousLikesCount - 1 : previousLikesCount + 1 } : p
        )
      );
      await axios.post(`${API_URL}/posts/${postId}/praise`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) {
      setPosts(currentPosts =>
        currentPosts.map(p =>
          p.id === postId ? { ...p, is_liked: wasLiked, likes_count: previousLikesCount } : p
        )
      );
      Alert.alert("Error", "Could not update praise.");
    }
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

  const handleSave = async (postId: number) => {
    // Optimistic Update
    setPosts(current => current.map(p => 
      p.id === postId ? { ...p, is_saved: !p.is_saved } : p
    ));

    try {
      await axios.post(`${API_URL}/posts/${postId}/save`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) {
      // Revert on failure
      setPosts(current => current.map(p => 
        p.id === postId ? { ...p, is_saved: !p.is_saved } : p
      ));
      Alert.alert("Error", "Could not save post.");
    }
  };

  const handleOptions = (post: any) => {
    const isOwner = userData?.username === post.owner.username;
    if (isOwner) {
      Alert.alert("Options", "", [
        { text: "Delete", style: "destructive", onPress: () => handleDelete(post.id) },
        { text: "Save", onPress: () => handleSave(post.id) },
        { text: "Cancel", style: "cancel" }
      ]);
    } else {
      Alert.alert("Options", "", [
        { text: "Report", onPress: () => Alert.alert("Reported") },
        { text: "Save", onPress: () => handleSave(post.id) },
        { text: "Cancel", style: "cancel" }
      ]);
    }
  };

  const handleShare = async (content: string) => {
    try { await Share.share({ message: `Check this out: ${content}` }); } catch (e) {}
  };

  const handleInboxPress = () => {
    // @ts-ignore
    navigation.navigate('Inbox');
  };

  const handleNotificationPress = () => {
    // @ts-ignore
    navigation.navigate('Notifications');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brandText}>PuPa</Text>
        <TrendingPill compact={true} />

        <View style={styles.headerIcons}>
          {/* ACTIVITY ICON (DOT BADGE) */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleNotificationPress}>
            <View>
              <Heart size={26} color="#333" strokeWidth={2} />
              {unreadNotif > 0 && <View style={styles.dotBadge} />}
            </View>
          </TouchableOpacity>
          
          {/* CHAT ICON (NUMBER BADGE) */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleInboxPress}>
            <View>
              <MessageCircle size={26} color="#333" strokeWidth={2} />
              {unreadChat > 0 && (
                <View style={styles.numberBadge}>
                  <Text style={styles.badgeText}>
                    {unreadChat > 99 ? '99+' : unreadChat}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>
      </View>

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
                isSaved={post.is_saved}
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
                onSave={() => handleSave(post.id)}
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
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 20, 
    paddingBottom: 15, 
    borderBottomWidth: 1, 
    borderBottomColor: '#f0f0f0' 
  },
  brandText: { fontSize: 24, fontWeight: '900', color: '#008080', letterSpacing: -1 },
  headerIcons: { flexDirection: 'row' },
  iconBtn: { marginLeft: 15 },
  feed: { flexGrow: 1, backgroundColor: '#f8f8f8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // [PuPa FIX] NEW BADGE STYLES
  dotBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF3B30',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  numberBadge: {
    position: 'absolute',
    top: -5,
    right: -6,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' }
});
