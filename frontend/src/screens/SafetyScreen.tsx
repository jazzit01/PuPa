import { sizes } from '../design/tokens';
import { space, radius, typography } from '../design/tokens';
import { KeyboardScreen } from '../design/primitives';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

type Person = { id: number; username: string };
export default function SafetyScreen({ route, navigation }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { userToken } = useAuth();
  const target = route.params?.target as { type: 'user' | 'post' | 'entry'; id: number; label: string } | undefined;
  const blockOnly = route.params?.blockOnly === true && target?.type === 'user';
  const [status, setStatus] = useState('');
  const [confirmBlock, setConfirmBlock] = useState(!!blockOnly);
  const [reason, setReason] = useState('');
  const [requests, setRequests] = useState<Person[]>([]);
  const [blocked, setBlocked] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const options = { headers: { Authorization: `Bearer ${userToken}` } };
  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        axios.get(`${API_URL}/safety/follow-requests`, { headers: { Authorization: `Bearer ${userToken}` } }),
        axios.get(`${API_URL}/safety/blocks`, { headers: { Authorization: `Bearer ${userToken}` } }),
      ]);
      setRequests(a.data); setBlocked(b.data);
    } catch { Alert.alert('Safety', 'Could not load safety settings.'); }
    finally { setLoading(false); }
  }, [userToken]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const perform = async (operation: () => Promise<unknown>, message?: string) => {
    if (busy) return; setBusy(true);
    try { setStatus(''); await operation(); await load(); if (message) setStatus(message); }
    catch (error: any) { setStatus(typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Could not save your change.'); }
    finally { setBusy(false); }
  };
  const report = () => {
    if (!target || reason.trim().length < 3) { Alert.alert('Report', 'Please describe what happened.'); return; }
    perform(async () => {
      await axios.post(`${API_URL}/safety/reports`, { target_type: target.type, target_id: target.id, reason: reason.trim() }, options);
      setReason('');
    }, 'Your report was submitted to the moderation queue.');
  };
  return <KeyboardScreen><ScrollView style={styles.container} contentContainerStyle={{ padding: space.lg, paddingTop: space.gutter }} keyboardShouldPersistTaps="handled">
    <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button"><Text style={styles.link}>Back</Text></TouchableOpacity>
    <Text style={styles.title}>Your space, your boundaries.</Text>
    {target && <View style={styles.card}>
      <Text style={styles.heading}>{blockOnly ? 'Block' : 'Report'} {target.label}</Text>
      {!blockOnly && <>
        <TextInput accessibilityLabel="Report reason" placeholder="Describe what happened" multiline maxLength={1000} value={reason} onChangeText={setReason} style={styles.input} />
        <TouchableOpacity disabled={busy || reason.trim().length < 3} style={styles.button} onPress={report}><Text style={styles.buttonText}>Submit report</Text></TouchableOpacity>
      </>}
      {target.type === 'user' && !blocked.some(person => person.id === target.id) &&
        <TouchableOpacity disabled={busy} onPress={() => {
          if (!confirmBlock) { setConfirmBlock(true); return; }
          void perform(() => axios.put(`${API_URL}/safety/blocks/${target.id}`, {}, options), 'Account blocked.');
        }}><Text style={styles.danger}>{confirmBlock ? 'Confirm block' : 'Block this account'}</Text></TouchableOpacity>}
    </View>}
    {!!status && <Text accessibilityLiveRegion="polite">{status}</Text>}
    {(busy || loading) && <ActivityIndicator color={colors.accent} />}
    <Text style={styles.heading}>Follow requests</Text><Text style={styles.help}>Private posts stay hidden until you approve a request.</Text>
    {!requests.length && <Text style={styles.help}>No pending follow requests.</Text>}
    {requests.map((person) => <View key={person.id} style={styles.card}><Text>@{person.username}</Text><View style={styles.row}>
      <TouchableOpacity disabled={busy} style={styles.button} onPress={() => perform(() => axios.put(`${API_URL}/safety/follow-requests/${person.id}`, {}, options))}><Text style={styles.buttonText}>Approve</Text></TouchableOpacity>
      <TouchableOpacity disabled={busy} onPress={() => perform(() => axios.delete(`${API_URL}/safety/follow-requests/${person.id}`, options))}><Text style={styles.link}>Decline</Text></TouchableOpacity>
    </View></View>)}
    <Text style={styles.heading}>Blocked accounts</Text>
    {!blocked.length && <Text style={styles.help}>No blocked accounts.</Text>}
    {blocked.map((person) => <View key={person.id} style={styles.card}><Text>@{person.username}</Text><TouchableOpacity disabled={busy} onPress={() => perform(() => axios.delete(`${API_URL}/safety/blocks/${person.id}`, options))}><Text style={styles.link}>Unblock</Text></TouchableOpacity></View>)}
  </ScrollView></KeyboardScreen>;
}
const createStyles = (colors: Palette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.raised }, title: { fontSize: typography.brand.fontSize, fontWeight: '800', marginVertical: space.lg, color: colors.text },
  heading: { fontSize: typography.heading.fontSize, fontWeight: '700', marginVertical: space.gutter }, help: { color: colors.muted, lineHeight: typography.body.lineHeight },
  card: { padding: space.gutter, borderRadius: radius.media, backgroundColor: colors.surface, marginVertical: space.md }, input: { padding: space.md, minHeight: 100, borderWidth: 1, borderColor: colors.control, borderRadius: radius.small, fontSize: typography.body.fontSize },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.gutter }, button: { minHeight: sizes.submit, backgroundColor: colors.accent, padding: space.gutter, marginVertical: space.md, borderRadius: radius.control },
  buttonText: { color: colors.onAccent, fontWeight: '700' }, link: { color: colors.link, paddingVertical: space.gutter, fontWeight: '700' }, danger: { color: colors.danger, paddingVertical: space.gutter },
});
