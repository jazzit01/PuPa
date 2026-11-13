import Image from '../components/MediaImage';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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
    if (type === 'like') return { bg: '#FFF1F5', icon: 'heart', color: '#E91E63' };
    if (type === 'comment' || type === 'community_reply') return { bg: '#EAF7F6', icon: 'chatbubble', color: '#008080' };
    if (type === 'follow' || type === 'follow_request') return { bg: '#EEF4FF', icon: 'person-add', color: '#2477FF' };
    return { bg: '#F5F7F7', icon: 'notifications', color: '#66787A' };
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
          <Ionicons name="arrow-back" size={22} color="#223131" />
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
            {error && (
              <View accessibilityRole="alert" style={styles.heroCard}>
                <Text style={styles.emptyText}>{error}</Text>
                <TouchableOpacity accessibilityRole="button" onPress={() => fetchNotifications('refresh')} style={styles.markAllButton}>
                  <Text style={styles.markAllText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.heroCard}>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>Activity</Text>
              </View>
              <Text style={styles.heroTitle}>Everything that moved around you.</Text>
              <Text style={styles.heroSubtitle}>Likes, follows, comments, and the signals worth checking first.</Text>
              <View style={styles.heroStats}>
                <View style={styles.heroStatCard}>
                  <Text style={styles.heroStatValue}>{notifications.length}</Text>
                  <Text style={styles.heroStatLabel}>Total</Text>
                </View>
                <View style={styles.heroStatCard}>
                  <Text style={styles.heroStatValue}>{unreadCount}</Text>
                  <Text style={styles.heroStatLabel}>Unread</Text>
                </View>
              </View>
            </View>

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
              <ActivityIndicator size="large" color="#008080" />
            </View>
          ) : error ? null : (
            <View style={styles.emptyState}>
              <Ionicons name="sparkles-outline" size={40} color="#A7B1B2" />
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? 34 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF0F0',
  },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F5F8F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#172323',
  },
  markAllButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  markAllText: {
    color: '#008080',
    fontSize: 12,
    fontWeight: '900',
  },
  listContent: {
    paddingBottom: 28,
  },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  heroCard: {
    padding: 18,
    borderRadius: 26,
    backgroundColor: '#FCFCFC',
    borderWidth: 1,
    borderColor: '#ECEEEE',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0FBFB',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#006A64',
  },
  heroTitle: {
    marginTop: 12,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '900',
    color: '#152222',
  },
  heroSubtitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: '#677779',
  },
  heroStats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  heroStatCard: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEF1F1',
  },
  heroStatValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#172323',
  },
  heroStatLabel: {
    marginTop: 4,
    fontSize: 12,
    color: '#6F8082',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F4F7F7',
    marginRight: 8,
    marginBottom: 8,
  },
  filterChipActive: {
    backgroundColor: '#DFF6F2',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7C7D',
  },
  filterChipTextActive: {
    color: '#006A64',
  },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#6D7C7D',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    borderRadius: 22,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEF1F1',
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardUnread: {
    backgroundColor: '#FBFEFE',
    borderColor: '#D4EFEB',
  },
  avatarWrap: {
    marginRight: 12,
    position: 'relative',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF1F1',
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
    borderColor: '#fff',
  },
  content: {
    flex: 1,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#304445',
  },
  username: {
    fontWeight: '900',
    color: '#172323',
  },
  time: {
    marginTop: 6,
    fontSize: 12,
    color: '#7C8C8E',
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
    backgroundColor: '#008080',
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
    fontWeight: '900',
    color: '#172323',
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: '#6E7F80',
    textAlign: 'center',
  },
});
