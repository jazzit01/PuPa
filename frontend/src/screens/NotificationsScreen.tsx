import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TouchableOpacity } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

type ActivityFilter = 'all' | 'unread' | 'likes' | 'comments' | 'follows';

type ActivityItem =
  | { rowType: 'section'; id: string; label: string }
  | ({ rowType: 'notification' } & any);

function getSectionLabel(rawDate: string) {
  const date = new Date(rawDate);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (isSameDay(date, now)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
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
    if (type === 'like') return { bg: colors.muted, icon: 'heart', color: colors.danger };
    if (type === 'comment' || type === 'community_reply') return { bg: colors.muted, icon: 'chatbubble', color: colors.accent };
    if (type === 'follow' || type === 'follow_request') return { bg: colors.muted, icon: 'person-add', color: colors.accent };
    return { bg: colors.onAccent, icon: 'notifications', color: colors.muted };
  };

  const getMessage = (item: any) => {
    if (item.type === 'community_reply') return 'replied to your campus post';
    if (item.type === 'follow_request') return 'requested to follow you';
    if (item.type === 'like') return 'liked your post';
    if (item.type === 'comment') return 'commented on your post';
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
        <View style={styles.avatarWrap}>
          <Image
            source={{
              uri: item.sender_avatar ? `${API_URL}${item.sender_avatar}` : 'https://via.placeholder.com/50',
            }}
            style={styles.avatar}
          />
          <View style={[styles.iconBadge, { backgroundColor: accent.bg }]}>
            <Ionicons name={accent.icon as any} size={13} color={accent.color} />
          </View>
        </View>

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
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerAction}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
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
            {error && <View accessibilityRole="alert" style={{ paddingVertical: 12 }}>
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
              <Ionicons name="sparkles-outline" size={40} color={colors.muted} />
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: colors.line },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  markAllButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  markAllText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: 28,
  },
  topSection: { paddingHorizontal: 16, paddingVertical: 8 },
  heroCard: {
    padding: 18,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.raised,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.accent,
  },
  heroTitle: {
    marginTop: 12,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.text,
  },
  heroSubtitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  heroStats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  heroStatCard: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  heroStatValue: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  heroStatLabel: {
    marginTop: 4,
    fontSize: 12,
    color: colors.muted,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  filterChip: { paddingHorizontal: 12, borderRadius: 12, alignItems: 'center' },
  filterChipActive: {
    backgroundColor: colors.raised,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
  },
  filterChipTextActive: {
    color: colors.accent,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: { padding: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  cardUnread: { backgroundColor: colors.raised },
  avatarWrap: {
    marginRight: 12,
    position: 'relative',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.raised,
  },
  iconBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.line,
  },
  content: {
    flex: 1,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  username: {
    fontWeight: '700',
    color: colors.text,
  },
  time: {
    marginTop: 6,
    fontSize: 12,
    color: colors.muted,
    fontWeight: '700',
  },
  preview: {
    width: 46,
    height: 46,
    borderRadius: 12,
    marginLeft: 10,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    marginLeft: 10,
  },
  center: {
    paddingTop: 80,
    alignItems: 'center',
  },
  emptyState: {
    paddingHorizontal: 24,
    paddingTop: 90,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: 14,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
  },
});
