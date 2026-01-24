import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, Image, TouchableOpacity, FlatList, 
  ActivityIndicator, SafeAreaView, Platform, Dimensions, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Grid, AlignLeft, Bookmark } from 'lucide-react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { useNavigation, useFocusEffect } from '@react-navigation/native';

const { width } = Dimensions.get('window');

export default function ProfileScreen({ route }: any) {
  const { userData, userToken, logout } = useAuth();
  const navigation = useNavigation();
  
  // Logic: If no userId passed, it's ME.
  const targetUserId = route?.params?.userId || userData?.user_id;
  const isMe = !route?.params?.userId || route?.params?.userId === userData?.user_id;

  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'grid' | 'text' | 'saved'>('grid');

  const fetchProfile = async () => {
    try {
      // 1. Get Profile Info (Stats, Bio, etc.)
      const userRes = await axios.get(`${API_URL}/users/${targetUserId}`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setProfile(userRes.data);

      // 2. Get All Posts (Filter for this user)
      // Note: Ideally backend should have /users/{id}/posts, but this works for now
      const feedRes = await axios.get(`${API_URL}/posts/feed`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      const userPosts = feedRes.data.filter((p: any) => p.owner.id.toString() === targetUserId.toString());
      setPosts(userPosts);

    } catch (e) {
      console.log("Profile Error", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, [targetUserId]));
  const onRefresh = () => { setRefreshing(true); fetchProfile(); };

  // DATA SEGMENTATION
  const imagePosts = posts.filter(p => p.image_url);
  const textPosts = posts.filter(p => !p.image_url);
  const savedPosts: any[] = []; // Future feature

  const getActiveData = () => {
    if (activeTab === 'grid') return imagePosts;
    if (activeTab === 'text') return textPosts;
    return savedPosts;
  };

  // HEADER COMPONENT
  const ListHeader = () => (
    <View style={styles.headerContainer}>
      
      {/* 1. Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.username}>@{profile?.username || 'Loading...'}</Text>
        {isMe ? (
           <TouchableOpacity onPress={logout}><Ionicons name="log-out-outline" size={26} color="#000" /></TouchableOpacity>
        ) : (
           <TouchableOpacity><Ionicons name="ellipsis-horizontal" size={26} color="#000" /></TouchableOpacity>
        )}
      </View>

      {/* 2. Avatar & Stats Row */}
      <View style={styles.profileRow}>
        <Image 
          source={{ uri: profile?.profile_image_url ? `${API_URL}${profile.profile_image_url}` : 'https://via.placeholder.com/80' }} 
          style={styles.avatar} 
        />
        
        {/* [PuPa FIX] Real Stats from Backend */}
        <View style={styles.statsContainer}>
            <View style={styles.statBox}>
                <Text style={styles.statNum}>{profile?.stats?.posts || 0}</Text>
                <Text style={styles.statLabel}>Posts</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={styles.statNum}>{profile?.stats?.followers || 0}</Text>
                <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={styles.statNum}>{profile?.stats?.following || 0}</Text>
                <Text style={styles.statLabel}>Following</Text>
            </View>
        </View>
      </View>

      {/* 3. Bio Section */}
      <View style={styles.bioContainer}>
        <Text style={styles.fullName}>{profile?.full_name}</Text>
        <Text style={styles.bioText}>{profile?.bio || "Just vibing on PuPa 🎓"}</Text>
        {profile?.college_name && (
            <Text style={styles.collegeText}>🏫 {profile.college_name}</Text>
        )}
      </View>

      {/* 4. Action Buttons */}
      <View style={styles.actionRow}>
        {isMe ? (
            <TouchableOpacity 
                style={styles.editBtn} 
                // [CRASH WARNING] If this crashes, 'EditProfile' is missing in App.tsx
                // @ts-ignore
                onPress={() => navigation.navigate('EditProfile', { existingProfile: profile })}
            >
                <Text style={styles.editBtnText}>Edit Profile</Text>
            </TouchableOpacity>
        ) : (
            <>
                {/* We use UserProfileScreen for others, so this is just a fallback UI */}
                <TouchableOpacity style={[styles.editBtn, styles.primaryBtn]}>
                    <Text style={styles.primaryBtnText}>Follow</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                    style={[styles.editBtn, {flex: 1, marginLeft: 8}]}
                    // @ts-ignore
                    onPress={() => navigation.navigate('Chat', { otherUserId: profile.id, otherUsername: profile.username })}
                >
                    <Text style={styles.editBtnText}>Message</Text>
                </TouchableOpacity>
            </>
        )}
      </View>

      {/* 5. TABS */}
      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabItem, activeTab === 'grid' && styles.activeTab]} onPress={() => setActiveTab('grid')}>
            <Grid size={24} color={activeTab === 'grid' ? '#000' : '#ccc'} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, activeTab === 'text' && styles.activeTab]} onPress={() => setActiveTab('text')}>
            <AlignLeft size={24} color={activeTab === 'text' ? '#000' : '#ccc'} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, activeTab === 'saved' && styles.activeTab]} onPress={() => setActiveTab('saved')}>
            <Bookmark size={24} color={activeTab === 'saved' ? '#000' : '#ccc'} />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: any }) => {
    if (activeTab === 'grid') {
        return (
            <TouchableOpacity 
              style={styles.gridItem}
              // @ts-ignore
              onPress={() => navigation.navigate('PostDetails', { post: item })}
            >
              <Image source={{ uri: `${API_URL}${item.image_url}` }} style={styles.gridImage} />
            </TouchableOpacity>
        );
    } else {
        return (
            <TouchableOpacity 
              style={styles.textCard}
              // @ts-ignore
              onPress={() => navigation.navigate('PostDetails', { post: item })}
            >
              <Text style={styles.textContent} numberOfLines={3}>{item.content}</Text>
              <Text style={styles.textDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
            </TouchableOpacity>
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#008080" /></View>
      ) : (
        <FlatList
          data={getActiveData()}
          keyExtractor={(item) => item.id.toString()}
          numColumns={activeTab === 'grid' ? 3 : 1}
          key={activeTab} 
          renderItem={renderItem}
          ListHeaderComponent={ListHeader}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.empty}>
                <Text style={{color:'#ccc'}}>No posts here yet.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 35 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  headerContainer: { paddingHorizontal: 20, paddingTop: 10, backgroundColor: '#fff' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  username: { fontSize: 22, fontWeight: '800', color: '#000' },
  
  // FLEX LAYOUT
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  avatar: { width: 86, height: 86, borderRadius: 43 },
  statsContainer: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', marginLeft: 20 },
  statBox: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: 'bold', color: '#000' },
  statLabel: { fontSize: 13, color: '#666' },
  
  bioContainer: { marginBottom: 20 },
  fullName: { fontWeight: 'bold', fontSize: 16, marginBottom: 4 },
  bioText: { color: '#333', fontSize: 14, lineHeight: 20 },
  collegeText: { color: '#008080', fontSize: 13, marginTop: 4, fontWeight: '500' },
  
  actionRow: { flexDirection: 'row', marginBottom: 20 },
  editBtn: { flex: 1, backgroundColor: '#f0f0f0', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  editBtnText: { fontWeight: '600', color: '#000', fontSize: 14 },
  primaryBtn: { backgroundColor: '#008080', flex: 1, marginRight: 8 },
  primaryBtnText: { fontWeight: '600', color: '#fff', fontSize: 14 },
  
  tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#eee' },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  activeTab: { borderBottomWidth: 2, borderBottomColor: '#000' },
  
  gridItem: { width: width / 3, height: width / 3, borderColor: '#fff', borderWidth: 1 },
  gridImage: { width: '100%', height: '100%' },
  
  textCard: { padding: 20, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  textContent: { fontSize: 16, marginBottom: 8, lineHeight: 22 },
  textDate: { fontSize: 12, color: '#999' },
  
  empty: { padding: 50, alignItems: 'center' }
});