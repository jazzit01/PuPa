import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import AccountCategoryIcon from '../identity/AccountCategoryIcon';
import { KeyboardScreen } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { CommunityEntry } from '../types/community';
import { useCommunityActions, type CommunityReply } from '../hooks/useCommunityActions';
export default function CommunityDetailScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken, userData } = useAuth();
  const id = route.params.entryId;
  const [entry, setEntry] = useState<CommunityEntry | null>(null);
  const [replies, setReplies] = useState<CommunityReply[]>([]);
  const actions = useCommunityActions(id, setEntry, setReplies);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const options = { headers: { Authorization: `Bearer ${userToken}` } };
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([axios.get(`${API_URL}/community/entries/${id}`, { headers: { Authorization: `Bearer ${userToken}` } }), axios.get(`${API_URL}/community/entries/${id}/replies`, { headers: { Authorization: `Bearer ${userToken}` } })]);
      setEntry(a.data); setReplies(b.data); setHasMore(b.data.length === 50);
    } catch { setEntry(null); setReplies([]); Alert.alert('Community post', 'This post is unavailable or access has changed.'); }
    finally { setLoading(false); }
  }, [id, userToken]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const perform = async (operation: () => Promise<unknown>) => {
    if (busy) return; setBusy(true);
    try { await operation(); await load(); }
    catch (error: any) { Alert.alert('Community', typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Could not save that change.'); }
    finally { setBusy(false); }
  };
  const own = String(entry?.author.id) === String(userData?.user_id);
  const header = <View style={styles.header}>
    <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>← Back</Text></TouchableOpacity>
    {entry ? <>
      <Text style={styles.kind}>{[entry.kind, entry.college_name || entry.place_name].filter(Boolean).join(' · ')}</Text>
      <Text style={styles.title}>{entry.title}</Text><View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.author}>@{entry.author.username}{entry.author.is_verified_partner ? ' · Verified' : ''}</Text><AccountCategoryIcon userId={entry.author.id} /></View>
      <Text style={styles.body}>{entry.body}</Text>
      {entry.rating != null && <Text style={styles.link}>{'★'.repeat(entry.rating)} · {entry.rating}/5</Text>}
      {entry.starts_at && <Text style={styles.help}>Starts {new Date(entry.starts_at).toLocaleString()}</Text>}
      {entry.expires_at && <Text style={styles.help}>{entry.is_expired ? 'Expired' : 'Expires'} {new Date(entry.expires_at).toLocaleString()}</Text>}
      {entry.external_url && <TouchableOpacity onPress={() => Alert.alert('Open external website?', entry.external_url || '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Open', onPress: () => Linking.openURL(entry.external_url!).catch(() => Alert.alert('Link', 'Could not open this website.')) }])}><Text style={styles.link}>Open external link ↗</Text></TouchableOpacity>}
      <TouchableOpacity disabled={busy} accessibilityRole="button" onPress={() => void actions.save(entry.is_saved)}><Text style={styles.link}>{entry.is_saved ? 'unsave' : 'save'}</Text></TouchableOpacity>
      <View style={styles.actions}>{own ? <>
        <TouchableOpacity onPress={() => navigation.push('Community', { editEntry: entry })}><Text style={styles.link}>Edit</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={() => perform(() => axios.put(`${API_URL}/community/entries/${id}`, { ...entry, status: entry.status === 'open' ? 'closed' : 'open' }, options))}><Text style={styles.link}>{entry.status === 'open' ? 'Close discussion' : 'Reopen'}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => Alert.alert('Remove post?', 'This removes it from community discovery.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { try { await axios.delete(`${API_URL}/community/entries/${id}`, options); navigation.goBack(); } catch { Alert.alert('Community', 'Could not remove post.'); } } }])}><Text style={styles.danger}>Remove</Text></TouchableOpacity>
      </> : <>
        <TouchableOpacity onPress={() => navigation.navigate('Chat', { otherUserId: entry.author.id, otherUsername: entry.author.username })}><Text style={styles.link}>Message author</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.navigate('Safety', { target: { type: 'entry', id: entry.id, label: entry.title } })}><Text style={styles.danger}>Report</Text></TouchableOpacity>
      </>}</View>
      <Text style={styles.heading}>Discussion</Text>
      {entry.status === 'open' && !entry.is_expired ? <>
        <TextInput accessibilityLabel="Discussion reply" placeholder="Add a thoughtful reply" multiline maxLength={2000} style={styles.input} value={draft} onChangeText={setDraft} />
        <TouchableOpacity style={styles.button} disabled={busy || !!actions.pending || !draft.trim()} onPress={() => {
          const submitted = draft.trim();
          void actions.reply(submitted, () => setDraft(''), () => setDraft(current => current || submitted));
        }}><Text style={styles.buttonText}>Reply</Text></TouchableOpacity>
      </> : <Text style={styles.help}>This discussion is closed or the listing has expired.</Text>}
    </> : loading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.help}>This post is unavailable.</Text>}
  </View>;
  return <KeyboardScreen><FlatList style={styles.screen} data={actions.pending ? [actions.pending, ...replies] : replies} keyExtractor={(reply) => String(reply.id)} ListHeaderComponent={header} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    renderItem={({ item }) => <View style={styles.card}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={styles.author}>@{item.author.username}</Text><AccountCategoryIcon userId={item.author.id} /></View><Text style={styles.body}>{item.body}</Text>
      {item.id > 0 && (String(item.author.id) === String(userData?.user_id) || own) && <TouchableOpacity disabled={busy} onPress={() => perform(() => axios.delete(`${API_URL}/community/replies/${item.id}`, options))}><Text style={styles.danger}>Remove reply</Text></TouchableOpacity>}
    </View>}
    ListFooterComponent={<View style={{ padding: space.lg, paddingBottom: 80 }}>{hasMore && replies.length > 0 && <TouchableOpacity disabled={busy} onPress={async () => {
      setBusy(true); try { const result = await axios.get(`${API_URL}/community/entries/${id}/replies?before_id=${Math.min(...replies.map((reply) => reply.id))}`, options); setReplies((current) => [...current, ...result.data]); setHasMore(result.data.length === 50); }
      catch { Alert.alert('Discussion', 'Could not load older replies.'); } finally { setBusy(false); }
    }}><Text style={styles.link}>Older replies</Text></TouchableOpacity>}</View>}
  /></KeyboardScreen>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface }, header: { padding: space.gutter }, title: { fontSize: typography.title.fontSize, lineHeight: typography.heading.lineHeight, color: colors.text, fontWeight: '700', marginVertical: space.md }, kind: { fontSize: typography.caption.fontSize, color: colors.link, fontWeight: '700', marginTop: space.lg },
  author: { color: colors.link, fontWeight: '700', marginVertical: space.sm }, body: { color: colors.text, fontSize: typography.section.fontSize, lineHeight: typography.heading.lineHeight, marginVertical: space.md }, help: { color: colors.muted, lineHeight: typography.body.lineHeight, marginVertical: space.sm }, heading: { fontSize: typography.title.fontSize, fontWeight: '700', marginTop: space.lg },
  link: { color: colors.link, paddingVertical: space.md, fontWeight: '700' }, danger: { color: colors.danger, paddingVertical: space.md }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  input: { padding: space.gutter, minHeight: 90, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.control, borderRadius: radius.control, marginTop: space.gutter, fontSize: typography.body.fontSize }, button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, borderRadius: radius.control, marginVertical: space.gutter }, buttonText: { color: colors.onAccent, textAlign: 'center', fontWeight: '700' }, card: { padding: space.gutter, borderBottomWidth: 1, borderColor: colors.line },
});
