import React, { useState, useCallback, useEffect } from 'react';
import { 
  StyleSheet, Text, View, Image, TouchableOpacity, FlatList, 
  ActivityIndicator, SafeAreaView, Platform, Dimensions, RefreshControl,
  Modal, TouchableWithoutFeedback, Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Grid, AlignLeft, Bookmark, BadgeCheck, GraduationCap, Sparkles } from 'lucide-react-native';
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
  const isMe = !route?.params?.userId || route?.params?.userId?.toString() === userData?.user_id?.toString();

  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'grid' | 'text' | 'saved'>('grid');
  const [menuVisible, setMenuVisible] = useState(false);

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

  const fetchSavedPosts = async () => {
    try {
      const res = await axios.get(`${API_URL}/posts/saved`, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      setSavedPosts(res.data);
    } catch (e) {
      console.log("Error fetching saved posts", e);
    }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, [targetUserId]));
  
  // Fetch saved posts when tab changes to 'saved'
  useEffect(() => { if (activeTab === 'saved') fetchSavedPosts(); }, [activeTab]);

  const onRefresh = () => { setRefreshing(true); fetchProfile(); };

  // DATA SEGMENTATION
  const imagePosts = posts.filter(p => p.image_url);
  const textPosts = posts.filter(p => !p.image_url);

  const getActiveData = () => {
    if (activeTab === 'grid') return imagePosts;
    if (activeTab === 'text') return textPosts;
    return savedPosts;
  };

  const handleLogout = () => {
    setMenuVisible(false);
    Alert.alert("Log Out", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log Out", style: "destructive", onPress: logout }
    ]);
  };

  const handleFollow = async () => {
    if (!profile || !userData) return;
    
    const isFollowing = profile.is_following;
    
    // Optimistic Update
    setProfile((prev: any) => ({
      ...prev,
      is_following: !isFollowing,
      stats: prev.stats ? {
        ...prev.stats,
        followers: isFollowing ? (prev.stats.followers - 1) : (prev.stats.followers + 1)
      } : prev.stats
    }));

    try {
      const config = { headers: { Authorization: `Bearer ${userToken}` } };
      
      // Backend handles toggle logic on POST (Follow <-> Unfollow)
      await axios.post(`${API_URL}/users/${targetUserId}/follow`, {}, config);
    } catch (error) {
      console.error("Follow action failed", error);
      // Revert on failure
      setProfile((prev: any) => ({ ...prev, is_following: isFollowing, stats: prev.stats ? { 
        ...prev.stats, 
        followers: isFollowing ? (prev.stats.followers + 1) : (prev.stats.followers - 1) 
      } : prev.stats 
      }));
      Alert.alert("Error", "Failed to update follow status.");
    }
  };

  const menuOptions = [
    { 
      label: 'Privacy Controls', 
      icon: 'shield-checkmark-outline', 
      action: async () => { 
        setMenuVisible(false); 
        Alert.alert("Coming Soon", "Advanced privacy controls will land in a later update.");
      } 
    },
    { label: 'Settings', icon: 'settings-outline', action: () => { 
      setMenuVisible(false); 
      // @ts-ignore
      navigation.navigate('Settings'); 
    } },
    { label: 'Saved', icon: 'bookmark-outline', action: () => { setMenuVisible(false); setActiveTab('saved'); } },
    { label: 'Log Out', icon: 'log-out-outline', action: handleLogout, isDestructive: true },
  ];

  // HEADER COMPONENT
  const ListHeader = () => (
    <View style={styles.headerContainer}>
      
      {/* 1. Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.username}>@{profile?.username || 'Loading...'}</Text>
        {isMe ? (
           <TouchableOpacity onPress={() => setMenuVisible(true)}><Ionicons name="ellipsis-vertical" size={26} color="#000" /></TouchableOpacity>
        ) : (
           <TouchableOpacity><Ionicons name="ellipsis-vertical" size={26} color="#000" /></TouchableOpacity>
        )}
      </View>

      {/* 2. Avatar & Stats Row */}
      <View style={styles.profileHeroCard}>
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
              <TouchableOpacity 
                  style={styles.statBox}
                  // @ts-ignore
                  onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'followers' })}
              >
                  <Text style={styles.statNum}>{profile?.stats?.followers || 0}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                  style={styles.statBox}
                  // @ts-ignore
                  onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'following' })}
              >
                  <Text style={styles.statNum}>{profile?.stats?.following || 0}</Text>
                  <Text style={styles.statLabel}>Following</Text>
              </TouchableOpacity>
          </View>
        </View>

        <View style={styles.identityRow}>
          <Text style={styles.fullName}>{profile?.full_name}</Text>
          {(profile?.is_verified_partner || profile?.selected_plan) && (
            <BadgeCheck size={16} color="#008080" strokeWidth={2.4} />
          )}
        </View>

        <Text style={styles.bioText}>{profile?.bio || "Show the campus what kind of signal you bring."}</Text>

        <View style={styles.identityChips}>
          {!!(profile?.college_name || profile?.college) && (
            <View style={styles.identityChip}>
              <GraduationCap size={12} color="#008080" />
              <Text style={styles.identityChipText}>{profile?.college_name || profile?.college}</Text>
            </View>
          )}
          {!!profile?.user_type && (
            <View style={styles.identityChip}>
              <Sparkles size={12} color="#008080" />
              <Text style={styles.identityChipText}>{profile.user_type === 'partner' ? 'Business Account' : 'Student Account'}</Text>
            </View>
          )}
        </View>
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
                <TouchableOpacity 
                    style={[styles.editBtn, profile?.is_following ? { marginRight: 8 } : styles.primaryBtn]}
                    onPress={handleFollow}
                >
                    <Text style={profile?.is_following ? styles.editBtnText : styles.primaryBtnText}>{profile?.is_following ? 'Following' : (profile?.follows_you ? 'Follow Back' : 'Follow')}</Text>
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
    if (activeTab === 'grid' || activeTab === 'saved') {
        return (
            <TouchableOpacity 
              style={styles.gridItem}
              // @ts-ignore
              onPress={() => navigation.navigate('PostDetails', { post: item })}
            >
              <Image source={{ uri: item.image_url ? `${API_URL}${item.image_url}` : 'https://via.placeholder.com/150' }} style={styles.gridImage} />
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
          numColumns={(activeTab === 'grid' || activeTab === 'saved') ? 3 : 1}
          key={activeTab} 
          renderItem={renderItem}
          ListHeaderComponent={ListHeader}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.empty}>
                <Sparkles size={26} color="#B0B8B8" />
                <Text style={styles.emptyTitle}>
                  {activeTab === 'saved' ? 'No saved posts yet.' : activeTab === 'text' ? 'No text posts yet.' : 'No posts here yet.'}
                </Text>
                <Text style={styles.emptyText}>
                  {activeTab === 'saved'
                    ? 'Save strong posts to build your private reference board.'
                    : activeTab === 'text'
                      ? 'Short-form text hits harder when it feels intentional.'
                      : 'Image posts and text drops will start building the grid here.'}
                </Text>
            </View>
          }
        />
      )}

      {/* Settings / Options Modal */}
      <Modal
        visible={menuVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setMenuVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.menuContainer}>
              {menuOptions.map((option, index) => (
                <TouchableOpacity key={index} style={styles.menuItem} onPress={option.action}>
                  <Ionicons name={option.icon as any} size={20} color={option.isDestructive ? 'red' : '#333'} />
                  <Text style={[styles.menuText, option.isDestructive && {color: 'red'}]}>{option.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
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
  profileHeroCard: { marginBottom: 18, padding: 18, borderRadius: 24, backgroundColor: '#FCFCFC', borderWidth: 1, borderColor: '#ECEEEE' },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  avatar: { width: 86, height: 86, borderRadius: 43 },
  statsContainer: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', marginLeft: 20 },
  statBox: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: 'bold', color: '#000' },
  statLabel: { fontSize: 13, color: '#666' },
  
  identityRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  fullName: { fontWeight: '800', fontSize: 20, marginRight: 8, color: '#121A1A' },
  bioText: { color: '#4C5B5A', fontSize: 14, lineHeight: 21 },
  identityChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  identityChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F4FBFB', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7, marginRight: 8, marginBottom: 8 },
  identityChipText: { color: '#006C66', fontSize: 12, fontWeight: '700', marginLeft: 5 },
  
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
  
  textCard: { padding: 20, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', backgroundColor: '#fff' },
  textContent: { fontSize: 16, marginBottom: 8, lineHeight: 22 },
  textDate: { fontSize: 12, color: '#999' },
  
  empty: { padding: 50, alignItems: 'center' },
  emptyTitle: { marginTop: 12, fontSize: 18, fontWeight: '800', color: '#232B2B', textAlign: 'center' },
  emptyText: { marginTop: 8, fontSize: 13, lineHeight: 20, color: '#667085', textAlign: 'center' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)' },
  menuContainer: { position: 'absolute', top: 50, right: 20, backgroundColor: '#fff', borderRadius: 8, elevation: 5, shadowColor: '#000', shadowOffset: {width:0, height:2}, shadowOpacity:0.2, shadowRadius:4, paddingVertical: 5, width: 180 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 15 },
  menuText: { fontSize: 16, marginLeft: 10, color: '#333' },
});
