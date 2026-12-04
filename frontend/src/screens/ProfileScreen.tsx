import BrandHeader from '../components/BrandHeader';
import { DealPassCard, type Pass } from './DealsScreen';
import { useToast } from '../context/ToastContext';
import { recordView } from '../utils/activity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stackProfileStats, profileStatColumns, compactCount, layout } from '../design/tokens';
import { sizes, space, radius, typography } from '../design/tokens';
import { accountDescription } from '../identity/categories';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { StateView } from '../design/primitives';
import { IconButton } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, useWindowDimensions, FlatList, Modal, Platform, RefreshControl, Share, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import {
  AlignLeft,
  BadgeCheck,
  Bookmark,
  Globe,
  GraduationCap,
  Ticket,
  Lock,
  Settings,
  Sparkles,
} from 'lucide-react-native';
import axios from 'axios';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';


type ProfileTab = 'posts' | 'media' | 'wallet' | 'saved';

function getInitials(name?: string, username?: string) {
  const source = (name || username || 'P').trim();
  return source.charAt(0).toUpperCase();
}

export default function ProfileScreen({ route }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const profileWidth = Math.min(width, layout.contentWidth);
  const stackStats = stackProfileStats(profileWidth, fontScale);
  const statsColumns = profileStatColumns(profileWidth, fontScale);

  const { userData, userToken, logout } = useAuth();
  const navigation = useNavigation<any>();

  const targetUserId = route?.params?.userId || userData?.user_id;
  const isMe = !route?.params?.userId || route?.params?.userId?.toString() === userData?.user_id?.toString();

  const [loadError, setLoadError] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [passes, setPasses] = useState<Pass[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const toast = useToast();
  const [menuVisible, setMenuVisible] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const endpoint = isMe ? `${API_URL}/users/me` : `${API_URL}/users/${targetUserId}`;
      const response = await axios.get(endpoint, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setProfile(response.data);
      if (!isMe && response.data.user_type === 'partner' && response.data.can_view_full_profile) recordView(userToken, 'business');
      setLoadError(false);
    } catch (error) {
      if (axios.isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) setProfile(null);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isMe, targetUserId, userToken]);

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

  const fetchWallet = useCallback(async () => {
    try {
      const { data } = await axios.get<Pass[]>(`${API_URL}/deals/wallet`, { headers: { Authorization: `Bearer ${userToken}` } });
      setPasses(data);
    } catch { toast('wallet unavailable'); }
  }, [toast, userToken]);

  useFocusEffect(useCallback(() => {
    void fetchProfile();
  }, [fetchProfile]));
  useFocusEffect(useCallback(() => {
    if (!isMe) return;
    if (activeTab === 'saved') void fetchSavedPosts();
    if (activeTab !== 'wallet') return;
    void fetchWallet();
    const timer = setInterval(fetchWallet, 10000);
    return () => clearInterval(timer);
  }, [activeTab, fetchSavedPosts, fetchWallet, isMe]));

  const onRefresh = () => {
    setRefreshing(true);
    void fetchProfile();
    if (isMe && activeTab === 'saved') void fetchSavedPosts();
    if (isMe && activeTab === 'wallet') void fetchWallet();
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
    if (!profile || !targetUserId) return;
    const message = `Check out @${profile.username} on WSON. https://wson.app/u/${targetUserId}`;
    try {
      if (Platform.OS !== 'web') await Share.share({ message });
      else if (navigator.share) await navigator.share({ text: message });
      else {
        await navigator.clipboard.writeText(message);
        toast('link copied');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) toast('could not share');
    }
  };

  const handleFollow = async () => {
    if (!profile || !userData) return;

    try {
      await axios.post(`${API_URL}/users/${targetUserId}/follow`, {}, { headers: { Authorization: `Bearer ${userToken}` } });
      await fetchProfile();
    } catch { Alert.alert('Follow', 'Could not update follow status.'); }
  };

  const profilePosts = profile?.posts || [];
  const canViewFullProfile = isMe || profile?.can_view_full_profile !== false;
  const activeData = activeTab === 'saved' ? savedPosts : activeTab === 'wallet' ? passes : activeTab === 'media' ? profilePosts.filter((entry: any) => entry.image_url || entry.video_url) : profilePosts;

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
      { key: 'posts', icon: <AlignLeft size={sizes.icon} color={colors.link} />, label: 'Posts' },
    ];
    tabs.push({ key: 'media', icon: <Bookmark size={sizes.icon} color={colors.link} />, label: 'Media' });
    if (isMe) tabs.push({ key: 'wallet', icon: <Ticket size={sizes.icon} color={colors.link} />, label: 'Saved Passes' });
    if (activeTab === 'saved') tabs.push({ key: 'saved', icon: <Bookmark size={sizes.icon} color={colors.link} />, label: 'Saved Posts' });

    return (
      <View style={styles.tabRow}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            accessibilityRole="tab" accessibilityState={{ selected: activeTab === tab.key }}
            style={[styles.tabItem, activeTab === tab.key && styles.activeTabItem, fontScale > 1.4 && { flexDirection: 'column', gap: space.xs, paddingVertical: space.sm }]}
            onPress={() => setActiveTab(tab.key)}
          >
            {tab.icon}
            <Text style={[styles.tabLabel, activeTab === tab.key && styles.activeTabLabel, fontScale > 1.4 && { marginLeft: 0 }]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const ListHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.topBar}>
        {route?.name === 'UserProfile' && <IconButton label="Go back" icon="arrow-back" onPress={() => navigation.goBack()} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><Text style={styles.username}>@{profile?.username}</Text><AccountCategoryIcon userId={Number(targetUserId)} userType={profile?.user_type} details={profile?.partner_details} /></View>
          {!isMe && profile?.follows_you && <Text style={styles.topSubline}>follows you</Text>}
        </View>

        {isMe && profile?.user_type === 'normal' && <IconButton label="Student verification" icon={profile.student_verified ? 'school' : 'school-outline'}
          onPress={() => navigation.navigate('StudentVerification')} />}
        {isMe && profile?.user_type === 'partner' && profile.is_verified_partner && <IconButton label="Business deals" icon="pricetag-outline"
          onPress={() => navigation.navigate('Deals', { merchant: true })} />}
        <View style={styles.topBarActions}>
          {isMe ? (
            <TouchableOpacity
              accessibilityLabel="Open settings"
              style={styles.quickAction}
              onPress={() => {
                // @ts-ignore
                navigation.navigate('Settings', { existingProfile: profile });
              }}
            >
              <Settings size={sizes.icon} color={colors.text} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.quickAction} onPress={() => setMenuVisible(true)} accessibilityLabel="More options">
            <Ionicons name="ellipsis-horizontal" size={sizes.icon} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 132, marginHorizontal: space.gutter, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.raised }}>
        {!!profile?.cover_image_url && <Image source={{ uri: API_URL + profile.cover_image_url }} style={{ width: '100%', height: '100%' }} />}
      </View>
      <View style={styles.heroCard}>
        <View style={[styles.heroTop, { gap: space.gutter }, stackStats && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <View style={[styles.avatarShell, { marginTop: -54, backgroundColor: colors.surface, borderRadius: radius.round, padding: 3 }]}>
            {profile?.profile_image_url ? (
              <Image source={{ uri: `${API_URL}${profile.profile_image_url}` }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarLetter}>{getInitials(profile?.full_name, profile?.username)}</Text>
              </View>
            )}
          </View>

          <View style={[styles.statsWrap, stackStats && { flex: 0, width: '100%' }, statsColumns === 1 && { flexDirection: 'column' }]}>
            <View style={[styles.statCard, statsColumns === 1 && { flex: 0, paddingVertical: space.sm }]} accessible accessibilityLabel={`${profile?.stats?.posts || 0} posts`}>
              <Text style={styles.statValue}>{compactCount(profile?.karma || 0)}</Text>
              <Text style={styles.statLabel}>Karma</Text>
            </View>
            <TouchableOpacity
              style={[styles.statCard, statsColumns === 1 && { flex: 0, paddingVertical: space.sm }]} accessibilityLabel={`${profile?.stats?.followers || 0} followers`}
              // @ts-ignore
              onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'followers' })}
            >
              <Text style={styles.statValue}>{compactCount(profile?.stats?.followers || 0)}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.statCard, statsColumns === 1 && { flex: 0, paddingVertical: space.sm }]} accessibilityLabel={`${profile?.stats?.following || 0} following`}
              // @ts-ignore
              onPress={() => navigation.navigate('FollowList', { userId: targetUserId, type: 'following' })}
            >
              <Text style={styles.statValue}>{compactCount(profile?.stats?.following || 0)}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.identityRow}>
          <Text style={styles.fullName}>{profile?.full_name}</Text>
          {(profile?.student_verified || profile?.is_verified_partner) && <View accessible accessibilityRole="image"
            accessibilityLabel={profile.student_verified ? 'Verified student' : 'Verified account'}>
            <BadgeCheck size={sizes.metadata} color={colors.link} strokeWidth={2.4} />
          </View>}
        </View>

        {!!profile?.mutual_username && <Text style={styles.topSubline}>Followed by @{profile.mutual_username}
          {profile.mutual_count > 1 ? ' and ' + (profile.mutual_count - 1) + ' others' : ''}</Text>}
        <Text style={styles.bioText}>{profile?.bio || ''}</Text>
        {!!profile?.partner_details && <Text style={styles.bioText}>{profile.user_type === 'partner' ? accountDescription(profile.partner_details) : profile.partner_details}</Text>}
        {!!profile?.contact_details && <Text style={styles.bioText}>{profile.contact_details}</Text>}
        {!!profile?.address && <Text style={styles.bioText}>📍 {profile.address}</Text>}
        {profile?.user_type === 'partner' && <Text style={styles.bioText}>{profile.is_verified_partner ? 'Verified organization' : 'Unverified organization · Details supplied by this account'}</Text>}
        {profile?.user_type === 'partner' && <TouchableOpacity onPress={() => { navigation.navigate('Community', { kind: 'offer', authorId: Number(targetUserId) }); }}><Text style={{ color: colors.link, paddingVertical: space.md, fontWeight: '700' }}>view offers</Text></TouchableOpacity>}

        <View style={styles.identityChips}>
          {!!(profile?.college_name || profile?.college) && (
            <View style={styles.identityChip}>
              <GraduationCap size={sizes.metadata} color={colors.accent} />
              <Text style={styles.identityChipText}>{profile?.college_name || profile?.college}</Text>
            </View>
          )}



          {!!profile?.is_private && (
            <View style={styles.identityChip}>
              <Lock size={sizes.metadata} color={colors.accent} />
              <Text style={styles.identityChipText}>Private Profile</Text>
            </View>
          )}

          {isMe && profile?.settings && (
            <View style={styles.identityChipMuted}>
              <Globe size={sizes.metadata} color={colors.muted} />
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
            <TouchableOpacity style={styles.actionButton} onPress={handleShareProfile}>
              <Text style={styles.secondaryActionText}>Share Profile</Text>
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
            <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('Safety', {
              blockOnly: true, target: { type: 'user', id: Number(targetUserId), label: `@${profile.username}` },
            })}><Text style={{ color: colors.danger, fontWeight: '700' }}>Block</Text></TouchableOpacity>
          </>
        )}
      </View>

      {canViewFullProfile ? (
        renderTabs()
      ) : (
        <View style={styles.lockedCard}>
          <View style={styles.lockedIconWrap}>
            <Lock size={sizes.icon} color={colors.accent} />
          </View>
          <Text style={styles.lockedTitle}>This profile is private.</Text>
          <Text style={styles.lockedText}>Follow to unlock their posts and full profile view.</Text>
        </View>
      )}
    </View>
  );

  const renderItem = ({ item }: { item: any }) => {
    if (activeTab === 'wallet') return <DealPassCard pass={item} />;
    if (activeTab === 'saved' || activeTab === 'media') {
      return (
        <TouchableOpacity
          style={styles.gridItem} testID="profile-grid-item" accessibilityLabel={item.video_url ? 'Open video post' : item.image_url ? 'Open photo post' : `Open post: ${item.content || ''}`}
          // @ts-ignore
          onPress={() => navigation.navigate('PostDetails', { post: item })}
        >
          {item.image_url || item.video_url ? (
            item.video_url ? <View style={[styles.gridImage, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised }]}><Text style={{ color: colors.link }}>▶ video</Text></View> : <Image source={{ uri: `${API_URL}${item.image_url}` }} style={styles.gridImage} />
          ) : (
            <View style={styles.gridFallback}>
              <Text numberOfLines={Math.min(3, Math.max(1, Math.floor((profileWidth / 3 - space.lg) / (typography.caption.lineHeight * fontScale))))} style={styles.gridFallbackText}>{item.content?.slice(0, 36) || 'Post'}</Text>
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
          {item.content || (item.video_url ? 'Video' : 'Photo')}
        </Text>
        <Text style={styles.textCardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
      </TouchableOpacity>
    );
  };

  if (loadError && !profile) return <SafeAreaView>
    {route?.name === 'Profile' ? <BrandHeader /> : <IconButton label="Go back" icon="arrow-back" onPress={navigation.goBack} />}
    <StateView title="Could not load this profile" message="Check your connection and try again." retry={() => { setLoading(true); fetchProfile(); }} /></SafeAreaView>;

  if (loading) {
    return (
      <SafeAreaView testID="profile-screen" style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView testID="profile-screen" style={styles.container}>
      {route?.name === 'Profile' && <BrandHeader />}
      <FlatList
        data={canViewFullProfile ? activeData : []}
        keyExtractor={(item) => `${activeTab}-${activeTab === 'wallet' ? item.deal_id : item.id}`}
        numColumns={activeTab === 'saved' || activeTab === 'media' ? 3 : 1}
        key={activeTab}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          canViewFullProfile ? (
            <View style={styles.emptyState}>
              <Sparkles size={sizes.icon} color={colors.muted} />
              <Text style={styles.emptyTitle}>{activeTab === 'wallet' ? 'No passes yet' : activeTab === 'saved' ? 'Nothing saved yet' : 'No posts yet'}</Text>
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
            <ScrollView testID="profile-menu" accessibilityViewIsModal keyboardShouldPersistTaps="handled" style={[styles.menuContainer, { top: insets.top + sizes.header, maxHeight: height - insets.top - insets.bottom - sizes.header - space.lg, width: Math.min(width - space.gutter * 2, sizes.menuWidth), flexGrow: 0 }]}>
              {menuOptions.map((option, index) => (
                <TouchableOpacity key={index} accessibilityLabel={option.label} style={styles.menuItem} onPress={option.action}>
                  <Ionicons
                    name={option.icon as any}
                    size={sizes.icon}
                    color={option.isDestructive ? colors.danger : colors.text}
                  />
                  <Text style={[styles.menuText, option.isDestructive && styles.menuTextDanger]}>{option.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: space.xl,
  },
  headerContainer: {
    paddingHorizontal: 0,
    paddingTop: space.md,
    backgroundColor: colors.surface,
  },
  topBar: {
    paddingHorizontal: space.gutter,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.gutter,
  },
  username: {
    flexShrink: 1,
    fontSize: typography.title.fontSize,
    fontWeight: '800',
    letterSpacing: -.5,
    color: colors.text,
  },
  topSubline: {
    marginTop: space.xs,
    color: colors.muted,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickAction: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: space.xs,
  },
  heroCard: { padding: space.gutter, backgroundColor: colors.surface },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarShell: { flexShrink: 0 },
  avatar: {
    width: sizes.avatar.profile,
    height: sizes.avatar.profile,
    borderRadius: radius.round,
  },
  avatarFallback: {
    width: sizes.avatar.profile,
    height: sizes.avatar.profile,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: typography.initials.fontSize,
    fontWeight: '700',
    color: colors.link,
  },
  statsWrap: {
    flex: 1,
    flexDirection: 'row',
    gap: space.sm,
  },
  statCard: {
    flex: 1,
    minHeight: sizes.profileStat,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  statValue: {
    fontSize: typography.section.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  statLabel: {
    alignSelf: 'stretch',
    textAlign: 'center',
    marginTop: space.xs,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space.gutter,
  },
  fullName: {
    flexShrink: 1,
    fontSize: typography.title.fontSize,
    fontWeight: '700',
    color: colors.text,
    marginRight: space.sm,
  },
  bioText: {
    marginTop: space.sm,
    fontSize: typography.label.fontSize,
    lineHeight: typography.body.lineHeight,
    color: colors.muted,
  },
  identityChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: space.gutter,
  },
  identityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginRight: space.sm,
    marginBottom: space.sm,
  },
  identityChipText: {
    marginLeft: space.sm,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.link,
  },
  identityChipMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginRight: space.sm,
    marginBottom: space.sm,
  },
  identityChipMutedText: {
    marginLeft: space.sm,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.md },
  actionButton: {
    flex: 1,
    minHeight: sizes.control,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  primaryActionButton: {
    backgroundColor: colors.accent,
  },
  disabledActionButton: {
    opacity: 0.55,
  },
  primaryActionText: {
    color: colors.onAccent,
    fontSize: typography.label.fontSize,
    fontWeight: '700',
  },
  secondaryActionText: {
    color: colors.text,
    fontSize: typography.label.fontSize,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    padding: space.xs,
    marginBottom: space.gutter,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.media,
    paddingVertical: space.md,
  },
  activeTabItem: {
    backgroundColor: colors.surface,
  },
  tabLabel: {
    marginLeft: space.sm,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
  },
  activeTabLabel: {
    color: colors.text,
  },
  lockedCard: {
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    padding: space.gutter,
    marginBottom: space.gutter,
    borderWidth: 1,
    borderColor: colors.line,
  },
  lockedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedTitle: {
    marginTop: space.md,
    fontSize: typography.section.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  lockedText: {
    marginTop: space.sm,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.label.lineHeight,
    color: colors.muted,
  },
  gridItem: {
    width: '33.333%',
    aspectRatio: 1,
    padding: 1,
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridFallback: {
    flex: 1,
    backgroundColor: colors.raised,
    padding: space.md,
    justifyContent: 'flex-end',
  },
  gridFallbackText: {
    color: colors.text,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  textCard: { padding: space.gutter, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  textCardContent: { color: colors.text, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
  textCardDate: {
    marginTop: space.md,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
  },
  emptyState: {
    paddingHorizontal: space.xl,
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: space.md,
    fontSize: typography.section.fontSize,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: space.sm,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.label.lineHeight,
    color: colors.muted,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  menuContainer: {
    position: 'absolute',

    right: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    width: sizes.menuWidth,
    paddingVertical: space.sm,
    shadowColor: colors.overlay,
    shadowOpacity: 0,
    shadowRadius: 10,
    elevation: 0,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  menuText: {
    marginLeft: space.md,
    fontSize: typography.body.fontSize,
    color: colors.text,
    fontWeight: '700',
  },
  menuTextDanger: {
    color: colors.danger,
  },
});
