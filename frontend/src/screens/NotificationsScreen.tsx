import { sizes, space, radius, typography } from '../design/tokens';
import { Avatar } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

type ActivityFilter = 'all' | 'unread' | 'likes' | 'comments' | 'follows' | 'deals';

type ActivityItem =
  | { rowType: 'section'; id: string; label: string }
  | ({ rowType: 'notification' } & any);

function getSectionLabel(rawDate: string) {
  const date = new Date(rawDate);
  const now = new Date();

  const isSameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (isSameDay(date, now)) return 'Today';
  return 'Earlier';
}

export default function NotificationsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const { refreshUnread } = useUnread();

  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const currentToken = useRef(userToken);
  currentToken.current = userToken;
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const fetchNotifications = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    const version = ++requestVersion.current;
    setError(null);
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);

    try {
      const response = await axios.get(`${API_URL}/notifications/`, {
        headers: { Authorization: `Bearer ${userToken}` },
        timeout: 15000,
      });
      if (version === requestVersion.current && currentToken.current === userToken) {
        setNotifications(response.data || []);
        refreshUnread();
      }
    } catch (error) {
      if (version === requestVersion.current && currentToken.current === userToken) {
        setError('Could not load activity. Please try again.');
      }
    } finally {
      if (version === requestVersion.current && currentToken.current === userToken) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [userToken, refreshUnread]);

  useFocusEffect(
    useCallback(() => {
      setNotifications([]);
      fetchNotifications('initial');
      return () => { requestVersion.current += 1; };
    }, [fetchNotifications])
  );

  const handleOpenNotification = async (item: any) => {
    if (!item.is_read) {
      try {
        await axios.post(
          `${API_URL}/notifications/${item.id}/read`,
          {},
          { headers: { Authorization: `Bearer ${userToken}` }, timeout: 15000 }
        );
        if (currentToken.current === userToken) {
          setNotifications((prev) => prev.map((entry) =>
            entry.id === item.id ? { ...entry, is_read: true } : entry));
          refreshUnread();
        }
      } catch (error) {
        if (currentToken.current === userToken) setError('Could not mark activity as read. Please try again.');
      }
    }

    if (currentToken.current !== userToken) return;
    if (['deal_claimed', 'deal_redeemed', 'deal_unlocked'].includes(item.type)) {
      navigation.navigate('Deals', item.type === 'deal_claimed' ? { merchant: true } : { wallet: true });
      return;
    }
    if (item.type === 'follow_request') { navigation.navigate('Safety'); return; }
    if (item.entry_id) { navigation.navigate('CommunityDetail', { entryId: item.entry_id }); return; }
    if (item.post_id) {
      navigation.navigate('PostDetails', { postId: item.post_id });
      return;
    }
    if (item.sender_id) {
      navigation.navigate('UserProfile', { userId: item.sender_id });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await axios.post(
        `${API_URL}/notifications/mark_all_read`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` }, timeout: 15000 }
      );
      if (currentToken.current === userToken) {
        setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
        setError(null);
        refreshUnread();
      }
    } catch (error) {
      if (currentToken.current === userToken) setError('Could not mark activity as read. Please try again.');
    }
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'unread') return !item.is_read;
      if (filter === 'likes') return item.type === 'like';
      if (filter === 'comments') return ['comment', 'community_reply'].includes(item.type);
      if (filter === 'deals') return ['deal_claimed', 'deal_redeemed', 'deal_unlocked'].includes(item.type);
      if (filter === 'follows') return ['follow', 'follow_request'].includes(item.type);
      return true;
    });
  }, [filter, notifications]);

  const groupedItems = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    let lastSection = '';
    filteredNotifications.forEach((item) => {
      const section = getSectionLabel(item.created_at);
      if (section !== lastSection) {
        items.push({ rowType: 'section', id: `section-${section}`, label: section });
        lastSection = section;
      }
      items.push({ ...item, rowType: 'notification' });
    });
    return items;
  }, [filteredNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const getAccent = (type: string) => {
    if (type === 'deal_claimed' || type === 'deal_redeemed') return { bg: colors.raised, icon: 'ticket', color: colors.link };
    if (type === 'like') return { bg: colors.raised, icon: 'heart', color: colors.reaction };
    if (type === 'comment' || type === 'community_reply') return { bg: colors.raised, icon: 'chatbubble', color: colors.link };
    if (type === 'follow' || type === 'follow_request') return { bg: colors.raised, icon: 'person-add', color: colors.link };
    return { bg: colors.raised, icon: 'notifications', color: colors.muted };
  };

  const getMessage = (item: any) => {
    if (item.type === 'poll_milestone') return 'helped your poll reach a milestone';
    if (item.type === 'deal_unlocked') return 'unlocked your squad pass';
    if (item.type === 'deal_claimed') return 'claimed your deal';
    if (item.type === 'deal_redeemed') return 'redeemed your pass';
    if (item.type === 'community_reply') return 'replied to your campus post';
    if (item.type === 'follow_request') return 'requested to follow you';
    if (item.type === 'like') return 'liked your post';
    if (item.type === 'comment') return 'commented on your post';
    if (item.type === 'quote') return 'quoted your post';
    if (item.type === 'shoutout') return 'shared your post';
    if (item.type === 'follow') return 'started following you';
    return 'interacted with you';
  };

  const renderItem = ({ item }: { item: ActivityItem }) => {
    if (item.rowType === 'section') {
      return (
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionHeaderText}>{item.label}</Text>
        </View>
      );
    }

    const accent = getAccent(item.type);
    return (
      <TouchableOpacity
        style={[styles.card, !item.is_read && styles.cardUnread]}
        onPress={() => handleOpenNotification(item)}
        activeOpacity={0.88}
      >
        <TouchableOpacity disabled={!item.sender_id} accessibilityLabel={`@${item.sender_username} profile`} style={styles.avatarWrap}
          onPress={event => { event.stopPropagation(); navigation.navigate('UserProfile', { userId: item.sender_id }); }}>
          {item.sender_avatar ? <Image source={{ uri: `${API_URL}${item.sender_avatar}` }} style={styles.avatar} /> : <Avatar name={item.sender_username} size={sizes.avatar.feed} />}
          <View style={[styles.iconBadge, { backgroundColor: accent.bg }]}>
            <Ionicons name={accent.icon as any} size={sizes.metadata} color={accent.color} />
          </View>
        </TouchableOpacity>

        <View style={styles.content}>
          <Text style={styles.bodyText}>
            <Text style={styles.username}>@{item.sender_username}</Text> {getMessage(item)}
          </Text>
          <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
        </View>

        {item.post_image ? (
          <Image source={{ uri: `${API_URL}${item.post_image}` }} style={styles.preview} />
        ) : !item.is_read ? (
          <View style={styles.unreadDot} />
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerAction} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Activity</Text>
        <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllButton}>
          <Text style={styles.markAllText}>Read all</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={groupedItems}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchNotifications('refresh')} />}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.topSection}>
            {error && <View accessibilityRole="alert" style={{ paddingVertical: space.md }}>
              <Text style={styles.emptyText}>{error}</Text>
              <TouchableOpacity accessibilityLabel="Retry" onPress={() => fetchNotifications('refresh')}><Text style={styles.markAllText}>Retry</Text></TouchableOpacity>
            </View>}

            <View style={styles.filterRow}>
              {[
                { key: 'all', label: 'All' },
                { key: 'unread', label: 'Unread' },
                { key: 'likes', label: 'Likes' },
                { key: 'comments', label: 'Comments' },
                { key: 'follows', label: 'Follows' },
                { key: 'deals', label: 'Deals' },
              ].map((chip) => (
                <TouchableOpacity
                  key={chip.key}
                  style={[styles.filterChip, filter === chip.key && styles.filterChipActive]}
                  onPress={() => setFilter(chip.key as ActivityFilter)}
                >
                  <Text style={[styles.filterChipText, filter === chip.key && styles.filterChipTextActive]}>
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading || refreshing ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : error ? null : (
            <View style={styles.emptyState}>
              <Ionicons name="sparkles-outline" size={sizes.illustration} color={colors.muted} />
              <Text style={styles.emptyTitle}>No activity here yet.</Text>
              <Text style={styles.emptyText}>
                {filter === 'all'
                  ? 'Once people start reacting to your presence, this space will light up.'
                  : 'Nothing in this filter right now.'}
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: sizes.header, paddingHorizontal: space.gutter, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  headerAction: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: typography.title.fontSize,
    fontWeight: '800',
    letterSpacing: -.4,
    color: colors.text,
  },
  markAllButton: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  markAllText: {
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: space.xl,
  },
  topSection: { paddingHorizontal: space.gutter, paddingVertical: space.sm },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  filterChip: { paddingHorizontal: space.md, borderRadius: radius.round, alignItems: 'center' },
  filterChipActive: {
    backgroundColor: colors.raised,
  },
  filterChipText: {
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
  },
  filterChipTextActive: {
    color: colors.link,
  },
  sectionHeader: {
    paddingHorizontal: space.gutter,
    paddingTop: space.gutter,
    paddingBottom: space.sm,
  },
  sectionHeaderText: {
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: { padding: space.gutter, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  cardUnread: { backgroundColor: colors.raised },
  avatarWrap: {
    marginRight: space.md,
    position: 'relative',
  },
  avatar: {
    width: sizes.avatar.feed,
    height: sizes.avatar.feed,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
  },
  iconBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.line,
  },
  content: {
    flex: 1,
  },
  bodyText: {
    fontSize: typography.label.fontSize,
    lineHeight: typography.label.lineHeight,
    color: colors.text,
  },
  username: {
    fontWeight: '700',
    color: colors.text,
  },
  time: {
    marginTop: space.sm,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    fontWeight: '700',
  },
  preview: {
    width: 46,
    height: 46,
    borderRadius: radius.control,
    marginLeft: space.md,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    marginLeft: space.md,
  },
  center: {
    paddingTop: space.xl,
    alignItems: 'center',
  },
  emptyState: {
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: space.gutter,
    fontSize: typography.title.fontSize,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: space.sm,
    fontSize: typography.label.fontSize,
    lineHeight: typography.body.lineHeight,
    color: colors.muted,
    textAlign: 'center',
  },
});
