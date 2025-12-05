import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, ActivityIndicator, Modal, Alert 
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
  const [menuVisible, setMenuVisible] = useState(false); // <--- Controls 3-Dot Menu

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

  // ... (Keep handleDelete and handleOpenPost logic the same) ...
  const handleDelete = async (postId: number) => { /* ... same as before ... */ };
  const handleOpenPost = (post: any) => { /* ... same as before ... */ };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>;
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* 1. HEADER (Now with 3-Dots) */}
      <View style={styles.navBar}>
        <Text style={styles.navTitle}>@{profile?.username}</Text>
        <TouchableOpacity onPress={() => setMenuVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>
              {profile?.username?.charAt(0).toUpperCase() || "U"}
            </Text>
          </View>
          
          <Text style={styles.name}>{profile?.full_name}</Text>
          <Text style={styles.bio}>
            {profile?.college || profile?.partner_details || "No bio yet ✨"}
          </Text>

          {/* Stats Row (Now showing Real Data) */}
          <View style={styles.statsRow}>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.posts || 0}</Text><Text style={styles.statLabel}>Posts</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.followers || 0}</Text><Text style={styles.statLabel}>Followers</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{profile?.stats?.following || 0}</Text><Text style={styles.statLabel}>Following</Text></View>
          </View>

          <TouchableOpacity style={styles.editBtn}>
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* 2. MY POSTS (Now with Interactions showing) */}
        <View style={styles.feedContainer}>
          <Text style={styles.sectionTitle}>My Activity</Text>
          {profile?.posts?.length > 0 ? (
            profile.posts.map((post: any) => {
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
                  username={profile.username}
                  time={timeAgo(post.created_at)}
                  content={post.content}
                  originalPost={formattedOriginal}
                  
                  // PASSING REAL STATS NOW
                  likes={post.likes_count}
                  comments={post.comments_count}
                  shoutouts={post.shoutouts_count}
                  isLiked={post.is_liked}
                  
                  hasImage={!!post.image_url}
                  imageUrl={post.image_url ? `${API_URL}${post.image_url}` : undefined}
                  hasLocation={!!post.location_lat}
                  locationName={post.location_name}
                  
                  isOwner={true}
                  onDelete={() => handleDelete(post.id)}
                  onComment={() => handleOpenPost(post)} 
                  onPraise={() => {}}
                  onShoutout={() => {}}
                  onShare={() => {}}
                />
              );
            })
          ) : (
            <Text style={styles.emptyText}>No posts yet. Go create one! ➕</Text>
          )}
        </View>
      </ScrollView>

      {/* 3. SETTINGS MODAL (The 3-Dots Menu) */}
      <Modal visible={menuVisible} transparent={true} animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuContainer}>
            <TouchableOpacity style={styles.menuItem} onPress={() => Alert.alert("Settings", "Coming Sprint 5")}>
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
  // New Header Style
  navBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  navTitle: { fontSize: 18, fontWeight: 'bold' },
  
  header: { alignItems: 'center', padding: 20 },
  avatarContainer: { width: 90, height: 90, borderRadius: 45, backgroundColor: '#008080', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  avatarText: { fontSize: 36, color: '#fff', fontWeight: 'bold' },
  name: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  bio: { fontSize: 14, color: '#666', marginTop: 5, marginBottom: 20 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginBottom: 20 },
  stat: { alignItems: 'center', width: '30%' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#888' },
  editBtn: { borderWidth: 1, borderColor: '#ccc', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 20 },
  editBtnText: { fontWeight: '600', color: '#333' },
  feedContainer: { padding: 15, backgroundColor: '#f8f8f8' },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#333' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20, fontStyle: 'italic' },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'flex-end' },
  menuContainer: { backgroundColor: '#fff', width: 200, marginTop: 50, marginRight: 20, borderRadius: 10, padding: 5, elevation: 5 },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 15 },
  menuText: { marginLeft: 10, fontSize: 16, fontWeight: '500' },
});