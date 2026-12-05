import { sizes, space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Button, SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import Image from '../components/MediaImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useUnread } from '../context/UnreadContext';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';
import { timeAgo } from '../utils/timeAgo';

export default function InboxScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken, userData } = useAuth();
  const { pingRevision } = useUnread();
  const focused = useIsFocused();
  const sharePing = route.params?.sharePing;
  const requestPending = useRef(new Set<number>());
  const openChat = (item: any) => navigation.navigate('Chat', {
    otherUserId: item.other_user_id, otherUsername: item.username, sharePing,
  });

  const [squads, setSquads] = useState<{id: number; title: string; unread_count?: number; last_message?: string; timestamp?: string}[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [sharePeople, setSharePeople] = useState<{ id: number; username: string; full_name?: string }[]>([]);
  useEffect(() => {
    setSharePeople([]);
    if (!sharePing || !query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void axios.get(`${API_URL}/users/discovery/search/${encodeURIComponent(query.trim())}`, {
        signal: controller.signal, headers: { Authorization: `Bearer ${userToken}` },
      }).then(({ data }) => { if (!controller.signal.aborted) setSharePeople([...data.people, ...data.businesses]); }).catch(() => {});
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, sharePing, userToken]);


  const fetchInbox = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);

    try {
      const response = await axios.get(`${API_URL}/chat/inbox`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setConversations(response.data || []);
      void axios.get(`${API_URL}/chat/squads`, { headers: { Authorization: `Bearer ${userToken}` } })
        .then(({ data }) => setSquads(data)).catch(() => {});
      setError(false);
    } catch (error) {
      setError(true);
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

  useEffect(() => {
    if (focused && pingRevision) void fetchInbox('silent');
  }, [fetchInbox, focused, pingRevision]);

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
    let next = conversations.filter(item => !item.is_request);
    if (filter === 'unread') {
      next = next.filter(
        (item) => String(item.last_msg_sender_id) !== String(userData?.user_id) && !item.is_read
      );
    }
    if (!cleanQuery) return next;

    const matched = next.filter((item) => {
      const haystack = `${item.username} ${item.full_name || ''} ${item.last_message || ''}`.toLowerCase();
      return haystack.includes(cleanQuery);
    });
    const ids = new Set(conversations.map(item => Number(item.other_user_id)));
    return [...matched, ...sharePeople.filter(person => !ids.has(person.id) && person.id !== Number(userData?.user_id))
      .map(person => ({ other_user_id: person.id, username: person.username, full_name: person.full_name, is_read: true, last_message: '' }))];
  }, [conversations, filter, query, sharePeople, userData?.user_id]);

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
        onPress={() => openChat(item)}
        onLongPress={() => handleDeleteConversation(item)}
        activeOpacity={0.88}
      >
        <TouchableOpacity accessibilityLabel={`@${item.username} profile`} style={styles.avatarWrap}
          onPress={event => { event.stopPropagation(); navigation.navigate('UserProfile', { userId: item.other_user_id }); }}>
          {item.profile_image_url ? (
            <Image source={{ uri: `${API_URL}${item.profile_image_url}` }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarLetter}>{item.username.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          {isUnread ? <View style={styles.onlineDot} /> : null}
        </TouchableOpacity>

        <View style={styles.threadContent}>
          <View style={styles.threadTopRow}>
            <Text accessibilityRole="link" onPress={event => { event.stopPropagation(); navigation.navigate('UserProfile', { userId: item.other_user_id }); }} style={[styles.threadName, isUnread && styles.threadNameUnread]} numberOfLines={1}>
              {item.full_name || `@${item.username}`}
            </Text><AccountCategoryIcon userId={item.other_user_id} />
            <Text style={[styles.threadTime, isUnread && styles.threadTimeUnread]}>{item.timestamp ? timeAgo(item.timestamp) : ''}</Text>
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

  const resolveRequest = async (id: number, action: 'accept' | 'delete' | 'block') => {
    if (requestPending.current.has(id)) return;
    requestPending.current.add(id);
    const options = { headers: { Authorization: `Bearer ${userToken}` } };
    try {
      if (action === 'block') await axios.put(`${API_URL}/safety/blocks/${id}`, undefined, options);
      else await axios.post(`${API_URL}/chat/requests/${id}/${action}`, undefined, options);
      setConversations(items => action === 'accept'
        ? items.map(item => item.other_user_id === id ? { ...item, is_request: false } : item)
        : items.filter(item => item.other_user_id !== id));
      void fetchInbox();
    } catch { Alert.alert('Ping Requests', 'Could not update this request.'); }
    finally { requestPending.current.delete(id); }
  };

  const requests = conversations.filter(item => item.is_request);
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.headerTitle}>{sharePing ? 'Share via Ping' : 'Pings'}</Text>
        <TouchableOpacity
          accessibilityLabel="Start a conversation" style={styles.iconButton}
          onPress={() => navigation.navigate('HomeTabs', { screen: 'Explore' })}
        >
          <Ionicons name="create-outline" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
      </View>

      {!!requests.length && <View style={{ paddingHorizontal: space.gutter, maxHeight: 220 }}>
        <Text accessibilityRole="header" style={typography.section}>Ping Requests</Text>
        <FlatList data={requests} keyExtractor={item => String(item.other_user_id)} renderItem={({ item }) =>
          <View style={{ paddingVertical: space.sm }}>
            <TouchableOpacity onPress={() => openChat(item)}><Text numberOfLines={2}>@{item.username} · {item.last_message}</Text></TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <Button title="Accept" onPress={() => void resolveRequest(item.other_user_id, 'accept')} />
              <Button title="Delete" secondary onPress={() => void resolveRequest(item.other_user_id, 'delete')} />
              <Button title="Block" secondary onPress={() => void resolveRequest(item.other_user_id, 'block')} />
            </View>
          </View>}
        />
      </View>}
      {squads.length > 0 && <View style={{ paddingHorizontal: space.gutter, maxHeight: 112 }}>
        <FlatList data={squads} horizontal keyExtractor={item => String(item.id)} renderItem={({ item }) =>
          <TouchableOpacity accessibilityLabel={`Squad: ${item.title}`} onPress={() => navigation.navigate('SquadChat', { squadId: item.id })} style={{ backgroundColor: colors.raised, borderRadius: radius.round, paddingHorizontal: space.md, marginRight: space.sm, maxWidth: 220 }}>
            <Text numberOfLines={1} style={typography.label}># {item.title}{item.unread_count ? ' · ' + item.unread_count : ''}</Text>
            {!!item.last_message && <Text numberOfLines={1}>{item.last_message}</Text>}
            {!!item.timestamp && <Text style={{ ...typography.caption, color: colors.muted }}>{item.timestamp ? timeAgo(item.timestamp) : ''}</Text>}
          </TouchableOpacity>} />
      </View>}
      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.other_user_id.toString()}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchInbox('refresh')} />}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.topSection}>
            {error && <View accessibilityRole="alert"><Text>Could not update messages.</Text><TouchableOpacity onPress={() => fetchInbox('refresh')}><Text style={{ color: colors.link }}>Retry</Text></TouchableOpacity></View>}

            <View style={styles.searchWrap}>
              <Ionicons name="search" size={sizes.icon} color={colors.muted} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search people or messages"
                placeholderTextColor={colors.muted}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Conversations</Text>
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
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : error ? null : (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={sizes.illustration} color={colors.muted} />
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

const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: sizes.header, paddingHorizontal: space.gutter, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  iconButton: {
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
  listContent: {
    paddingBottom: space.xl,
  },
  topSection: { paddingHorizontal: space.gutter, paddingVertical: space.sm },
  searchWrap: {
    marginTop: space.gutter,
    marginBottom: space.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: radius.round,
    paddingHorizontal: space.gutter,
    paddingVertical: space.xs,
  },
  searchIcon: {
    marginRight: space.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.body.fontSize,
    color: colors.text,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.sm,
  },
  sectionTitle: {
    fontSize: typography.section.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  sectionMeta: {
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.muted,
  },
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
  threadCard: { flexDirection: 'row', alignItems: 'center', padding: space.gutter, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  threadCardUnread: {
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  avatarWrap: {
    marginRight: space.md,
    position: 'relative',
  },
  avatarImage: {
    width: sizes.avatar.feed,
    height: sizes.avatar.feed,
    borderRadius: radius.round,
  },
  avatarFallback: {
    width: sizes.avatar.feed,
    height: sizes.avatar.feed,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: typography.heading.fontSize,
    fontWeight: '700',
    color: colors.link,
  },
  onlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.line,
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
    marginTop: space.sm,
  },
  threadName: {
    flex: 1,
    marginRight: space.md,
    fontSize: typography.body.fontSize,
    fontWeight: '800',
    color: colors.text,
  },
  threadNameUnread: {
    color: colors.text,
  },
  threadTime: {
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    fontWeight: '700',
  },
  threadTimeUnread: {
    color: colors.link,
  },
  threadPreview: {
    flex: 1,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
  },
  threadPreviewUnread: {
    color: colors.text,
    fontWeight: '700',
  },
  unreadPill: {
    marginLeft: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
  },
  unreadPillText: {
    color: colors.link,
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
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
  emptyButton: {
    marginTop: space.gutter,
    borderRadius: radius.round,
    backgroundColor: colors.accent,
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
  },
  emptyButtonText: {
    color: colors.onAccent,
    fontWeight: '800',
    fontSize: typography.caption.fontSize,
  },
});
