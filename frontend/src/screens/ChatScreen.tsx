import { useSendChatMessage, type ChatMessage, type PingAttachment } from '../hooks/useSendChatMessage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sizes, space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Button, SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { ActivityIndicator, AppState, Alert, Clipboard, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, StyleSheet, View, ScrollView, useWindowDimensions } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_URL, WS_URL } from '../config';
import { useUnread } from '../context/UnreadContext';
import { PingMediaBubble, PingMediaComposer } from '../components/PingMedia';
import { mergeMessages } from '../utils/chatSync';

type ChatItem =
  | { type: 'day'; id: string; label: string }
  | ({ type: 'message'; groupedTop: boolean; groupedBottom: boolean } & ChatMessage);

const QUICK_STARTERS = ['yo, where you at?', 'sending this before I forget', 'what are we saying?'];

function getDayLabel(rawDate: string) {
  const date = new Date(rawDate);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatClock(rawDate: string) {
  return new Date(rawDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const { otherUsername } = route.params;
  const otherUserId = Number(route.params.otherUserId);
  const { userToken, userData } = useAuth();
  const { refreshUnread } = useUnread();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [olderLoading, setOlderLoading] = useState(false);
  const [hasOlder, setHasOlder] = useState(true);
  const scrollOnUpdate = useRef(true);
  const historyBoundary = useRef<number | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') setConnectionEpoch(current => current + 1); });
    return () => subscription.remove();
  }, []);
  const [socketState, setSocketState] = useState<'connecting' | 'live' | 'fallback'>('connecting');

  const flatListRef = useRef<FlatList>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const accessVersion = useRef(0);
  const [unavailable, setUnavailable] = useState(false);
  const revokeConversation = useCallback(() => {
    accessVersion.current += 1;
    setUnavailable(true);
    setMessages([]);
    setDraft('');
    setSharePing(undefined);
    setReplyingTo(null);
    setSelectedMsg(null);
    setTyping(false);
    setPingState(undefined);
  }, []);
  const [pingState, setPingState] = useState<{ state: string; incoming: boolean; vanish_mode: boolean; streak: number }>();
  const [sharePing, setSharePing] = useState<PingAttachment | undefined>(route.params?.sharePing);
  const [typing, setTyping] = useState(false);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const future = messages.map(row => row.expires_at ? Date.parse(row.expires_at) : 0).filter(expiry => expiry > clock);
    if (!future.length) return;
    const timeout = setTimeout(() => setClock(Date.now()), Math.max(0, Math.min(...future) - Date.now()) + 25);
    return () => clearTimeout(timeout);
  }, [clock, messages]);
  const remoteTyping = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTyped = useRef(0);
  const lastTap = useRef<{ id: number | string; time: number } | undefined>(undefined);
  const touch = useRef<{ x: number; y: number } | undefined>(undefined);
  const fetchPingState = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_URL}/chat/conversations/${otherUserId}/ping`,
        { headers: { Authorization: `Bearer ${userToken}` } });
      setPingState(data);
    } catch { setPingState(undefined); }
  }, [otherUserId, userToken]);

  useEffect(() => {
    setSharePing(route.params?.sharePing);
    setPingState(undefined);
    setTyping(false);
    return () => clearTimeout(remoteTyping.current);
  }, [otherUserId, route.params?.sharePing]);

  const updatePing = async (action: 'accept' | 'vanish') => {
    const headers = { Authorization: `Bearer ${userToken}` };
    try {
      if (action === 'accept') {
        await axios.post(`${API_URL}/chat/requests/${otherUserId}/accept`, undefined, { headers });
        void fetchMessages('silent');
      } else {
        await axios.put(`${API_URL}/chat/conversations/${otherUserId}/vanish`, { vanish_mode: !pingState?.vanish_mode }, { headers });
      }
      await fetchPingState();
    } catch { Alert.alert('Ping', 'Could not update this thread.'); }
  };


  const markRead = useCallback(async (rows: ChatMessage[]) => {
    const ids = rows.filter((message) => message.sender_id === otherUserId && !message.is_read)
      .map((message) => message.id).filter((id): id is number => typeof id === 'number');
    if (ids.length === 0) return;
    try {
      const { data } = await axios.post<{ message_ids: number[] }>(`${API_URL}/chat/conversations/${otherUserId}/read`, { message_ids: ids }, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      setMessages((previous) => previous.map((message) =>
        typeof message.id === 'number' && data.message_ids.includes(message.id) ? { ...message, is_read: true } : message));
      refreshUnread();
    } catch { /* History stays usable and the next sync retries the receipt. */ }
  }, [otherUserId, refreshUnread, userToken]);

  const fetchMessages = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
      const version = accessVersion.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'silent') setSyncing(true);

      try {
        const response = await axios.get(`${API_URL}/chat/${otherUserId}`, {
          headers: { Authorization: `Bearer ${userToken}` },
        });
        if (version !== accessVersion.current) return;
        setUnavailable(false);
        setMessages((prev) => mergeMessages(response.data || [], prev, 'snapshot', historyBoundary.current));
        setLastSyncedAt(new Date());
        setClock(Date.now());
        void fetchPingState();
        void markRead(response.data || []);
        refreshUnread();
      } catch (error) {
        if (version !== accessVersion.current) return;
        if (axios.isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) {
          revokeConversation();
          refreshUnread();
          return;
        }
        console.log('Chat fetch error');
        if (mode !== 'silent') {
          Alert.alert('Chat Error', 'Could not load this conversation.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
        setSyncing(false);
      }
    },
    [fetchPingState, markRead, otherUserId, refreshUnread, revokeConversation, userToken]
  );

  useFocusEffect(
    useCallback(() => {
      fetchMessages('initial');
      setSocketState('connecting');

      const socket = new WebSocket(`${WS_URL}/chat/ws`);
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ token: userToken }));
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.event === 'chat.ready' || payload.event === 'chat.pong') {
            setSocketState('live');
            return;
          }

          if (payload.conversation_user_id !== otherUserId) {
            refreshUnread();
            return;
          }

          if (payload.event === 'message.new' && payload.message) {
            setMessages((prev) => mergeMessages([payload.message], prev));
            void markRead([payload.message]);
            setLastSyncedAt(new Date());
            void fetchPingState();
            setTyping(false);
            refreshUnread();
            return;
          }

          if (payload.event === 'conversation.typing') {
            clearTimeout(remoteTyping.current);
            setTyping(true);
            remoteTyping.current = setTimeout(() => setTyping(false), 2600);
            return;
          }
          if (payload.event === 'conversation.unavailable') {
            revokeConversation();
            refreshUnread();
            return;
          }
          if (payload.event === 'conversation.settings') { void fetchPingState(); return; }

          if (payload.event === 'conversation.read') {
            setMessages((prev) => prev.map((message) => payload.message_ids?.includes(message.id) ? { ...message, is_read: true } : message));
            return;
          }

          if (payload.event === 'message.reaction') {
            setMessages((prev) =>
              prev.map((message) =>
                message.id === payload.message_id ? { ...message, reaction: payload.reaction, reactions: payload.reactions } : message
              )
            );
            return;
          }

          if (payload.event === 'message.deleted') {
            setMessages((prev) => prev.filter((message) => message.id !== payload.message_id));
            return;
          }

          if (payload.event === 'conversation.deleted') {
            setMessages([]);
          }
        } catch (error) {
          console.log('Chat socket parse error');
        }
      };

      socket.onerror = () => {
        setSocketState('fallback');
      };

      socket.onclose = () => {
        setSocketState('fallback');
      };

      const interval = setInterval(() => {
        if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
        // Reconcile even with a live socket: live delivery is best effort.
        fetchMessages('silent');
      }, 8000);

      return () => {
        clearInterval(interval);
        if (socketRef.current) {
          socketRef.current.close();
          socketRef.current = null;
        }
      };
    }, [fetchMessages, fetchPingState, connectionEpoch, markRead, otherUserId, refreshUnread, revokeConversation, userToken])
  );

  const sendMessage = useSendChatMessage(otherUserId, setMessages, setLastSyncedAt);

  const loadOlder = async () => {
    const ids = messages.map((message) => message.id).filter((id): id is number => typeof id === 'number');
    if (olderLoading || !ids.length) return;
    if (historyBoundary.current === undefined) historyBoundary.current = Math.min(...ids);
    setOlderLoading(true); scrollOnUpdate.current = false;
    try {
      const result = await axios.get(`${API_URL}/chat/${otherUserId}?before_id=${Math.min(...ids)}&limit=100`, { headers: { Authorization: `Bearer ${userToken}` } });
      setMessages((prev) => mergeMessages(result.data, prev)); setHasOlder(result.data.length === 100);
      void markRead(result.data);
    } catch { Alert.alert('Chat', 'Could not load older messages.'); }
    finally { setOlderLoading(false); }
  };

  const handleSend = async () => {
    const cleanDraft = draft.trim();
    if (!cleanDraft && !sharePing) return;

    const replyTarget = typeof replyingTo?.id === 'number' ? replyingTo.id : null;
    setDraft('');
    setReplyingTo(null);
    scrollOnUpdate.current = true;
    const attachment = sharePing;
    setSharePing(undefined);
    await sendMessage(cleanDraft, replyTarget, undefined, attachment);
    void fetchPingState();
  };

  const handleRetry = async (message: ChatMessage) => {
    await sendMessage(message.content, message.reply_to_id, String(message.id), message.attachment);
  };

  const handleReaction = async (emoji: string, target = selectedMsg) => {
    if (!target || typeof target.id !== 'number' || pingState?.incoming) return;
    const messageId = target.id;
    const userId = Number(userData?.user_id);
    const nextReaction = target.reactions?.find(item => item.user_id === userId)?.reaction === emoji ? null : emoji;
    const reactions = (target.reactions ?? []).filter(item => item.user_id !== userId);
    if (nextReaction) reactions.push({ user_id: userId, reaction: nextReaction });

    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId ? { ...message, reaction: nextReaction, reactions } : message
      )
    );
    setSelectedMsg(null);

    try {
      const { data } = await axios.post(
        `${API_URL}/chat/message/${messageId}/react`,
        { reaction: nextReaction },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setMessages(previous => previous.map(message => message.id === messageId ? { ...message, reactions: data.reactions, reaction: data.reaction } : message));
    } catch (error) {
      console.log('Reaction error');
      fetchMessages('silent');
    }
  };

  const handleReply = () => {
    if (!selectedMsg) return;
    setReplyingTo(selectedMsg);
    setSelectedMsg(null);
  };

  const handleCopy = () => {
    if (!selectedMsg) return;
    Clipboard.setString(selectedMsg.content);
    setSelectedMsg(null);
    Alert.alert('Copied', 'Message copied to clipboard.');
  };

  const handleDelete = async () => {
    if (!selectedMsg) return;
    const messageId = selectedMsg.id;
    setSelectedMsg(null);

    const previousMessages = messages;
    setMessages((prev) => prev.filter((message) => message.id !== messageId));

    try {
      await axios.delete(`${API_URL}/chat/message/${messageId}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
    } catch (error) {
      setMessages(previousMessages);
      Alert.alert('Error', 'Could not delete this message.');
    }
  };

  const visibleMessages = useMemo(() => messages.filter(row => !row.expires_at || Date.parse(row.expires_at) > clock), [messages, clock]);
  const lastReadOutgoingId = useMemo(() => {
    const outgoing = visibleMessages.filter(
      (message) =>
        String(message.sender_id) === String(userData?.user_id) &&
        message.is_read &&
        message.localStatus !== 'failed'
    );
    return outgoing.length ? outgoing[outgoing.length - 1].id : null;
  }, [visibleMessages, userData?.user_id]);

  const chatItems = useMemo<ChatItem[]>(() => {
    const items: ChatItem[] = [];

    visibleMessages.forEach((message, index) => {
      const previous = visibleMessages[index - 1];
      const next = visibleMessages[index + 1];
      const dayKey = new Date(message.timestamp).toDateString();
      const previousDayKey = previous ? new Date(previous.timestamp).toDateString() : null;

      if (dayKey !== previousDayKey) {
        items.push({
          type: 'day',
          id: `day-${dayKey}`,
          label: getDayLabel(message.timestamp),
        });
      }

      const groupedTop =
        !!previous &&
        previous.sender_id === message.sender_id &&
        Math.abs(new Date(message.timestamp).getTime() - new Date(previous.timestamp).getTime()) < 300000;
      const groupedBottom =
        !!next &&
        next.sender_id === message.sender_id &&
        Math.abs(new Date(next.timestamp).getTime() - new Date(message.timestamp).getTime()) < 300000;

      items.push({
        ...message,
        type: 'message',
        groupedTop,
        groupedBottom,
      });
    });

    return items;
  }, [visibleMessages]);

  const replyLookup = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    visibleMessages.forEach((message) => {
      map.set(String(message.id), message);
    });
    return map;
  }, [visibleMessages]);

  const renderItem = ({ item }: { item: ChatItem }) => {
    if (item.type === 'day') {
      return (
        <View style={styles.dayWrap}>
          <View style={styles.dayPill}>
            <Text style={styles.dayPillText}>{item.label}</Text>
          </View>
        </View>
      );
    }

    const isMe = String(item.sender_id) === String(userData?.user_id);
    const repliedMessage = item.reply_to_id ? replyLookup.get(String(item.reply_to_id)) : null;
    const showSeen = isMe && lastReadOutgoingId === item.id;

    return (
      <View
        style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowThem,
          item.groupedTop && styles.messageRowGroupedTop,
        ]}
        onTouchStart={event => { touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }}
        onTouchEnd={event => {
          const gesture = touch.current;
          touch.current = undefined;
          if (gesture && event.nativeEvent.pageX - gesture.x > 60 && Math.abs(event.nativeEvent.pageY - gesture.y) < 40 && !pingState?.incoming && typeof item.id === 'number') {
            setReplyingTo(item);
            lastTap.current = undefined;
          }
        }}
      >
        <View
          style={[
            styles.messageBubble,
            isMe ? styles.messageBubbleMe : styles.messageBubbleThem,
            item.groupedTop && (isMe ? styles.messageBubbleMeTight : styles.messageBubbleThemTight),
            item.groupedBottom && (isMe ? styles.messageBubbleMeOpen : styles.messageBubbleThemOpen),
            item.localStatus === 'failed' && styles.messageBubbleFailed,
          ]}
        >
        <Pressable accessibilityRole="button" accessibilityLabel={item.content || (item.media_kind ? 'Attachment options' : 'Ping options')}
          onLongPress={() => setSelectedMsg(item)}
          onPress={() => {
            if (item.localStatus === 'failed') {
              handleRetry(item);
              return;
            }
            const current = Date.now();
            if (lastTap.current?.id === item.id && current - lastTap.current.time < 300) {
              lastTap.current = undefined;
              void handleReaction('❤️', item);
            } else lastTap.current = { id: item.id, time: current };
          }}>
          {repliedMessage ? (
            <View style={[styles.replyPreview, isMe && styles.replyPreviewMe]}>
              <Text style={styles.replyName}>
                {String(repliedMessage.sender_id) === String(userData?.user_id) ? 'You' : `@${otherUsername}`}
              </Text>
              <Text style={styles.replyText} numberOfLines={1}>
                {repliedMessage.content || (repliedMessage.media_kind ? 'Attachment' : 'Shared link')}
              </Text>
            </View>
          ) : null}

          <Text style={[styles.messageText, isMe ? styles.messageTextMe : styles.messageTextThem]}>
            {item.content}
          </Text>

          <View style={styles.metaRow}>
            {item.localStatus === 'failed' ? (
              <Text style={styles.failedText}>Tap to retry</Text>
            ) : item.localStatus === 'sending' ? (
              <Text style={[styles.metaText, isMe && styles.metaTextMe]}>Sending...</Text>
            ) : null}

            <Text style={[styles.metaText, isMe && styles.metaTextMe]}>{formatClock(item.timestamp)}</Text>

            {isMe && item.localStatus !== 'failed' ? (
              <Ionicons
                name={item.is_read ? 'checkmark-done' : 'checkmark'}
                size={sizes.metadata}
                color={item.is_read ? colors.accent : 'rgba(255,255,255,0.72)'}
                style={styles.metaTick}
              />
            ) : null}
          </View>

        </Pressable>
          {!!item.media_kind && !pingState?.incoming && <PingMediaBubble message={item} mine={isMe}
            opened={() => setMessages(previous => previous.map(row => row.id === item.id ? { ...row, viewed: true } : row))} />}
          {!!item.shared_preview && !pingState?.incoming && <TouchableOpacity accessibilityLabel={item.shared_preview.title} onPress={() => {
            const preview = item.shared_preview!;
            if (preview.type === 'post') navigation.navigate('PostDetails', { postId: preview.id });
            else navigation.navigate('Deals', { dealId: preview.id });
          }}><Text style={{ fontWeight: '800' }}>{item.shared_preview.title}</Text>
            {!!item.shared_preview.subtitle && <Text>{item.shared_preview.subtitle}</Text>}</TouchableOpacity>}
          {(item.reactions?.length || item.reaction) ? (
            <View style={[styles.reactionBadge, isMe ? styles.reactionBadgeMe : styles.reactionBadgeThem]}>
              <Text style={styles.reactionText}>{item.reactions?.length ? item.reactions.map(entry => entry.reaction).join(' ') : item.reaction}</Text>
            </View>
          ) : null}
        </View>

        {showSeen ? <Text style={styles.seenText}>Seen</Text> : isMe && typeof item.id === 'number' && !item.is_read ? <Text style={styles.seenText}>Sent</Text> : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerAction} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.headerCenter} accessibilityLabel={`@${otherUsername} profile`}
          onPress={() => navigation.navigate('UserProfile', { userId: Number(otherUserId) })}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>{otherUsername.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.headerCopy}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.headerTitle}>@{otherUsername}</Text><AccountCategoryIcon userId={Number(otherUserId)} /></View>
            <Text style={styles.headerSubtitle}>
              {typing ? 'typing…' : pingState?.streak ? `🔥 ${pingState.streak}d` : socketState === 'live'
                ? 'Connected'
                : syncing
                ? 'Updating messages…'
                : lastSyncedAt
                  ? 'Messages up to date'
                  : socketState === 'connecting'
                    ? 'Connecting...'
                    : 'Reconnecting…'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.headerAction} onPress={() => fetchMessages('refresh')} accessibilityLabel="Refresh messages">
          <Ionicons name="refresh" size={sizes.icon} color={colors.text} />
        </TouchableOpacity>
      </View>

      {unavailable ? (
        <View accessibilityLiveRegion="polite" style={styles.center}><Text>Ping unavailable</Text></View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
          <FlatList
            ref={flatListRef}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            data={chatItems}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderItem}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchMessages('refresh')} />}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() => { if (scrollOnUpdate.current) flatListRef.current?.scrollToEnd({ animated: true }); }}
            ListHeaderComponent={hasOlder && messages.length > 0 ? <TouchableOpacity disabled={olderLoading} onPress={loadOlder}><Text style={{ textAlign: 'center', padding: space.gutter, color: colors.link }}>{olderLoading ? 'Loading history...' : 'Load older messages'}</Text></TouchableOpacity> : null}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>start the thread</Text>
                <View style={styles.starterRow}>
                  {QUICK_STARTERS.map((starter) => (
                    <TouchableOpacity key={starter} style={styles.starterChip} onPress={() => setDraft(starter)}>
                      <Text style={styles.starterText}>{starter}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            }
          />

          <View style={styles.footer}>
            {pingState?.incoming ? <Button title="Accept Ping" onPress={() => void updatePing('accept')} /> : <>
            {pingState?.state === 'accepted' && <TouchableOpacity accessibilityLabel="Vanish mode" onPress={() => void updatePing('vanish')}>
              <Text style={{ color: colors.link }}>{pingState.vanish_mode ? 'Vanish · On' : 'Vanish · Off'}</Text>
            </TouchableOpacity>}
            {sharePing && <TouchableOpacity accessibilityLabel="Remove shared link" onPress={() => setSharePing(undefined)}>
              <Text>Shared {sharePing.shared_post_id ? 'post' : 'deal'} · ×</Text>
            </TouchableOpacity>}
            <PingMediaComposer send={async attachment => {
              await sendMessage(draft, typeof replyingTo?.id === 'number' ? replyingTo.id : null, undefined, attachment);
              setDraft(''); setReplyingTo(null); void fetchPingState();
            }} />
            {replyingTo ? (
              <View style={styles.replyBar}>
                <View style={styles.replyBarAccent} />
                <View style={styles.replyBarCopy}>
                  <Text style={styles.replyBarLabel}>Replying to</Text>
                  <Text style={styles.replyBarText} numberOfLines={1}>
                    {replyingTo.content}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setReplyingTo(null)} accessibilityLabel="Cancel reply">
                  <Ionicons name="close-circle" size={sizes.icon} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.composer}>
              <TextInput
                style={styles.input}
                placeholder="Message…"
                placeholderTextColor={colors.muted}
                value={draft}
                onChangeText={value => {
                  setDraft(value);
                  const socket = socketRef.current;
                  if (value && socket?.readyState === WebSocket.OPEN && Date.now() - lastTyped.current > 1500) {
                    lastTyped.current = Date.now();
                    socket.send(JSON.stringify({ type: 'typing', other_user_id: otherUserId }));
                  }
                }}
                multiline
              />
              <TouchableOpacity
                accessibilityLabel="Send message"
                onPress={handleSend}
                style={[styles.sendButton, !draft.trim() && !sharePing && styles.sendButtonDisabled]}
                disabled={!draft.trim() && !sharePing}
              >
                <Ionicons name="send" size={sizes.icon} color={colors.onAccent} />
              </TouchableOpacity>
            </View>
            </>}
          </View>
        </KeyboardAvoidingView>
      )}

      <Modal visible={!!selectedMsg} transparent animationType="slide" onRequestClose={() => setSelectedMsg(null)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity accessibilityLabel="Dismiss message menu" style={StyleSheet.absoluteFillObject} onPress={() => setSelectedMsg(null)} />
          <ScrollView accessibilityViewIsModal keyboardShouldPersistTaps="handled" style={[styles.modalContent, { flexGrow: 0, maxHeight: height - insets.top - space.lg, paddingBottom: insets.bottom + space.lg }]}>
            <View style={styles.modalHandle} />

            {!!selectedMsg && selectedMsg.localStatus !== 'failed' ? (
              <View style={styles.emojiRow}>
                {['🔥', '❤️', '😂', '💀', '🙌'].map((emoji) => (
                  <TouchableOpacity key={emoji} onPress={() => handleReaction(emoji)} style={styles.emojiButton}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <Text style={styles.modalTitle}>Message options</Text>

            <TouchableOpacity style={styles.optionRow} onPress={handleReply}>
              <View style={[styles.optionIconWrap, { backgroundColor: colors.raised }]}>
                <Ionicons name="arrow-undo" size={sizes.icon} color={colors.accent} />
              </View>
              <Text style={styles.optionText}>Reply</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.optionRow} onPress={handleCopy}>
              <View style={[styles.optionIconWrap, { backgroundColor: colors.raised }]}>
                <Ionicons name="copy-outline" size={sizes.icon} color={colors.danger} />
              </View>
              <Text style={styles.optionText}>Copy text</Text>
            </TouchableOpacity>

            {!!selectedMsg && selectedMsg.localStatus === 'failed' ? (
              <TouchableOpacity style={styles.optionRow} onPress={() => handleRetry(selectedMsg)}>
                <View style={[styles.optionIconWrap, { backgroundColor: colors.raised }]}>
                  <Ionicons name="refresh" size={sizes.icon} color={colors.accent} />
                </View>
                <Text style={styles.optionText}>Retry send</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.optionRow} onPress={handleDelete}>
              <View style={[styles.optionIconWrap, { backgroundColor: colors.raised }]}>
                <Ionicons name="trash-outline" size={sizes.icon} color={colors.danger} />
              </View>
              <Text style={[styles.optionText, styles.optionDanger]}>Delete for me</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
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
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.gutter,
    paddingVertical: space.xs,
    minHeight: sizes.header,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerAction: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.md,
  },
  headerAvatar: {
    width: sizes.avatar.header,
    height: sizes.avatar.header,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.md,
  },
  headerAvatarText: {
    color: colors.link,
    fontWeight: '700',
    fontSize: typography.body.fontSize,
  },
  headerCopy: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.body.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  headerSubtitle: {
    marginTop: 3,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: space.md,
    paddingVertical: space.gutter,
    paddingBottom: space.lg,
  },
  dayWrap: {
    alignItems: 'center',
    marginVertical: space.md,
  },
  dayPill: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
  },
  dayPillText: {
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
  },
  messageRow: {
    marginBottom: space.md,
  },
  messageRowMe: {
    alignItems: 'flex-end',
  },
  messageRowThem: {
    alignItems: 'flex-start',
  },
  messageRowGroupedTop: {
    marginTop: -4,
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: space.gutter,
    paddingVertical: space.md,
    borderRadius: radius.control,
    position: 'relative',
  },
  messageBubbleMe: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: 8,
  },
  messageBubbleThem: {
    backgroundColor: colors.raised,
    borderBottomLeftRadius: 8,
  },
  messageBubbleMeTight: {
    borderTopRightRadius: 12,
  },
  messageBubbleThemTight: {
    borderTopLeftRadius: 12,
  },
  messageBubbleMeOpen: {
    marginBottom: 2,
  },
  messageBubbleThemOpen: {
    marginBottom: 2,
  },
  messageBubbleFailed: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.raised,
  },
  replyPreview: {
    marginBottom: space.sm,
    paddingLeft: space.md,
    borderLeftWidth: 3,
    borderLeftColor: 'rgba(255,255,255,0.45)',
  },
  replyPreviewMe: {
    borderLeftColor: 'rgba(255,255,255,0.6)',
  },
  replyName: {
    fontSize: typography.caption.fontSize,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 3,
  },
  replyText: {
    fontSize: typography.caption.fontSize,
    color: colors.muted,
  },
  messageText: {
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  messageTextMe: {
    color: colors.onAccent,
  },
  messageTextThem: {
    color: colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: space.sm,
  },
  metaText: {
    fontSize: typography.caption.fontSize,
    color: colors.muted,
    fontWeight: '700',
  },
  metaTextMe: {
    color: 'rgba(255,255,255,0.76)',
  },
  metaTick: {
    marginLeft: space.xs,
  },
  failedText: {
    marginRight: space.sm,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.danger,
  },
  reactionBadge: {
    position: 'absolute',
    bottom: -10,
    backgroundColor: colors.surface,
    borderRadius: radius.round,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colors.line,
  },
  reactionBadgeMe: {
    left: -2,
  },
  reactionBadgeThem: {
    right: -2,
  },
  reactionText: {
    fontSize: typography.label.fontSize,
  },
  seenText: {
    marginTop: space.sm,
    marginRight: space.sm,
    fontSize: typography.caption.fontSize,
    fontWeight: '800',
    color: colors.muted,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: space.xl,
    paddingHorizontal: space.gutter,
  },
  emptyTitle: {
    fontSize: typography.brand.fontSize,
    fontWeight: '700',
    color: colors.text,
  },
  emptyText: {
    marginTop: space.sm,
    fontSize: typography.label.fontSize,
    lineHeight: typography.body.lineHeight,
    color: colors.muted,
    textAlign: 'center',
  },
  starterRow: {
    marginTop: space.gutter,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  starterChip: {
    backgroundColor: colors.raised,
    borderRadius: radius.round,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginHorizontal: space.xs,
    marginBottom: space.sm,
  },
  starterText: {
    fontSize: typography.caption.fontSize,
    color: colors.text,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    marginBottom: space.md,
  },
  replyBarAccent: {
    width: 3,
    height: 30,
    borderRadius: radius.round,
    backgroundColor: colors.accent,
    marginRight: space.md,
  },
  replyBarCopy: {
    flex: 1,
  },
  replyBarLabel: {
    fontSize: typography.caption.fontSize,
    color: colors.link,
    fontWeight: '700',
  },
  replyBarText: {
    marginTop: space.xs,
    fontSize: typography.caption.fontSize,
    color: colors.muted,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.raised,
    borderRadius: 26,
    paddingLeft: space.gutter,
    paddingRight: space.sm,
    paddingVertical: space.sm,
  },
  input: {
    flex: 1,
    fontSize: typography.body.fontSize,
    color: colors.text,
    maxHeight: 108,
    paddingTop: space.sm,
    paddingBottom: space.sm,
  },
  sendButton: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.round,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: space.md,
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    paddingBottom: 36,
  },
  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: radius.round,
    backgroundColor: colors.raised,
    alignSelf: 'center',
    marginBottom: space.gutter,
  },
  emojiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: space.lg,
  },
  emojiButton: {
    width: sizes.control,
    height: sizes.control,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: typography.brand.fontSize,
  },
  modalTitle: {
    fontSize: typography.section.fontSize,
    fontWeight: '700',
    color: colors.text,
    marginBottom: space.gutter,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.gutter,
  },
  optionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.gutter,
  },
  optionText: {
    fontSize: typography.body.fontSize,
    fontWeight: '800',
    color: colors.text,
  },
  optionDanger: {
    color: colors.danger,
  },
});
