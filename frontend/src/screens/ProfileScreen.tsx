import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, 
  ScrollView, Platform, ActivityIndicator, FlatList 
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import PostCard from '../components/PostCard';

// ⚠️ REPLACE WITH YOUR LAPTOP IP
const API_URL = 'http://10.67.94.150:8000'; 

export default function ProfileScreen() {
  const { logout, userToken } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);

  // FETCH PROFILE DATA
  const fetchProfile = async () => {
    try {
      const response = await axios.get(`${API_URL}/users/me`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setProfile(response.data);
    } catch (error) {
      console.log("Error fetching profile:", error);
    } finally {
      setLoading(false);
    }
  };

  // Reload when opening the tab
  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#008080" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        
        {/* 1. HEADER */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>
              {profile?.username?.charAt(0).toUpperCase() || "U"}
            </Text>
          </View>
          
          <Text style={styles.name}>@{profile?.username}</Text>
          
          {/* Show College or Business Name */}
          <Text style={styles.bio}>
            {profile?.college || profile?.partner_details || "No bio yet ✨"}
          </Text>

          {/* Stats Row */}
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>{profile?.stats?.posts || 0}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.editBtn}>
            <Text style={styles.editBtnText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* 2. MY POSTS */}
        <View style={styles.feedContainer}>
          <Text style={styles.sectionTitle}>My Activity</Text>
          {profile?.posts?.length > 0 ? (
            profile.posts.map((post: any) => (
              <PostCard 
                key={post.id}
                username={profile.username}
                time={new Date(post.created_at).toLocaleDateString()}
                content={post.content}
                likes={0}
                comments={0}
                hasImage={!!post.image_url}
              />
            ))
          ) : (
            <Text style={styles.emptyText}>No posts yet. Go create one! ➕</Text>
          )}
        </View>

        {/* 3. MENU */}
        <View style={styles.menu}>
          <TouchableOpacity style={[styles.menuItem, { borderTopWidth: 1, borderTopColor: '#f0f0f0' }]} onPress={logout}>
            <Ionicons name="log-out-outline" size={24} color="red" />
            <Text style={[styles.menuText, { color: 'red' }]}>Log Out</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 40 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  header: { alignItems: 'center', padding: 20 },
  avatarContainer: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: '#008080',
    justifyContent: 'center', alignItems: 'center', marginBottom: 10
  },
  avatarText: { fontSize: 36, color: '#fff', fontWeight: 'bold' },
  name: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  bio: { fontSize: 14, color: '#666', marginTop: 5, marginBottom: 20 },
  
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginBottom: 20 },
  stat: { alignItems: 'center', width: '30%' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#888' },

  editBtn: { borderWidth: 1, borderColor: '#ccc', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 20 },
  editBtnText: { fontWeight: '600', color: '#333' },

  feedContainer: { padding: 15 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#333' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 20, fontStyle: 'italic' },

  menu: { paddingHorizontal: 20, paddingBottom: 20 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15 },
  menuText: { marginLeft: 15, fontSize: 16, fontWeight: '500', color: '#333' },
});