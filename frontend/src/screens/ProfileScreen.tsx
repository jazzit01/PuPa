import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, ActivityIndicator, Image, Alert
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';

export default function ProfileScreen({ route }: any) {
  const { logout, userToken, userData } = useAuth();
  const navigation = useNavigation();
  
  // Params Logic
  const paramUserId = route.params?.userId;
  
  // 🟢 FORCE BOOLEAN: Ensure this is strictly true or false
  const isMyProfile = !paramUserId || (!!userData?.user_id && paramUserId == userData.user_id);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [isFollowing, setIsFollowing] = useState(false);

  // 1. Fetch Profile
  const fetchProfile = async () => {
    setLoading(true);
    try {
      const endpoint = isMyProfile ? `${API_URL}/users/me` : `${API_URL}/users/${paramUserId}`;
      const response = await axios.get(endpoint, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      
      setProfile(response.data);
      if (!isMyProfile) {
        setIsFollowing(response.data.is_following);
      }
    } catch (error: any) {
      console.log("Profile Error", error);
      if (error.response?.status === 401) logout();
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, [paramUserId]));

  // 2. Actions
  const handleFollow = async () => {
    setIsFollowing(!isFollowing); // Optimistic UI
    try {
      await axios.post(`${API_URL}/users/${profile.id}/follow`, {}, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
    } catch (e) { setIsFollowing(!isFollowing); }
  };

  const handleMessage = () => {
    // @ts-ignore
    navigation.navigate('Chat', { otherUserId: profile.id, otherUsername: profile.username });
  };

  const handleEditProfile = () => {
    // @ts-ignore
    navigation.navigate('EditProfile', { currentProfile: profile });
  };

  const handleDeletePost = async (postId: number) => {
    try {
      setProfile((prev: any) => ({ ...prev, posts: prev.posts.filter((p: any) => p.id !== postId) }));
      await axios.delete(`${API_URL}/posts/${postId}`, { headers: { Authorization: `Bearer ${userToken}` } });
    } catch (e) { fetchProfile(); }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>;
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.navBar}>
        {!isMyProfile ? (
            <TouchableOpacity onPress={() => navigation.goBack()}>
                <Ionicons name="arrow-back" size={24} color="#333" />
            </TouchableOpacity>
        ) : <View style={{width: 24}} />}
        
        <Text style={styles.navTitle}>@{profile?.username}</Text>
        
        <TouchableOpacity onPress={() => isMyProfile ? logout() : Alert.alert("Report", "Report this user?")}>
            <Ionicons name={isMyProfile ? "log-out-outline" : "ellipsis-horizontal"} size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        
        {/* PROFILE CARD */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {profile?.profile_image_url ? (
               <Image source={{ uri: `${API_URL}${profile.profile_image_url}` }} style={styles.realAvatar} />
            ) : (
               <View style={styles.placeholderAvatar}>
                   <Text style={styles.avatarText}>{profile?.username?.charAt(0).toUpperCase() || "U"}</Text>
               </View>
            )}
          </View>
          
          <Text style={styles.name}>{profile?.full_name}</Text>
          <Text style={styles.bio}>{profile?.bio || "No bio yet ✨"}</Text>
          
          {(profile?.college || profile?.partner_details) && (
              <View style={styles.tagsRow}>
                  {profile.college && <View style={styles.tag}><Text style={styles.tagText}>🎓 {profile.college}</Text></View>}
                  {profile.partner_details && <View style={styles.tag}><Text style={styles.tagText}>📚 {profile.partner_details}</Text></View>}
              </View>
          )}

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.posts || 0}</Text><Text style={styles.statLabel}>Posts</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.followers || 0}</Text><Text style={styles.statLabel}>Followers</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.following || 0}</Text><Text style={styles.statLabel}>Following</Text></View>
          </View>

          {/* ACTION BUTTONS */}
          <View style={styles.actionButtons}>
            {isMyProfile ? (
                <>
                    <TouchableOpacity style={styles.primaryBtn} onPress={handleEditProfile}>
                        <Text style={styles.primaryBtnText}>Edit Profile</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => Alert.alert("Share", "Link copied!")}>
                        <Text style={styles.secondaryBtnText}>Share Profile</Text>
                    </TouchableOpacity>
                </>
            ) : (
                <>
                    <TouchableOpacity style={[styles.primaryBtn, isFollowing && styles.followingBtn]} onPress={handleFollow}>
                        <Text style={[styles.primaryBtnText, isFollowing && styles.followingBtnText]}>{isFollowing ? "Following" : "Follow"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.secondaryBtn} onPress={handleMessage}>
                        <Text style={styles.secondaryBtnText}>Message</Text>
                    </TouchableOpacity>
                </>
            )}
          </View>
        </View>

        {/* POSTS FEED */}
        <View style={styles.feedContainer}>
          {profile?.posts?.length > 0 ? (
            profile.posts.map((post: any) => (
              <PostCard 
                key={post.id}
                id={post.id}
                username={profile.username}
                time={timeAgo(post.created_at)}
                ownerImage={profile.profile_image_url}
                content={post.content}
                likes={post.likes_count}
                comments={post.comments_count}
                shoutouts={post.shoutouts_count}
                isLiked={post.is_liked}
                hasImage={!!post.image_url}
                imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                hasLocation={!!post.location_lat}
                locationName={post.location_name}
                // 🟢 PASSING STRICT BOOLEAN
                isOwner={!!isMyProfile} 
                onDelete={() => handleDeletePost(post.id)}
                onPraise={() => {}} onComment={() => {}} onShoutout={() => {}} onShare={() => {}} onOptions={() => {}}
              />
            ))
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
  navTitle: { fontSize: 16, fontWeight: 'bold' },
  header: { alignItems: 'center', padding: 20 },
  avatarContainer: { marginBottom: 15 },
  realAvatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 1, borderColor: '#eee' },
  placeholderAvatar: { width: 90, height: 90, borderRadius: 45, backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 36, color: '#008080', fontWeight: 'bold' },
  name: { fontSize: 20, fontWeight: '800', color: '#333', marginBottom: 4 },
  bio: { fontSize: 14, color: '#444', textAlign: 'center', lineHeight: 20, maxWidth: '80%' },
  tagsRow: { flexDirection: 'row', marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' },
  tag: { backgroundColor: '#f5f5f5', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginHorizontal: 4, marginBottom: 4 },
  tagText: { fontSize: 12, color: '#666', fontWeight: '500' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginVertical: 20, paddingHorizontal: 20 },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#888' },
  actionButtons: { flexDirection: 'row', width: '100%', paddingHorizontal: 10 },
  primaryBtn: { flex: 1, backgroundColor: '#008080', paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginRight: 10 },
  primaryBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  secondaryBtn: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ccc', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  secondaryBtnText: { color: '#333', fontWeight: 'bold', fontSize: 14 },
  followingBtn: { backgroundColor: '#e0f2f1', borderWidth: 1, borderColor: '#008080' },
  followingBtnText: { color: '#008080' },
  feedContainer: { backgroundColor: '#fff', flex: 1 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 30 },
});