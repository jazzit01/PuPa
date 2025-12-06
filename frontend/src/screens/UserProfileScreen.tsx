import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, ActivityIndicator, Alert, Share, Image 
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';

export default function UserProfileScreen({ route, navigation }: any) {
  const { userId } = route.params;
  const { userToken, userData: myData } = useAuth();
  
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  const fetchProfile = async () => {
    try {
      const response = await axios.get(`${API_URL}/users/${userId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setProfile(response.data);
      setIsFollowing(response.data.is_following);
    } catch (error) {
      Alert.alert("Error", "Could not load profile.");
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProfile(); }, [userId]);

  // --- FIXED FOLLOW LOGIC ---
  const handleFollowToggle = async () => {
    // 1. Optimistic UI Update
    const newStatus = !isFollowing;
    setIsFollowing(newStatus);
    
    // Update Stats instantly
    setProfile((prev: any) => ({
      ...prev,
      stats: {
        ...prev.stats,
        followers: newStatus ? prev.stats.followers + 1 : prev.stats.followers - 1
      }
    }));

    try {
      await axios.post(`${API_URL}/users/${userId}/follow`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (error) {
      // Revert if API fails
      setIsFollowing(!newStatus);
      setProfile((prev: any) => ({
        ...prev,
        stats: {
          ...prev.stats,
          followers: !newStatus ? prev.stats.followers + 1 : prev.stats.followers - 1
        }
      }));
    }
  };

  const handleMessage = () => {
    navigation.navigate('Chat', { otherUserId: profile.id, otherUsername: profile.username });
  };

  // Interaction handlers (Same as before)
  const handlePraise = async (postId: number) => { /* ... same ... */ };
  const handleShoutout = async (postId: number) => { /* ... same ... */ };
  const handleShare = async (content: string) => { try { await Share.share({ message: content }); } catch (e) {} };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>@{profile?.username}</Text>
        {myData?.user_id !== profile?.id && (
            <TouchableOpacity onPress={handleMessage}>
                <Ionicons name="paper-plane-outline" size={24} color="#008080" />
            </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {profile?.profile_image_url ? (
               <Image source={{ uri: `${API_URL}${profile.profile_image_url}` }} style={styles.realAvatar} />
            ) : (
               <Text style={styles.avatarText}>{profile?.username?.charAt(0).toUpperCase() || "U"}</Text>
            )}
          </View>
          
          <Text style={styles.name}>{profile?.full_name}</Text>
          <Text style={styles.bio}>
            {profile?.bio || profile?.college || profile?.partner_details || "No bio yet ✨"}
          </Text>

          <View style={styles.statsRow}>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.posts || 0}</Text><Text style={styles.statLabel}>Posts</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.followers || 0}</Text><Text style={styles.statLabel}>Followers</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.following || 0}</Text><Text style={styles.statLabel}>Following</Text></View>
          </View>

          {myData?.user_id !== profile?.id && (
            <TouchableOpacity 
              style={[styles.followBtn, isFollowing && styles.followingBtn]} 
              onPress={handleFollowToggle}
            >
              <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
                {isFollowing ? "Following" : "Follow"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.feedContainer}>
          {profile?.posts?.length > 0 ? (
            profile.posts.map((post: any) => {
              let formattedOriginal = null;
              if (post.original_post) {
                  formattedOriginal = { ...post.original_post, full_image_url: post.original_post.image_url ? `${API_URL}${post.original_post.image_url}` : null };
              }
              return (
                <PostCard 
                  key={post.id}
                  id={post.id}
                  username={profile.username}
                  time={timeAgo(post.created_at)}
                  content={post.content}
                  originalPost={formattedOriginal}
                  likes={post.likes_count || 0}
                  comments={post.comments_count || 0}
                  shoutouts={post.shoutouts_count || 0}
                  isLiked={post.is_liked}
                  hasImage={!!post.image_url}
                  imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                  hasLocation={!!post.location_lat}
                  locationName={post.location_name}
                  
                  onPraise={() => handlePraise(post.id)}
                  onComment={() => {}}
                  onShoutout={() => handleShoutout(post.id)}
                  onShare={() => handleShare(post.content)}
                  onOptions={() => {}} 
                />
              );
            })
          ) : (
            <Text style={styles.emptyText}>No posts yet.</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  navBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  navTitle: { fontSize: 18, fontWeight: 'bold' },
  header: { alignItems: 'center', padding: 20 },
  avatarContainer: { width: 90, height: 90, borderRadius: 45, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center', marginBottom: 10, overflow: 'hidden' },
  avatarText: { fontSize: 36, color: '#008080', fontWeight: 'bold' },
  realAvatar: { width: '100%', height: '100%' },
  name: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  bio: { fontSize: 14, color: '#666', marginTop: 5, marginBottom: 20, textAlign: 'center', paddingHorizontal: 20 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginBottom: 20 },
  stat: { alignItems: 'center', width: '30%' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#888' },
  followBtn: { backgroundColor: '#008080', paddingVertical: 10, paddingHorizontal: 40, borderRadius: 20 },
  followBtnText: { color: '#fff', fontWeight: 'bold' },
  followingBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ccc' },
  followingBtnText: { color: '#333' },
  feedContainer: { backgroundColor: '#f8f8f8' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20 },
});