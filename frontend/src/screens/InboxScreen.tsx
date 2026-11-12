import Image from '../components/MediaImage';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

export default function InboxScreen({ navigation }: any) {
  const { userToken, userData } = useAuth();

  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const fetchInbox = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);

    try {
      const response = await axios.get(`${API_URL}/chat/inbox`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setConversations(response.data || []);
    } catch (error) {
      console.log('Inbox error', error);
      if (mode !== 'silent') {
        Alert.alert('Inbox Error', 'Could not load your conversations.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userToken]);

  useFocusEffect(
    useCallback(() => {
      fetchInbox('initial');
      const interval = setInterval(() => fetchInbox('silent'), 6000);
      return () => clearInterval(interval);
    }, [fetchInbox])
  );

  const handleDeleteConversation = (item: any) => {
    Alert.alert('Delete Conversation', `Delete all messages with ${item.username}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await axios.delete(`${API_URL}/chat/conversation/${item.other_user_id}`, {
              headers: { Authorization: `Bearer ${userToken}` },
            });
            fetchInbox('silent');
          } catch (error) {
            Alert.alert('Error', 'Could not delete this chat.');
          }
        },
      },
    ]);
  };

  const filteredConversations = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    let next = conversations;
    if (filter === 'unread') {
      next = next.filter(
        (item) => String(item.last_msg_sender_id) !== String(userData?.user_id) && !item.is_read
      );
    }
    if (!cleanQuery) return next;

    return next.filter((item) => {
      const haystack = `${item.username} ${item.full_name || ''} ${item.last_message || ''}`.toLowerCase();
      return haystack.includes(cleanQuery);
    });
  }, [conversations, filter, query, userData?.user_id]);

  const unreadCount = useMemo(
    () =>
      conversations.filter(
        (item) => String(item.last_msg_sender_id) !== String(userData?.user_id) && !item.is_read
      ).length,
    [conversations, userData?.user_id]
  );

  const renderItem = ({ item }: { item: any }) => {
    const isMe = String(item.last_msg_sender_id) === String(userData?.user_id);
    const isUnread = !isMe && !item.is_read;

    return (
      <TouchableOpacity
        style={[styles.threadCard, isUnread && styles.threadCardUnread]}
        onPress={() =>
          navigation.navigate('Chat', {
            otherUserId: item.other_user_id,
            otherUsername: item.username,
          })
        }
        onLongPress={() => handleDeleteConversation(item)}
        activeOpacity={0.88}
      >
        <View style={styles.avatarWrap}>
          {item.profile_image_url ? (
            <Image source={{ uri: `${API_URL}${item.profile_image_url}` }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarLetter}>{item.username.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          {isUnread ? <View style={styles.onlineDot} /> : null}
        </View>

        <View style={styles.threadContent}>
          <View style={styles.threadTopRow}>
            <Text style={[styles.threadName, isUnread && styles.threadNameUnread]} numberOfLines={1}>
              {item.full_name || `@${item.username}`}
            </Text>
            <Text style={[styles.threadTime, isUnread && styles.threadTimeUnread]}>{timeAgo(item.timestamp)}</Text>
          </View>

          <View style={styles.threadBottomRow}>
            <Text style={[styles.threadPreview, isUnread && styles.threadPreviewUnread]} numberOfLines={1}>
              {isMe ? 'You: ' : ''}
              {item.last_message}
            </Text>
            {isUnread ? (
              <View style={styles.unreadPill}>
                <Text style={styles.unreadPillText}>new</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color="#1F2C2C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => navigation.navigate('HomeTabs', { screen: 'Explore' })}
        >
          <Ionicons name="create-outline" size={21} color="#1F2C2C" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.other_user_id.toString()}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchInbox('refresh')} />}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.topSection}>
            <View style={styles.heroCard}>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>Inbox</Text>
              </View>
              <Text style={styles.heroTitle}>Keep the conversation moving.</Text>
              <Text style={styles.heroSubtitle}>Fast replies, clear unread signals, and no clutter.</Text>
              <View style={styles.heroStats}>
                <View style={styles.heroStatCard}>
                  <Text style={styles.heroStatValue}>{conversations.length}</Text>
                  <Text style={styles.heroStatLabel}>Threads</Text>
                </View>
                <View style={styles.heroStatCard}>
                  <Text style={styles.heroStatValue}>{unreadCount}</Text>
                  <Text style={styles.heroStatLabel}>Unread</Text>
                </View>
              </View>
            </View>

            <View style={styles.searchWrap}>
              <Ionicons name="search" size={18} color="#879597" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search people or messages"
                placeholderTextColor="#879597"
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Recent Threads</Text>
              <Text style={styles.sectionMeta}>Hold to delete</Text>
            </View>

            <View style={styles.filterRow}>
              <TouchableOpacity
                style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
                onPress={() => setFilter('all')}
              >
                <Text style={[styles.filterChipText, filter === 'all' && styles.filterChipTextActive]}>
                  All
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, filter === 'unread' && styles.filterChipActive]}
                onPress={() => setFilter('unread')}
              >
                <Text style={[styles.filterChipText, filter === 'unread' && styles.filterChipTextActive]}>
                  Unread
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color="#008080" />
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={42} color="#A7B1B2" />
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'No matching chats.' : 'No messages yet.'}
              </Text>
              <Text style={styles.emptyText}>
                {query.trim()
                  ? 'Try a different name, username, or phrase.'
                  : 'Find someone in Explore and start your first thread.'}
              </Text>
              {!query.trim() ? (
                <TouchableOpacity
                  style={styles.emptyButton}
                  onPress={() => navigation.navigate('HomeTabs', { screen: 'Explore' })}
                >
                  <Text style={styles.emptyButtonText}>Open Explore</Text>
                </TouchableOpacity>
              ) : null}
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
  iconButton: {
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F0FBFB',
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
  searchWrap: {
    marginTop: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F8F8',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#172323',
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#172323',
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7C8C8E',
  },
  filterRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F4F7F7',
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: '#DFF6F2',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#66787A',
  },
  filterChipTextActive: {
    color: '#006A64',
  },
  threadCard: {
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
  threadCardUnread: {
    borderColor: '#CDEDE8',
    backgroundColor: '#FAFEFE',
  },
  avatarWrap: {
    marginRight: 12,
    position: 'relative',
  },
  avatarImage: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#E4F5F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 20,
    fontWeight: '900',
    color: '#008080',
  },
  onlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#00C853',
    borderWidth: 2,
    borderColor: '#fff',
  },
  threadContent: {
    flex: 1,
  },
  threadTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  threadName: {
    flex: 1,
    marginRight: 10,
    fontSize: 15,
    fontWeight: '800',
    color: '#223131',
  },
  threadNameUnread: {
    color: '#101818',
  },
  threadTime: {
    fontSize: 12,
    color: '#869698',
    fontWeight: '700',
  },
  threadTimeUnread: {
    color: '#006A64',
  },
  threadPreview: {
    flex: 1,
    fontSize: 13,
    color: '#768688',
  },
  threadPreviewUnread: {
    color: '#223131',
    fontWeight: '700',
  },
  unreadPill: {
    marginLeft: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EAF7F6',
  },
  unreadPillText: {
    color: '#006A64',
    fontSize: 11,
    fontWeight: '900',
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
  emptyButton: {
    marginTop: 18,
    borderRadius: 999,
    backgroundColor: '#008080',
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  emptyButtonText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 13,
  },
});
