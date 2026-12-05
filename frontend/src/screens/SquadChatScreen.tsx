import { useUnread } from '../context/UnreadContext';
import React, { useEffect, useCallback, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../design/Theme';
import { KeyboardScreen, ScreenHeader, Text, TextInput, TouchableOpacity } from '../design/primitives';
import { radius, space, typography } from '../design/tokens';
import { Send } from 'lucide-react-native';
import { mergeMessages, type SyncMessage } from '../utils/chatSync';

type SquadMessage = SyncMessage & { content: string; sender_id: number; sender_username: string };

export default function SquadChatScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const toast = useToast();
  const { refreshUnread } = useUnread();
  const lastRead = useRef(0);
  const { userData, userToken } = useAuth();
  const url = `${API_URL}/chat/squads/${route.params.squadId}/messages`;
  useEffect(() => { lastRead.current = 0; }, [url]);
  const [title, setTitle] = useState('Squad');
  const [messages, setMessages] = useState<SquadMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [hasOlder, setHasOlder] = useState(true);
  const olderBoundary = useRef<number | undefined>(undefined);
  const list = useRef<FlatList<SquadMessage>>(null);
  const pending = useRef(new Set<string>());
  const appending = useRef(false);
  const loadingOlder = useRef(false);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const { data } = await axios.get(url, { headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal });
        if (controller.signal.aborted) return;
        setUnavailable(false);
        setTitle(data.title);
        if (olderBoundary.current === undefined) setHasOlder(data.messages.length === 100);
        setMessages(current => mergeMessages(data.messages, current, 'snapshot', olderBoundary.current));
        const last = data.messages.at(-1)?.id;
        if (typeof last === 'number' && last > lastRead.current) {
          await axios.post(url.replace(/messages$/, 'read'), { message_id: last }, {
            headers: { Authorization: 'Bearer ' + userToken }, signal: controller.signal,
          });
          lastRead.current = last;
          refreshUnread();
        }
      } catch (error) {
        if (!controller.signal.aborted && axios.isAxiosError(error) && [403, 404].includes(error.response?.status || 0)) {
          setMessages([]); setTitle('Squad'); setUnavailable(true);
        }
      } finally { loading = false; }
    };
    void load();
    const timer = setInterval(load, 2500);
    return () => { clearInterval(timer); controller.abort(); };
  }, [refreshUnread, url, userToken]));

  async function send(content: string, clientId = `squad-${Date.now()}-${Math.random().toString(36).slice(2)}`) {
    if (!userData || !userToken || unavailable || pending.current.has(clientId)) return;
    pending.current.add(clientId);
    appending.current = true;
    const message: SquadMessage = { id: clientId, client_id: clientId, content, timestamp: new Date().toISOString(),
      sender_id: Number(userData.user_id), sender_username: userData.username, localStatus: 'sending' };
    setMessages(current => [...current.filter(item => item.client_id !== clientId), message]);
    try {
      const { data } = await axios.post(url, { content, client_id: clientId }, { headers: { Authorization: `Bearer ${userToken}` } });
      setMessages(current => mergeMessages([data], current));
    } catch {
      setMessages(current => current.map(item => item.id === clientId ? { ...item, localStatus: 'failed' } : item));
      toast('message unsent');
    } finally { pending.current.delete(clientId); }
  }

  async function loadOlder() {
    const first = messages.find(item => typeof item.id === 'number');
    if (!first || loadingOlder.current) return;
    loadingOlder.current = true;
    try {
      const { data } = await axios.get(url, { params: { before_id: first.id }, headers: { Authorization: `Bearer ${userToken}` } });
      olderBoundary.current ??= Number(first.id);
      setHasOlder(data.messages.length === 100);
      setMessages(current => mergeMessages(data.messages, current));
    } catch { toast('history unavailable'); }
    finally { loadingOlder.current = false; }
  }

  return <KeyboardScreen>
    <ScreenHeader title={title} onBack={() => navigation.goBack()} />
    {unavailable ? <Text style={{ margin: space.gutter, color: colors.muted }}>squad unavailable</Text> : <>
      <FlatList ref={list} data={messages} keyExtractor={item => String(item.id)}
        contentContainerStyle={{ flexGrow: 1, gap: space.sm, padding: space.gutter }}
        onContentSizeChange={() => { if (appending.current) { list.current?.scrollToEnd(); appending.current = false; } }}
        ListHeaderComponent={hasOlder && messages.length > 0 ? <TouchableOpacity onPress={loadOlder}><Text style={{ color: colors.link }}>older messages</Text></TouchableOpacity> : null}
        ListEmptyComponent={<Text style={{ color: colors.muted }}>say hey</Text>}
        renderItem={({ item }) => <View style={{ alignSelf: item.sender_id === Number(userData?.user_id) ? 'flex-end' : 'flex-start', padding: space.md, maxWidth: '90%', borderRadius: radius.control, backgroundColor: colors.raised }}>
          <Text accessibilityRole="link" onPress={() => navigation.navigate('UserProfile', { userId: item.sender_id })} style={{ ...typography.caption, color: colors.link }}>@{item.sender_username}</Text><Text>{item.content}</Text>
          {item.localStatus === 'failed' && <TouchableOpacity onPress={() => void send(item.content, item.client_id || undefined)}><Text style={{ color: colors.danger }}>retry</Text></TouchableOpacity>}
        </View>} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.gutter, borderTopWidth: 1, borderColor: colors.line }}>
        <TextInput style={{ flex: 1 }} value={draft} onChangeText={setDraft} placeholder="Message…" multiline maxLength={4000} />
        <TouchableOpacity accessibilityLabel="Send squad message" disabled={!draft.trim()} onPress={() => { void send(draft.trim()); setDraft(''); }} style={{ alignItems: 'center' }}>
          <Send size={22} color={colors.link} />
        </TouchableOpacity>
      </View>
    </>}
  </KeyboardScreen>;
}
