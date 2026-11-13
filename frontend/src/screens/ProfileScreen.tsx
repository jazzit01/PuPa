import Image from '../components/MediaImage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AlignLeft,
  BadgeCheck,
  Bookmark,
  Globe,
  GraduationCap,
  Grid,
  Lock,
  Settings,
  Sparkles,
} from 'lucide-react-native';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

const { width } = Dimensions.get('window');

type ProfileTab = 'grid' | 'text' | 'saved';

function getInitials(name?: string, username?: string) {
  const source = (name || username || 'P').trim();
  return source.charAt(0).toUpperCase();
}

export default function ProfileScreen({ route }: any) {
  const { userData, userToken, logout } = useAuth();
  const navigation = useNavigation<any>();

  const targetUserId = route?.params?.userId || userData?.user_id;
  const isMe = !route?.params?.userId || route?.params?.userId?.toString() === userData?.user_id?.toString();

  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('grid');
  const [menuVisible, setMenuVisible] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const endpoint = isMe ? `${API_URL}/users/me` : `${API_URL}/users/${targetUserId}`;
      const response = await axios.get(endpoint, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setProfile(response.data);
    } catch (error) {
      console.log('Profile load error');
      Alert.alert('Error', 'Could not load this profile.');
      if (!isMe) {
        navigation.goBack();
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isMe, navigation, targetUserId, userToken]);

  const fetchSavedPosts = useCallback(async () => {
    if (!isMe) return;
    try {
      const response = await axios.get(`${API_URL}/posts/saved`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setSavedPosts(response.data);
    } catch (error) {
      console.log('Saved posts error');
    }
  }, [isMe, userToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchProfile();
      if (isMe && activeTab === 'saved') {
        fetchSavedPosts();
      }
    }, [activeTab, fetchProfile, fetchSavedPosts, isMe])
  );

  useEffect(() => {
    if (isMe && activeTab === 'saved') {
      fetchSavedPosts();
    }
  }, [activeTab, fetchSavedPosts, isMe]);

  useEffect(() => {
    if (!isMe && activeTab === 'saved') {
      setActiveTab('grid');
    }
  }, [activeTab, isMe]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
    if (isMe && activeTab === 'saved') {
      fetchSavedPosts();
    }
  };

  const handleLogout = () => {
    setMenuVisible(false);
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);
  };

  const handleShareProfile = async () => {
    setMenuVisible(false);
    try {
      await Share.share({
        message: `Check out @${profile?.username} on WSON.`,
      });
    } catch {}
  };

  const handleFollow = async () => {
    if (!profile || !userData) return;

    try {
      await axios.post(`${API_URL}/users/${targetUserId}/follow`, {}, { headers: { Authorization: `Bearer ${userToken}` } });
      await fetchProfile();
    } catch { Alert.alert('Follow', 'Could not update follow status.'); }
  };

  const profilePosts = profile?.posts || [];
  const imagePosts = useMemo(() => profilePosts.filter((post: any) => (!!post.image_url || !!post.video_url)), [profilePosts]);
  const textPosts = useMemo(() => profilePosts.filter((post: any) => (!post.image_url && !post.video_url)), [profilePosts]);
  const canViewFullProfile = isMe || profile?.can_view_full_profile !== false;

  const activeData = useMemo(() => {
    if (activeTab === 'saved') return savedPosts;
    if (activeTab === 'text') return textPosts;
    return imagePosts;
  }, [activeTab, imagePosts, savedPosts, textPosts]);

  const menuOptions = isMe
    ? [
        {
          label: 'Settings',
          icon: 'settings-outline',
          action: () => {
            setMenuVisible(false);
            // @ts-ignore
            navigation.navigate('Settings', { existingProfile: profile });
          },
        },
        {
          label: 'Saved Posts',
          icon: 'bookmark-outline',
          action: () => {
            setMenuVisible(false);
            setActiveTab('saved');
          },
        },
        { label: 'Share Profile', icon: 'share-social-outline', action: handleShareProfile },
        { label: 'Log Out', icon: 'log-out-outline', action: handleLogout, isDestructive: true },
      ]
    : [
        { label: 'Share Profile', icon: 'share-social-outline', action: handleShareProfile },
        {
          label: 'Report / Block User',
          icon: 'flag-outline',
          action: () => {
            setMenuVisible(false);
            // @ts-ignore
            navigation.navigate('Safety', { target: { type: 'user', id: Number(targetUserId), label: `@${profile.username}` } });
          },
        },
      ];

  const renderTabs = () => {
    const tabs: { key: ProfileTab; icon: React.ReactNode; label: string }[] = [
      { key: 'grid', icon: <Grid size={20} color={activeTab === 'grid' ? '#0F1F1F' : '#94A3A4'} />, label: 'Grid' },
      { key: 'text', icon: <AlignLeft size={20} color={activeTab === 'text' ? '#0F1F1F' : '#94A3A4'} />, label: 'Text' },
    ];

    if (isMe) {
      tabs.push({
        key: 'saved',
        icon: <Bookmark size={20} color={activeTab === 'saved' ? '#0F1F1F' : '#94A3A4'} />,
        label: 'Saved',
      });
    }

    return (
      <View style={styles.tabRow}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabItem, activeTab === tab.key && styles.activeTabItem]}
            onPress={() => setActiveTab(tab.key)}
          >
            {tab.icon}
            <Text style={[styles.tabLabel, activeTab === tab.key && styles.activeTabLabel]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const ListHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.username}>@{profile?.username}</Text>
          <Text style={styles.topSubline}>
            {isMe ? 'Your public face on WSON.' : profile?.follows_you ? 'Follows you' : 'Profile'}
          </Text>
        </View>

        <View style={styles.topBarActions}>
          {isMe ? (
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => {
                // @ts-ignore
                navigation.navigate('Settings', { existingProfile: profile });
              }}
            >
              <Settings size={18} color="#203030" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.quickAction} onPress={() => setMenuVisible(true)}>
            <Ionicons name="ellipsis-horizontal" size={20} color="#203030" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.avatarShell}>
            {profile?.profile_image_url ? (
              <Image source={{ uri: `${API_URL}${profile.profile_image_url}` }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarLetter}>{getInitials(profile?.full_name, profile?.username)}</Text>
              </View>
            )}
          </View>

          <View style={styles.statsWrap}>
            <TouchableOpacity style={styles.statCard}>
              <Text style={styles.statValue}>{profile?.stats?.posts || 0}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.statCard}
              // @ts-ignore
              onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'followers' })}
            >
              <Text style={styles.statValue}>{profile?.stats?.followers || 0}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.statCard}
              // @ts-ignore
              onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'following' })}
            >
              <Text style={styles.statValue}>{profile?.stats?.following || 0}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.identityRow}>
          <Text style={styles.fullName}>{profile?.full_name}</Text>
          {(profile?.is_verified_partner) && <BadgeCheck size={16} color="#008080" strokeWidth={2.4} />}
        </View>

        <Text style={styles.bioText}>{profile?.bio || ''}</Text>
        {!!profile?.partner_details && <Text style={styles.bioText}>{profile.partner_details}</Text>}
        {!!profile?.contact_details && <Text style={styles.bioText}>{profile.contact_details}</Text>}
        {!!profile?.address && <Text style={styles.bioText}>📍 {profile.address}</Text>}
        {profile?.user_type === 'partner' && <Text style={styles.bioText}>{profile.is_verified_partner ? 'Verified organization' : 'Unverified organization · Details supplied by this account'}</Text>}
        {profile?.user_type === 'partner' && <TouchableOpacity onPress={() => { navigation.navigate('Community', { kind: 'offer', authorId: Number(targetUserId) }); }}><Text style={{ color: '#007367', paddingVertical: 10, fontWeight: '700' }}>Explore business offers →</Text></TouchableOpacity>}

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
              <Text style={styles.identityChipText}>
                {profile.user_type === 'partner' ? 'Business Account' : 'Student Account'}
              </Text>
            </View>
          )}

          {!!profile?.is_private && (
            <View style={styles.identityChip}>
              <Lock size={12} color="#008080" />
              <Text style={styles.identityChipText}>Private Profile</Text>
            </View>
          )}

          {isMe && profile?.settings && (
            <View style={styles.identityChipMuted}>
              <Globe size={12} color="#5B6E70" />
              <Text style={styles.identityChipMutedText}>
                {profile.settings.allow_message_requests ? 'Messages open' : 'Circle messages only'}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.actionRow}>
        {isMe ? (
          <>
            <TouchableOpacity
              style={[styles.actionButton, styles.primaryActionButton]}
              // @ts-ignore
              onPress={() => navigation.navigate('EditProfile', { existingProfile: profile })}
            >
              <Text style={styles.primaryActionText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              // @ts-ignore
              onPress={() => navigation.navigate('Settings', { existingProfile: profile })}
            >
              <Text style={styles.secondaryActionText}>Settings</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={[styles.actionButton, profile?.is_following ? styles.actionButton : styles.primaryActionButton]}
              onPress={handleFollow}
            >
              <Text style={profile?.is_following ? styles.secondaryActionText : styles.primaryActionText}>
                {profile?.is_following ? 'Following' : profile?.follow_requested ? 'Requested' : profile?.follows_you ? 'Follow Back' : 'Follow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionButton, profile?.can_message === false && styles.disabledActionButton]}
              disabled={profile?.can_message === false}
              // @ts-ignore
              onPress={() => navigation.navigate('Chat', { otherUserId: profile.id, otherUsername: profile.username })}
            >
              <Text style={styles.secondaryActionText}>{profile?.can_message === false ? 'Messages Closed' : 'Message'}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {canViewFullProfile ? (
        renderTabs()
      ) : (
        <View style={styles.lockedCard}>
          <View style={styles.lockedIconWrap}>
            <Lock size={18} color="#008080" />
          </View>
          <Text style={styles.lockedTitle}>This profile is private.</Text>
          <Text style={styles.lockedText}>Follow to unlock their posts and full profile view.</Text>
        </View>
      )}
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
          {item.image_url || item.video_url ? (
            item.video_url ? <View style={[styles.gridImage, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#dcefe8' }]}><Text style={{ color: '#00776d' }}>▶ 8s video</Text></View> : <Image source={{ uri: `${API_URL}${item.image_url}` }} style={styles.gridImage} />
          ) : (
            <View style={styles.gridFallback}>
              <Text style={styles.gridFallbackText}>{item.content?.slice(0, 36) || 'Post'}</Text>
            </View>
          )}
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        style={styles.textCard}
        // @ts-ignore
        onPress={() => navigation.navigate('PostDetails', { post: item })}
      >
        <Text style={styles.textCardContent} numberOfLines={4}>
          {item.content}
        </Text>
        <Text style={styles.textCardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#008080" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={canViewFullProfile ? activeData : []}
        keyExtractor={(item) => `${activeTab}-${item.id}`}
        numColumns={activeTab === 'text' ? 1 : 3}
        key={activeTab}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          canViewFullProfile ? (
            <View style={styles.emptyState}>
              <Sparkles size={24} color="#9FB0B0" />
              <Text style={styles.emptyTitle}>
                {activeTab === 'saved'
                  ? 'Nothing saved yet.'
                  : activeTab === 'text'
                    ? 'No text drops yet.'
                    : 'No image posts yet.'}
              </Text>
              <Text style={styles.emptyText}>
                {activeTab === 'saved'
                  ? 'Save posts to build a private moodboard of what hits.'
                  : activeTab === 'text'
                    ? 'Short thoughts, sharp takes, and updates will land here.'
                    : 'When visual posts go live, the grid starts filling up.'}
              </Text>
            </View>
          ) : (
            <View />
          )
        }
      />

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setMenuVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.menuContainer}>
              {menuOptions.map((option, index) => (
                <TouchableOpacity key={index} style={styles.menuItem} onPress={option.action}>
                  <Ionicons
                    name={option.icon as any}
                    size={20}
                    color={option.isDestructive ? '#D92D20' : '#223131'}
                  />
                  <Text style={[styles.menuText, option.isDestructive && styles.menuTextDanger]}>{option.label}</Text>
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
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? 35 : 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 28,
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: '#fff',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  username: {
    fontSize: 23,
    fontWeight: '900',
    color: '#101818',
  },
  topSubline: {
    marginTop: 4,
    color: '#708082',
    fontSize: 12,
    fontWeight: '700',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickAction: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F5F8F8',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  heroCard: {
    borderRadius: 28,
    padding: 18,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#EAEDED',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarShell: {
    marginRight: 16,
  },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
  },
  avatarFallback: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#E4F5F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 34,
    fontWeight: '900',
    color: '#008080',
  },
  statsWrap: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    minHeight: 76,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EFF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F1F1F',
  },
  statLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: '#708082',
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
  },
  fullName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#101818',
    marginRight: 8,
  },
  bioText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: '#4E5D5D',
  },
  identityChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
  },
  identityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1FBFB',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  identityChipText: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '800',
    color: '#006C66',
  },
  identityChipMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7F7',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  identityChipMutedText: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#5B6E70',
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 14,
    marginBottom: 20,
  },
  actionButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F6F6',
    marginHorizontal: 4,
  },
  primaryActionButton: {
    backgroundColor: '#008080',
  },
  disabledActionButton: {
    opacity: 0.55,
  },
  primaryActionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryActionText: {
    color: '#112020',
    fontSize: 14,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F7F9F9',
    borderRadius: 18,
    padding: 4,
    marginBottom: 16,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingVertical: 12,
  },
  activeTabItem: {
    backgroundColor: '#fff',
  },
  tabLabel: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '800',
    color: '#94A3A4',
  },
  activeTabLabel: {
    color: '#101818',
  },
  lockedCard: {
    borderRadius: 22,
    backgroundColor: '#F7FAFA',
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EAEDED',
  },
  lockedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E6F7F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedTitle: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: '900',
    color: '#101818',
  },
  lockedText: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: '#627274',
  },
  gridItem: {
    width: width / 3,
    height: width / 3,
    padding: 1,
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridFallback: {
    flex: 1,
    backgroundColor: '#F4F7F7',
    padding: 10,
    justifyContent: 'flex-end',
  },
  gridFallbackText: {
    color: '#294040',
    fontSize: 12,
    fontWeight: '700',
  },
  textCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#EDEFEF',
  },
  textCardContent: {
    fontSize: 15,
    lineHeight: 22,
    color: '#162323',
  },
  textCardDate: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '700',
    color: '#7B8C8E',
  },
  emptyState: {
    paddingHorizontal: 28,
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: '900',
    color: '#1C2626',
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: '#6C7B7D',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  menuContainer: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 52 : 70,
    right: 16,
    backgroundColor: '#fff',
    borderRadius: 18,
    width: 196,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  menuText: {
    marginLeft: 12,
    fontSize: 15,
    color: '#223131',
    fontWeight: '700',
  },
  menuTextDanger: {
    color: '#D92D20',
  },
});
