import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, ActivityIndicator, Image, Modal 
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import PostCard from '../components/PostCard';
import { timeAgo } from '../utils/timeAgo';
import { API_URL } from '../config';

export default function ProfileScreen() {
  const { logout, userToken } = useAuth();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [menuVisible, setMenuVisible] = useState(false); 

  const fetchProfile = async () => {
    try {
      const response = await axios.get(`${API_URL}/users/me`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setProfile(response.data);
    } catch (error: any) {
      if (error.response && (error.response.status === 401 || error.response.status === 404)) {
          logout(); 
      }
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, []));

  const handleDelete = async (postId: number) => {
    try {
      setProfile((prev: any) => ({ ...prev, posts: prev.posts.filter((p: any) => p.id !== postId) }));
      await axios.delete(`${API_URL}/posts/${postId}`, { headers: { Authorization: `Bearer ${userToken}` } });
    } catch (e) { fetchProfile(); }
  };

  const handleOpenPost = (post: any) => {
    // @ts-ignore
    navigation.navigate('PostDetails', { 
      post: {
        ...post,
        username: profile.username,
        time: timeAgo(post.created_at),
        ownerImage: profile.profile_image_url, // Pass image to details
        hasImage: !!post.image_url,
        imageUrl: post.image_url ? `${API_URL}${post.image_url}` : undefined,
        hasLocation: !!post.location_lat,
        locationName: post.location_name,
        owner: { username: profile.username, profile_image_url: profile.profile_image_url } 
      }
    });
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <Text style={styles.navTitle}>@{profile?.username}</Text>
        <TouchableOpacity onPress={() => setMenuVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        
        {/* HEADER SECTION */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {profile?.profile_image_url ? (
               <Image source={{ uri: `${API_URL}${profile.profile_image_url}` }} style={styles.realAvatar} />
            ) : (
               <View style={[styles.realAvatar, {backgroundColor: '#e0f2f1', justifyContent: 'center', alignItems: 'center'}]}>
                  <Text style={styles.avatarText}>{profile?.username?.charAt(0).toUpperCase() || "U"}</Text>
               </View>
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

          <TouchableOpacity style={styles.editBtn} onPress={() => 
            // @ts-ignore
            navigation.navigate('EditProfile', { currentProfile: profile })
          }>
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* POSTS GRID / LIST */}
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
                  ownerImage={profile.profile_image_url} // <--- ADDED THIS (Fixes missing avatar)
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
                  
                  isOwner={true}
                  onDelete={() => handleDelete(post.id)}
                  onOptions={() => {}} // <--- FIXED: Added empty function to satisfy TypeScript
                  
                  onComment={() => handleOpenPost(post)}
                  onPraise={() => {}} 
                  onShoutout={() => {}} 
                  onShare={() => {}}
                />
              );
            })
          ) : (
            <Text style={styles.emptyText}>No posts yet.</Text>
          )}
        </View>
      </ScrollView>

      {/* MODAL MENU */}
      <Modal visible={menuVisible} transparent={true} animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuContainer}>
            <TouchableOpacity 
              style={styles.menuItem} 
              onPress={() => { 
                setMenuVisible(false);
                // @ts-ignore
                navigation.navigate('Settings'); 
              }}
            >
              <Ionicons name="settings-outline" size={20} color="#333" />
              <Text style={styles.menuText}>Settings</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuItem} onPress={logout}>
              <Ionicons name="log-out-outline" size={20} color="red" />
              <Text style={[styles.menuText, {color: 'red'}]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  navBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  navTitle: { fontSize: 18, fontWeight: 'bold' },
  header: { alignItems: 'center', padding: 20 },
  avatarContainer: { width: 90, height: 90, borderRadius: 45, marginBottom: 10, overflow: 'hidden' },
  avatarText: { fontSize: 36, color: '#008080', fontWeight: 'bold' },
  realAvatar: { width: '100%', height: '100%', borderRadius: 45 },
  name: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  bio: { fontSize: 14, color: '#666', marginTop: 5, marginBottom: 20, textAlign: 'center', paddingHorizontal: 20 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginBottom: 20 },
  stat: { alignItems: 'center', width: '30%' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#888' },
  editBtn: { borderWidth: 1, borderColor: '#ccc', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 20 },
  editBtnText: { fontWeight: '600', color: '#333' },
  feedContainer: { backgroundColor: '#f8f8f8' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'flex-end' },
  menuContainer: { backgroundColor: '#fff', width: 180, marginTop: 50, marginRight: 20, borderRadius: 10, padding: 5, elevation: 5 },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 15 },
  menuText: { marginLeft: 10, fontSize: 16, fontWeight: '500' },
});